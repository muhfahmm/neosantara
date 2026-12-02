use std::{collections::HashMap, time::Duration};

use axum::{
    Json,
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use futures::future::join_all;
use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::{AppState, cache, db};

const CACHE_TTL: Duration = Duration::from_secs(120);
const CACHE_ALL: &str = "api_country_data_all";
const CACHE_SUMMARY: &str = "api_country_data_summary";

#[derive(Deserialize)]
pub struct CountryQuery {
    path: Option<String>,
    all: Option<String>,
    summary: Option<String>,
    force: Option<String>,
}

pub async fn get_country_data(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<CountryQuery>,
) -> Response {
    let force = query.force.as_deref() == Some("true");
    if query.summary.as_deref() == Some("true") {
        if !force && let Some((value, etag)) = cache::get(&state, CACHE_SUMMARY, CACHE_TTL).await {
            return cache::response(
                &value,
                &etag,
                &headers,
                "public, max-age=120, stale-while-revalidate=300",
            );
        }
        let rows = match db::query_rows(
            &state.db,
            "SELECT id, country_slug, name_id, name_en, capital, jumlah_penduduk, anggaran, religion, ideology FROM database_profiles_negara ORDER BY id",
        )
        .await
        {
            Ok(rows) => rows,
            Err(error) => return internal_error(error),
        };
        let summaries: Vec<Value> = rows
            .into_iter()
            .map(|mut row| {
                if let Value::Object(ref mut object) = row {
                    for field in ["jumlah_penduduk", "anggaran"] {
                        if let Some(value) = object.get(field) {
                            object.insert(field.to_owned(), json!(to_number(value)));
                        }
                    }
                }
                row
            })
            .collect();
        return cached_response(&state, &headers, CACHE_SUMMARY, Value::Array(summaries)).await;
    }

    let all =
        query.all.as_deref() == Some("true") || query.path.as_deref().unwrap_or("").is_empty();
    if all
        && !force
        && let Some((value, etag)) = cache::get(&state, CACHE_ALL, CACHE_TTL).await
    {
        return cache::response(
            &value,
            &etag,
            &headers,
            "public, max-age=120, stale-while-revalidate=300",
        );
    }

    let countries = if !force {
        cache::get(&state, "computed:country_data", CACHE_TTL)
            .await
            .and_then(|(value, _)| value.as_array().cloned())
    } else {
        None
    };
    let countries = match countries {
        Some(countries) => countries,
        None => {
            let countries = match load_all_countries(&state).await {
                Ok(countries) => countries,
                Err(error) => return internal_error(error),
            };
            cache::set(
                &state,
                "computed:country_data",
                Value::Array(countries.clone()),
                CACHE_TTL,
            )
            .await;
            countries
        }
    };
    if all {
        return cached_response(&state, &headers, CACHE_ALL, Value::Array(countries)).await;
    }

    let requested = query.path.unwrap_or_default();
    let basename = requested
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(&requested)
        .strip_suffix(".ts")
        .unwrap_or(requested.rsplit(['/', '\\']).next().unwrap_or(&requested));
    let normalized = normalize_key(basename);
    let slug_only = normalize_key(
        basename
            .split_once('_')
            .filter(|(prefix, _)| !prefix.is_empty() && prefix.chars().all(|c| c.is_ascii_digit()))
            .map(|(_, slug)| slug)
            .unwrap_or(basename),
    );
    if let Some(country) = countries.iter().find(|country| {
        let file_name = country
            .get("__fileName")
            .and_then(Value::as_str)
            .unwrap_or("");
        let file_stem = file_name.strip_suffix(".ts").unwrap_or(file_name);
        let file_slug = file_stem
            .split_once('_')
            .filter(|(prefix, _)| prefix.chars().all(|c| c.is_ascii_digit()))
            .map(|(_, slug)| slug)
            .unwrap_or(file_stem);
        [
            normalize_key(file_stem),
            normalize_key(file_slug),
            normalize_key(str_field(country, "country_slug")),
            normalize_key(str_field(country, "name_id")),
            normalize_key(str_field(country, "name_en")),
        ]
        .iter()
        .any(|value| value == &normalized || value == &slug_only)
    }) {
        return Json(country.clone()).into_response();
    }
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "error": "Country not found", "requestedPath": requested })),
    )
        .into_response()
}

pub async fn patch_country_data() -> Response {
    (
        StatusCode::METHOD_NOT_ALLOWED,
        Json(json!({
            "error": "Profil default negara bersifat hanya-baca. Simpan perubahan agama atau ideologi pada data permainan."
        })),
    )
        .into_response()
}

async fn cached_response(
    state: &AppState,
    headers: &HeaderMap,
    key: &str,
    value: Value,
) -> Response {
    let etag = cache::set(state, key, value.clone(), CACHE_TTL).await;
    cache::response(
        &value,
        &etag,
        headers,
        "public, max-age=120, stale-while-revalidate=300",
    )
}

fn internal_error(error: sqlx::Error) -> Response {
    tracing::error!(%error, "Failed to load country data from SQLite");
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "error": "Internal Server Error" })),
    )
        .into_response()
}

async fn load_all_countries(state: &AppState) -> Result<Vec<Value>, sqlx::Error> {
    let profiles = db::query_rows(
        &state.db,
        "SELECT * FROM database_profiles_negara ORDER BY id",
    )
    .await?;
    let table_queries = [
        ("taxes", "SELECT * FROM database_pajak_negara"),
        ("cabinet", "SELECT * FROM database_level_kabinet"),
        ("sda", "SELECT * FROM database_sda"),
        ("prices", "SELECT * FROM database_harga_barang"),
        ("doctrine", "SELECT * FROM database_doktrin_keterbukaan"),
        ("subsidy", "SELECT * FROM database_alokasi_subsidi"),
        ("economy", "SELECT * FROM database_sistem_ekonomi"),
        ("ownership", "SELECT * FROM database_kepemilikian_produksi"),
        ("tourism", "SELECT * FROM database_tempat_wisata"),
        (
            "electricity",
            "SELECT * FROM database_sektor_listrik_nasional",
        ),
        ("minerals", "SELECT * FROM database_sektor_mineral_kritis"),
        ("manufacturing", "SELECT * FROM database_manufaktur"),
        ("livestock", "SELECT * FROM database_sektor_peternakan"),
        ("agriculture", "SELECT * FROM database_sektor_agrikultur"),
        ("fisheries", "SELECT * FROM database_sektor_perikanan"),
        ("food", "SELECT * FROM database_sektor_olahan_pangan"),
        ("infrastructure", "SELECT * FROM database_infrastruktur"),
        ("education", "SELECT * FROM database_pendidikan"),
        ("health", "SELECT * FROM database_kesehatan"),
        ("law", "SELECT * FROM database_hukum"),
        ("sports", "SELECT * FROM database_olahraga"),
        ("commercial", "SELECT * FROM database_komersial"),
        ("entertainment", "SELECT * FROM database_hiburan"),
        ("housing", "SELECT * FROM database_hunian_permukiman"),
        ("military", "SELECT * FROM database_armada_militer"),
        ("defense", "SELECT * FROM database_manajemen_pertahanan"),
    ];
    let results = join_all(
        table_queries
            .iter()
            .map(|(_, sql)| db::query_rows(&state.db, sql)),
    )
    .await;
    let mut tables = HashMap::new();
    for ((name, _), result) in table_queries.iter().zip(results) {
        match result {
            Ok(rows) => {
                tables.insert(*name, rows);
            }
            Err(error) => {
                tracing::warn!(table = name, %error, "Optional country data table unavailable");
                tables.insert(*name, Vec::new());
            }
        }
    }

    let mut result = Vec::with_capacity(profiles.len());
    for profile in profiles {
        result.push(merge_country(&profile, &tables));
    }
    Ok(result)
}

fn merge_country(profile: &Value, tables: &HashMap<&str, Vec<Value>>) -> Value {
    let id = get_num(profile, "id", 0.0) as i64;
    let slug = str_field(profile, "country_slug");
    let norm_slug = normalize_key(slug);
    let profile_country = first_string(
        profile,
        &["country", "name_id", "name_en", "country_slug"],
        "",
    );
    let get_row = |table: &str, slug_first: bool| -> Value {
        let Some(rows) = tables.get(table) else {
            return Value::Object(Map::new());
        };
        let match_slug = rows.iter().find(|row| {
            let row_slug = str_field(row, "country_slug");
            normalize_key(row_slug) == norm_slug
        });
        let match_id = rows
            .iter()
            .find(|row| get_num(row, "id", -1.0) as i64 == id);
        if slug_first {
            match_slug.or(match_id)
        } else {
            match_id.or(match_slug)
        }
        .cloned()
        .unwrap_or_else(|| Value::Object(Map::new()))
    };
    let taxes = get_row("taxes", false);
    let cabinet = get_row("cabinet", true);
    let sda = get_row("sda", false);
    let prices = get_row("prices", false);
    let doctrine = get_row("doctrine", false);
    let subsidy = get_row("subsidy", true);
    let economy = get_row("economy", true);
    let ownership = get_row("ownership", true);
    let tourism_slug = tourism_alias(&norm_slug);
    let tourism = tables
        .get("tourism")
        .map(|rows| {
            rows.iter()
                .filter(|row| {
                    let row_slug = normalize_key(str_field(row, "country_slug"));
                    row_slug == norm_slug || row_slug == tourism_slug
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();

    let mut country = Map::new();
    let iso = first_string(profile, &["iso"], slug);
    let file_name = format!("{id}_{slug}.ts");
    let continent = continent_for(id, slug, iso);
    for (key, value) in [
        ("__fileName", json!(file_name)),
        ("__fileOrder", json!(id)),
        ("__continent", json!(continent)),
        ("country", json!(profile_country)),
        ("country_slug", json!(slug)),
        ("country_name", json!(profile_country)),
        (
            "name",
            json!(first_string(profile, &["name_id", "country"], slug)),
        ),
        (
            "nama_negara",
            json!(first_string(profile, &["name_id", "country"], slug)),
        ),
        ("iso", json!(iso)),
        (
            "name_id",
            json!(first_string(profile, &["name_id", "country"], slug)),
        ),
        (
            "name_en",
            json!(first_string(profile, &["name_en", "name_id"], slug)),
        ),
        ("capital", json!(first_string(profile, &["capital"], ""))),
        ("lon", json!(get_num(profile, "lon", 0.0))),
        ("lat", json!(get_num(profile, "lat", 0.0))),
        ("flag", json!(first_string(profile, &["flag"], "🏳️"))),
        (
            "jumlah_penduduk",
            json!(get_num(profile, "jumlah_penduduk", 0.0)),
        ),
        ("anggaran", json!(get_num(profile, "anggaran", 0.0))),
        (
            "pendapatan_nasional",
            json!(first_string(profile, &["pendapatan_nasional"], "0")),
        ),
        (
            "religion",
            json!(first_string(profile, &["religion"], "Lainnya")),
        ),
        (
            "ideology",
            json!(first_string(profile, &["ideology"], "Demokrasi")),
        ),
        ("un_vote", json!(get_num(profile, "un_vote", 0.0))),
        (
            "reputasi_diplomatik",
            json!(first_string(profile, &["reputasi_diplomatik"], "Netral")),
        ),
        (
            "pengaruh_global",
            json!(get_num(profile, "pengaruh_global", 0.0)),
        ),
        (
            "peringkat_diplomasi",
            json!(get_num(profile, "peringkat_diplomasi", 100.0)),
        ),
        ("sikap", json!(first_string(profile, &["sikap"], "Netral"))),
    ] {
        country.insert(key.to_owned(), value);
    }

    country.insert(
        "pengaruh_internasional".to_owned(),
        json!({
            "kekuatan_lunak": get_num(profile, "kekuatan_lunak", 0.0),
            "kekuatan_keras": get_num(profile, "kekuatan_keras", 0.0),
            "prestise_diplomatik": get_num(profile, "prestise_diplomatik", 0.0)
        }),
    );
    country.insert(
        "doktrin_keterbukaan".to_owned(),
        json!({
            "speechScore": fallback_num(&doctrine, "speech_score", 75.0),
            "religionScore": fallback_num(&doctrine, "religion_score", 80.0),
            "demoScore": fallback_num(&doctrine, "demo_score", 70.0),
            "transparencyScore": fallback_num(&doctrine, "transparency_score", 75.0),
            "mediaScore": fallback_num(&doctrine, "media_score", 75.0),
            "internetScore": fallback_num(&doctrine, "internet_score", 80.0),
            "borderScore": fallback_num(&doctrine, "border_score", 60.0),
            "tradeScore": fallback_num(&doctrine, "trade_score", 75.0),
            "diplomacyScore": fallback_num(&doctrine, "diplomacy_score", 70.0),
            "opennessIndex": fallback_num(&doctrine, "openness_index", 73.0)
        }),
    );
    country.insert(
        "pajak".to_owned(),
        json!({
            "ppn": { "tarif": get_num(&taxes, "tarif_ppn", 0.0) },
            "korporasi": { "tarif": get_num(&taxes, "tarif_korporasi", 0.0) },
            "penghasilan": { "tarif": get_num(&taxes, "tarif_penghasilan", 0.0) },
            "bea_cukai": { "tarif": get_num(&taxes, "tarif_bea_cukai", 0.0) },
            "lingkungan": { "tarif": get_num(&taxes, "tarif_lingkungan", 0.0) }
        }),
    );
    let subsidy_keys = [
        "sub_bbm",
        "sub_listrik",
        "sub_lpg",
        "sub_pdam",
        "sub_pupuk",
        "sub_sembako",
        "sub_bantuan_pangan",
        "sub_pendidikan",
        "sub_bpjs",
        "sub_vaksin",
        "sub_transport_publik",
        "sub_perumahan",
        "sub_ev",
        "sub_kur",
        "sub_pajak_umkm",
        "sub_blt",
        "sub_pensiun",
        "sub_bencana",
    ];
    let subsidy_state: Map<String, Value> = subsidy_keys
        .iter()
        .filter_map(|key| {
            subsidy
                .get(*key)
                .map(|value| ((*key).to_owned(), json!(truthy(value))))
        })
        .collect();
    if !subsidy_state.is_empty() {
        country.insert("subsidy_states".to_owned(), Value::Object(subsidy_state));
    }
    let policy = |field: &str| {
        if str_field(&economy, field) == "Pasar Bebas" {
            "B"
        } else {
            "A"
        }
    };
    country.insert(
        "sistem_ekonomi_val".to_owned(),
        json!(get_num(&economy, "spektrum_val", 50.0)),
    );
    country.insert(
        "sistem_ekonomi_name".to_owned(),
        json!(first_string(
            &economy,
            &["system_title"],
            "Ekonomi Campuran (Mixed Economy)"
        )),
    );
    for (name, field) in [
        ("policy_price_control", "policy_price_control"),
        ("policy_strategic_ownership", "policy_strategic_ownership"),
        ("policy_trade_policy", "policy_trade"),
        ("policy_labor_regulation", "policy_labor"),
        ("policy_land_property_rights", "policy_land_property_rights"),
        ("policy_labor_unions_rights", "policy_labor_unions_rights"),
        ("policy_monetary_banking", "policy_monetary_banking"),
    ] {
        country.insert(name.to_owned(), json!(policy(field)));
    }
    country.insert(
        "sector_nationalization".to_owned(),
        json!({
            "kelistrikan": get_num(&ownership, "kelistrikan", 0.0),
            "mineral_energi": get_num(&ownership, "mineral_energi", 0.0),
            "manufaktur": get_num(&ownership, "manufaktur", 0.0),
            "peternakan": get_num(&ownership, "peternakan", 0.0),
            "agrikultur": get_num(&ownership, "agrikultur", 0.0),
            "perikanan": get_num(&ownership, "perikanan", 0.0),
            "olahan_pangan": get_num(&ownership, "olahan_pangan", 0.0)
        }),
    );
    let tourism_places: Vec<Value> = tourism
        .iter()
        .map(|row| {
            json!({
                "id": get_num(row, "id", 0.0),
                "nama_wisata": first_string(row, &["nama_wisata"], ""),
                "penghasilan": get_num(row, "penghasilan", 0.0)
            })
        })
        .collect();
    let tourism_income: f64 = tourism
        .iter()
        .map(|row| get_num(row, "penghasilan", 0.0))
        .sum();
    country.insert("total_wisata_penghasilan".to_owned(), json!(tourism_income));
    country.insert("wisata_penghasilan".to_owned(), json!(tourism_income));
    country.insert(
        "total_tempat_wisata".to_owned(),
        json!(tourism_places.len()),
    );
    country.insert("tempat_wisata".to_owned(), json!(tourism_places));
    let resource_fields = [
        "emas",
        "uranium",
        "batu_bara",
        "minyak_bumi",
        "gas_alam",
        "garam",
        "litium",
        "logam_tanah_jarang",
        "bijih_besi",
    ];
    let mut sda_object = Map::new();
    for field in resource_fields {
        sda_object.insert(
            field.to_owned(),
            json!(sda.get(field).map(truthy).unwrap_or(false)),
        );
    }
    country.insert("sda".to_owned(), Value::Object(sda_object));
    let mut prices_object = Map::new();
    for field in [
        "harga_beras",
        "harga_daging_sapi",
        "harga_ayam",
        "harga_minyak_goreng",
        "harga_gula",
        "harga_telur",
        "harga_listrik",
        "harga_air",
    ] {
        prices_object.insert(field.to_owned(), json!(get_num(&prices, field, 0.0)));
    }
    country.insert("harga".to_owned(), Value::Object(prices_object));

    let numeric_table_names = [
        "electricity",
        "minerals",
        "manufacturing",
        "livestock",
        "agriculture",
        "fisheries",
        "food",
        "infrastructure",
        "education",
        "health",
        "law",
        "sports",
        "commercial",
        "entertainment",
        "housing",
        "military",
        "defense",
    ];
    let mut numeric_fields = Map::new();
    for table in numeric_table_names {
        let row = get_row_for_country(
            tables.get(table),
            id,
            slug,
            matches!(table, "electricity" | "minerals"),
        );
        append_numeric_fields(&mut numeric_fields, &row);
    }
    append_level_fields(&mut country, &cabinet);
    country.extend(numeric_fields);
    Value::Object(country)
}

fn get_row_for_country(rows: Option<&Vec<Value>>, id: i64, slug: &str, slug_first: bool) -> Value {
    let Some(rows) = rows else {
        return Value::Object(Map::new());
    };
    let match_slug = rows
        .iter()
        .find(|row| normalize_key(str_field(row, "country_slug")) == normalize_key(slug));
    let match_id = rows
        .iter()
        .find(|row| get_num(row, "id", -1.0) as i64 == id);
    if slug_first {
        match_slug.or(match_id)
    } else {
        match_id
    }
    .cloned()
    .unwrap_or_else(|| Value::Object(Map::new()))
}

fn append_numeric_fields(target: &mut Map<String, Value>, row: &Value) {
    if let Some(object) = row.as_object() {
        for (key, value) in object {
            if ["id", "country", "country_slug", "name_en", "ideology"].contains(&key.as_str()) {
                continue;
            }
            if let Some(number) = value
                .as_f64()
                .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
            {
                target.insert(key.clone(), json!(number));
            }
        }
    }
}

fn append_level_fields(target: &mut Map<String, Value>, cabinet: &Value) {
    if let Some(object) = cabinet.as_object() {
        for (key, value) in object {
            if key.starts_with("kem_")
                || key.starts_with("keamanan_")
                || key.starts_with("layanan_")
            {
                let department = key
                    .strip_prefix("kem_")
                    .or_else(|| key.strip_prefix("keamanan_"))
                    .or_else(|| key.strip_prefix("layanan_"))
                    .unwrap_or(key);
                let number = value
                    .as_f64()
                    .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
                    .unwrap_or(0.0);
                target.insert(format!("level_{department}"), json!(number));
                target.insert(key.clone(), json!(number));
            }
        }
    }
}

fn continent_for(id: i64, slug: &str, iso: &str) -> &'static str {
    let _ = (slug, iso);
    if (1..=53).contains(&id) {
        "Afrika"
    } else if (54..=102).contains(&id) {
        "Asia"
    } else if (103..=151).contains(&id) {
        "Eropa"
    } else if (152..=178).contains(&id) {
        "Amerika Utara"
    } else if (179..=194).contains(&id) {
        "Oceania"
    } else if (195..=212).contains(&id) {
        "Amerika Selatan"
    } else {
        "Lainnya"
    }
}

fn normalize_key(value: &str) -> String {
    value
        .chars()
        .filter(|character| !character.is_whitespace() && *character != '_' && *character != '-')
        .flat_map(char::to_lowercase)
        .collect()
}

fn tourism_alias(slug: &str) -> &str {
    match slug {
        "amerikaserikat" => "americaserikat",
        "brazil" => "brasil",
        "chile" => "chili",
        "bolivia" => "dinasti",
        "costarica" => "kostrika",
        "komoro" => "komori",
        "republikdemokratikkongo" => "demokratikkongo",
        "saintlucia" => "santolucia",
        "saintkittsdannevis" => "santokittsnevis",
        "saintvincentdangrenadine" | "saintvincentdangrenadines" => "santovincentgrenadines",
        "selandiabaru" => "negaraneuzelandi",
        "trinidaddantobago" => "trinidattobago",
        "capeverde" | "tanjungverde" => "caboverde",
        "madagaskar" => "madagascar",
        "tahiti" | "polinesiaprancis" => "fijiprancis",
        "republikdominika" => "dominikarepublik",
        "republiksudan" => "sudan",
        "republiktanzania" => "tanzania",
        "republikuganda" => "uganda",
        "republikzambia" => "zambia",
        "republikzimbabwe" => "zimbabwe",
        "samoaamerika" => "samoa",
        "guianaprancis" => "besar",
        _ => slug,
    }
}

fn str_field<'a>(object: &'a Value, field: &str) -> &'a str {
    object.get(field).and_then(Value::as_str).unwrap_or("")
}

fn first_string<'a>(object: &'a Value, fields: &[&str], fallback: &'a str) -> &'a str {
    fields
        .iter()
        .find_map(|field| {
            object
                .get(*field)
                .and_then(Value::as_str)
                .filter(|value| !value.is_empty())
        })
        .unwrap_or(fallback)
}

fn get_num(object: &Value, field: &str, fallback: f64) -> f64 {
    object.get(field).map(to_number).unwrap_or(fallback)
}

fn fallback_num(object: &Value, field: &str, fallback: f64) -> f64 {
    let value = get_num(object, field, 0.0);
    if value == 0.0 { fallback } else { value }
}

fn to_number(value: &Value) -> f64 {
    match value {
        Value::Number(number) => number.as_f64().unwrap_or(0.0),
        Value::String(text) => text.parse().unwrap_or(0.0),
        Value::Bool(value) => u8::from(*value) as f64,
        _ => 0.0,
    }
}

fn truthy(value: &Value) -> bool {
    match value {
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64().unwrap_or(0.0) != 0.0,
        Value::String(value) => !value.is_empty() && value != "0",
        _ => false,
    }
}
