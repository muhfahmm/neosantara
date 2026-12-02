use std::{
    collections::{BTreeMap, HashMap},
    path::{Path, PathBuf},
    time::Duration,
};

use axum::{
    Json,
    body::to_bytes,
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::{
    AppState, battle, cache, db,
    rate_limit::{self, Tier},
};

const TWO_MINUTES: Duration = Duration::from_secs(120);

fn json_response(status: StatusCode, value: Value) -> Response {
    (status, Json(value)).into_response()
}

fn db_error(error: sqlx::Error, context: &'static str) -> Response {
    tracing::error!(%error, context, "SQLite request failed");
    json_response(
        StatusCode::INTERNAL_SERVER_ERROR,
        json!({ "error": context }),
    )
}

async fn cached_query(
    state: &AppState,
    key: &str,
    sql: &str,
    cache_ttl: Duration,
) -> Result<(Value, String), sqlx::Error> {
    if let Some((value, etag)) = cache::get(state, key, cache_ttl).await {
        return Ok((value, etag));
    }
    let rows = db::query_rows(&state.db, sql).await?;
    let value = Value::Array(rows);
    let etag = cache::set(state, key, value.clone(), cache_ttl).await;
    Ok((value, etag))
}

fn cached_response(value: &Value, etag: &str, headers: &HeaderMap) -> Response {
    cache::response(
        value,
        etag,
        headers,
        "public, max-age=120, stale-while-revalidate=300",
    )
}

pub async fn game_bootstrap(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Some((cached_value, cached_etag)) =
        cache::get(&state, "bootstrap:bundle_v2", TWO_MINUTES).await
    {
        return cached_response(&cached_value, &cached_etag, &headers);
    }

    let (relations, _rel_etag) = match cached_query(
        &state,
        "bootstrap:relations_v2",
        "SELECT country_id, country_slug, target_country_id, relation FROM database_hubungan_antar_negara ORDER BY country_id, target_country_id",
        TWO_MINUTES,
    )
    .await
    {
        Ok(result) => result,
        Err(error) => return db_error(error, "Failed to fetch game bootstrap data."),
    };
    let (embassies, _embassy_etag) = match cached_query(
        &state,
        "bootstrap:embassies",
        "SELECT country_slug, mitra_country, embassy_type, status FROM database_kedutaan_besar ORDER BY country_id, mitra_no",
        TWO_MINUTES,
    )
    .await
    {
        Ok(result) => result,
        Err(error) => return db_error(error, "Failed to fetch game bootstrap data."),
    };
    let (trade_agreements, _trade_etag) = match cached_query(
        &state,
        "bootstrap:trade",
        "SELECT country_slug, mitra_no, mitra_country, trade_type, status FROM database_mitra_perdagangan ORDER BY country_id, mitra_no",
        TWO_MINUTES,
    )
    .await
    {
        Ok(result) => result,
        Err(error) => return db_error(error, "Failed to fetch game bootstrap data."),
    };
    let (building_rows, _building_etag) = match cached_query(
        &state,
        "bootstrap:buildings",
        "SELECT source_file, file_order, entry_key, entry_order, metadata FROM database_building_metadata ORDER BY file_order, entry_order",
        TWO_MINUTES,
    )
    .await
    {
        Ok(result) => result,
        Err(error) => return db_error(error, "Failed to fetch game bootstrap data."),
    };
    let (subsidy_rows, _subsidy_etag) = match cached_query(
        &state,
        "bootstrap:subsidy",
        "SELECT id, item_id, name, category, description, is_subsidized_default, budget_cost, approval_impact, inflation_reduction, demo_risk FROM database_kebijakan_subsidi ORDER BY id ASC",
        TWO_MINUTES,
    )
    .await
    {
        Ok(result) => result,
        Err(error) => return db_error(error, "Failed to fetch game bootstrap data."),
    };

    let mut slug_by_id: BTreeMap<i64, String> = BTreeMap::new();
    if let Some(rows) = relations.as_array() {
        for row in rows {
            if let (Some(id), Some(slug)) = (
                row.get("country_id").and_then(Value::as_i64),
                row.get("country_slug").and_then(Value::as_str),
            ) {
                slug_by_id.entry(id).or_insert_with(|| slug.to_owned());
            }
        }
    }
    let mut id_to_index: HashMap<i64, usize> = HashMap::with_capacity(slug_by_id.len());
    let mut slugs: Vec<String> = Vec::with_capacity(slug_by_id.len());
    for (idx, (id, slug)) in slug_by_id.into_iter().enumerate() {
        id_to_index.insert(id, idx);
        slugs.push(slug);
    }
    let n = slugs.len();
    let mut matrix_bytes = vec![50u8; n * n];
    for i in 0..n {
        matrix_bytes[i * n + i] = 100;
    }
    if let Some(rows) = relations.as_array() {
        for row in rows {
            if let (Some(cid), Some(tid), Some(rel)) = (
                row.get("country_id").and_then(Value::as_i64),
                row.get("target_country_id").and_then(Value::as_i64),
                row.get("relation").and_then(Value::as_i64),
            ) {
                if let (Some(&i), Some(&j)) = (id_to_index.get(&cid), id_to_index.get(&tid)) {
                    matrix_bytes[i * n + j] = rel.clamp(0, 100) as u8;
                }
            }
        }
    }
    let relation_matrix = json!({
        "slugs": slugs,
        "valuesBase64": BASE64.encode(&matrix_bytes),
    });

    let mut building_metadata = Map::new();
    if let Some(rows) = building_rows.as_array() {
        for row in rows {
            if let (Some(key), Some(metadata)) = (
                row.get("entry_key").and_then(Value::as_str),
                row.get("metadata"),
            ) {
                let parsed = match metadata {
                    Value::String(raw) => {
                        serde_json::from_str::<Value>(raw).unwrap_or(Value::Object(Map::new()))
                    }
                    value => value.clone(),
                };
                building_metadata.insert(key.to_owned(), parsed);
            }
        }
    }
    let value = json!({
        "relationMatrix": relation_matrix,
        "embassies": embassies,
        "tradeAgreements": trade_agreements,
        "buildingMetadata": building_metadata,
        "subsidyPolicies": subsidy_rows,
    });
    let etag = cache::set(&state, "bootstrap:bundle_v2", value.clone(), TWO_MINUTES).await;
    cached_response(&value, &etag, &headers)
}

pub async fn war_simulation(request: axum::extract::Request) -> Response {
    let body = match to_bytes(request.into_body(), 50_000).await {
        Ok(body) => body,
        Err(error) if error.to_string().contains("length limit") => {
            return json_response(
                StatusCode::PAYLOAD_TOO_LARGE,
                json!({ "error": "Payload body exceeds maximum limit (50KB)" }),
            );
        }
        Err(_) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Invalid JSON payload format" }),
            );
        }
    };
    let input: Value = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Invalid JSON payload format" }),
            );
        }
    };
    match battle::simulate(&input) {
        Ok(result) => Json(result).into_response(),
        Err(issues) => json_response(
            StatusCode::BAD_REQUEST,
            json!({
                "error": "Validation error: invalid request payload",
                "issues": issues,
            }),
        ),
    }
}

pub async fn client_error(request: axum::extract::Request) -> Response {
    let body = match to_bytes(request.into_body(), 50_000).await {
        Ok(body) => body,
        Err(error) if error.to_string().contains("length limit") => {
            return json_response(
                StatusCode::PAYLOAD_TOO_LARGE,
                json!({ "error": "Payload exceeds limit (50KB)" }),
            );
        }
        Err(_) => return json_response(StatusCode::BAD_REQUEST, json!({ "success": false })),
    };
    let payload: Value = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "success": false, "error": "Invalid JSON" }),
            );
        }
    };
    if !payload.is_object() {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "success": false, "error": "Invalid payload structure" }),
        );
    }
    for (field, max) in [
        ("message", 2_000usize),
        ("stack", 10_000),
        ("componentStack", 10_000),
    ] {
        if payload
            .get(field)
            .and_then(Value::as_str)
            .map(str::len)
            .unwrap_or(0)
            > max
        {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "success": false, "error": "Invalid payload structure" }),
            );
        }
        if payload.get(field).is_some() && !payload[field].is_string() {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "success": false, "error": "Invalid payload structure" }),
            );
        }
    }
    if payload
        .get("timestamp")
        .is_some_and(|value| !value.is_string() && !value.is_number())
    {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "success": false, "error": "Invalid payload structure" }),
        );
    }
    tracing::warn!(report = %payload, "[CLIENT ERROR REPORT]");
    json_response(StatusCode::OK, json!({ "success": true }))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TimingPayload {
    date: String,
    tick_to_paint_ms: f64,
    commit_ms: f64,
    queued_ms: f64,
    speed: f64,
    source: String,
    rust_date_ms: f64,
    player_present: bool,
    long_task_ms: f64,
}

pub async fn simulation_date_timing(
    State(state): State<AppState>,
    request: axum::extract::Request,
) -> Response {
    let (parts, body) = request.into_parts();
    let headers = parts.headers;
    let origin = headers.get("origin").and_then(|value| value.to_str().ok());
    let request_host = headers
        .get("x-forwarded-host")
        .or_else(|| headers.get("host"))
        .and_then(|value| value.to_str().ok());
    let protocol = headers
        .get("x-forwarded-proto")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .map(str::trim)
        .unwrap_or("http");
    let Some((origin, request_host)) = origin.zip(request_host) else {
        return json_response(
            StatusCode::FORBIDDEN,
            json!({ "error": "Origin tidak valid." }),
        );
    };
    let origin_url = match url::Url::parse(origin) {
        Ok(url) => url,
        Err(_) => {
            return json_response(
                StatusCode::FORBIDDEN,
                json!({ "error": "Origin tidak valid." }),
            );
        }
    };
    let request_url = url::Url::parse(&format!("{protocol}://{request_host}")).ok();
    let same_origin = request_url
        .as_ref()
        .map(|request_url| {
            origin_url.scheme() == request_url.scheme()
                && origin_url.host_str() == request_url.host_str()
                && origin_url.port_or_known_default() == request_url.port_or_known_default()
        })
        .unwrap_or(false);
    let request_hostname = request_url
        .as_ref()
        .and_then(url::Url::host_str)
        .unwrap_or(request_host);
    let local_alias = std::env::var("NODE_ENV").as_deref() == Ok("development")
        && matches!(origin_url.scheme(), "http" | "tauri")
        && is_local_hostname(origin_url.host_str().unwrap_or(""))
        && is_local_hostname(request_hostname);
    if !same_origin && !local_alias {
        return json_response(
            StatusCode::FORBIDDEN,
            json!({ "error": "Origin tidak valid." }),
        );
    }
    let body = match to_bytes(body, 2048).await {
        Ok(body) => body,
        Err(_) => {
            return json_response(
                StatusCode::PAYLOAD_TOO_LARGE,
                json!({ "error": "Payload terlalu besar." }),
            );
        }
    };
    let payload: TimingPayload = match serde_json::from_slice(&body) {
        Ok(payload) => payload,
        Err(_) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Payload JSON tidak valid." }),
            );
        }
    };
    if !valid_date(&payload.date)
        || ![
            payload.tick_to_paint_ms,
            payload.commit_ms,
            payload.queued_ms,
            payload.rust_date_ms,
            payload.long_task_ms,
        ]
        .iter()
        .all(|value| value.is_finite() && *value >= 0.0)
        || !payload.speed.is_finite()
        || payload.speed <= 0.0
        || !["clock", "date-commit"].contains(&payload.source.as_str())
    {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Data timing pergantian tanggal tidak valid." }),
        );
    }
    tracing::info!(
        date = %payload.date,
        tick_to_paint_ms = payload.tick_to_paint_ms,
        commit_ms = payload.commit_ms,
        queued_ms = payload.queued_ms,
        rust_date_ms = payload.rust_date_ms,
        long_task_ms = payload.long_task_ms,
        player_present = payload.player_present,
        source = %payload.source,
        speed = payload.speed,
        "[simulation-date]"
    );
    let _ = state;
    json_response(StatusCode::OK, json!({ "logged": true }))
}

fn valid_date(value: &str) -> bool {
    value.len() == 10
        && chrono::NaiveDate::parse_from_str(value, "%Y-%m-%d")
            .map(|date| date.format("%Y-%m-%d").to_string() == value)
            .unwrap_or(false)
}

fn is_local_hostname(host: &str) -> bool {
    let host = host.trim_matches(['[', ']']).to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".localhost") || host == "::1" {
        return true;
    }
    let octets: Vec<u8> = host
        .split('.')
        .filter_map(|part| part.parse().ok())
        .collect();
    if octets.len() != 4 {
        return false;
    }
    octets[0] == 10
        || octets[0] == 127
        || (octets[0] == 172 && (16..=31).contains(&octets[1]))
        || (octets[0] == 192 && octets[1] == 168)
        || (octets[0] == 169 && octets[1] == 254)
}

pub async fn country_data_version(State(state): State<AppState>) -> Response {
    let path = state
        .repo_root
        .join("json/semua_fitur_negara/1_pembangunan/1_produksi/2_sektor_mineral_kritis");
    match latest_mtime(&path) {
        Ok(version) => Json(json!({ "version": version })).into_response(),
        Err(error) => {
            tracing::error!(%error, "Failed to get country data version");
            Json(json!({ "version": 0 })).into_response()
        }
    }
}

fn latest_mtime(path: &Path) -> std::io::Result<u128> {
    if !path.exists() {
        return Ok(0);
    }
    let mut latest = 0u128;
    for entry in std::fs::read_dir(path)? {
        let entry = entry?;
        let metadata = entry.metadata()?;
        if metadata.is_dir() {
            latest = latest.max(latest_mtime(&entry.path())?);
        } else if let Ok(modified) = metadata.modified() {
            latest = latest.max(
                modified
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis(),
            );
        }
    }
    Ok(latest)
}

pub async fn building_metadata(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if let Some(response) = cached_response_from_state(
        &state,
        "api_building_metadata",
        "SELECT entry_key, metadata FROM database_building_metadata ORDER BY file_order, entry_order",
        Duration::from_secs(300),
        &headers,
    )
    .await
    {
        return response;
    }
    let rows = match db::query_rows(
        &state.db,
        "SELECT entry_key, metadata FROM database_building_metadata ORDER BY file_order, entry_order",
    )
    .await
    {
        Ok(rows) => rows,
        Err(error) => return db_error(error, "Failed to load building metadata."),
    };
    let mut map = Map::new();
    for row in rows {
        if let (Some(key), Some(value)) = (
            row.get("entry_key").and_then(Value::as_str),
            row.get("metadata"),
        ) {
            let parsed = value
                .as_str()
                .and_then(|text| serde_json::from_str(text).ok())
                .unwrap_or_else(|| value.clone());
            map.insert(key.to_owned(), parsed);
        }
    }
    let value = Value::Object(map);
    let etag = cache::set(
        &state,
        "api_building_metadata",
        value.clone(),
        Duration::from_secs(300),
    )
    .await;
    cache::response(
        &value,
        &etag,
        &headers,
        "public, max-age=120, stale-while-revalidate=300",
    )
}

async fn cached_response_from_state(
    state: &AppState,
    key: &str,
    _sql: &str,
    ttl: Duration,
    headers: &HeaderMap,
) -> Option<Response> {
    cache::get(state, key, ttl)
        .await
        .map(|(value, etag)| cached_response(&value, &etag, headers))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RequirementsQuery {
    category: Option<String>,
    #[serde(rename = "buildingKey")]
    building_key: Option<String>,
}

#[derive(Clone, serde::Serialize)]
struct RequirementItem {
    group: String,
    label: String,
    #[serde(rename = "resourceKey")]
    resource_key: String,
}

#[derive(serde::Serialize)]
struct BuildingRequirements {
    category: String,
    #[serde(rename = "buildingKey")]
    building_key: String,
    requirements: Vec<RequirementItem>,
}

pub async fn production_requirements(
    State(state): State<AppState>,
    Query(query): Query<RequirementsQuery>,
) -> Response {
    let category = query.category.unwrap_or_default().trim().to_owned();
    let folder = match category.as_str() {
        "kelistrikan" => "1_kelistrikan",
        "mineral" => "2_mineral_kritis",
        "manufaktur" => "3_manufaktur",
        "peternakan" => "4_peternakan",
        "agrikultur" => "5_agrikultur",
        "perikanan" => "6_perikanan",
        "olahan pangan" => "7_olahan_pangan",
        _ => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Kategori requirements tidak ditemukan" }),
            );
        }
    };
    let base_candidates = [
        state.app_root.join("src/app/page/navigasi_menu/2_navigasi_bawah/5_pembangunan/1_produksi/construction_support/1_produksi"),
        state.repo_root.join("apps/src/app/page/navigasi_menu/2_navigasi_bawah/5_pembangunan/1_produksi/construction_support/1_produksi"),
    ];
    let base = base_candidates.iter().find(|candidate| candidate.is_dir());
    let Some(base) = base else {
        return json_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Cannot locate production requirements data." }),
        );
    };
    let content = match tokio::fs::read_to_string(base.join(folder).join("requirements.txt")).await
    {
        Ok(content) => content,
        Err(error) => {
            tracing::error!(%error, category, "Failed to read production requirements");
            return json_response(
                StatusCode::INTERNAL_SERVER_ERROR,
                json!({ "error": "Failed to load production requirements." }),
            );
        }
    };
    let entries = parse_requirements(&content, &category);
    if let Some(key) = query.building_key.filter(|key| !key.trim().is_empty()) {
        match entries.into_iter().find(|entry| entry.building_key == key) {
            Some(building) => {
                Json(json!({ "requirements": building.requirements })).into_response()
            }
            None => json_response(
                StatusCode::NOT_FOUND,
                json!({ "error": "Bangunan tidak ditemukan dalam requirements" }),
            ),
        }
    } else {
        Json(json!({ "requirements": entries })).into_response()
    }
}

fn parse_requirements(content: &str, category: &str) -> Vec<BuildingRequirements> {
    let building_re = regex::Regex::new(r"^\s*\d+\.\s*([^\s].*)$").expect("valid building regex");
    let group_re = regex::Regex::new(r"^\s*>\s*(.+)$").expect("valid group regex");
    let item_re = regex::Regex::new(r"^\s*([^>].*?)(?:\s*\(dari\s*([^\)]+)\))?\s*$")
        .expect("valid item regex");
    let mut entries = Vec::new();
    let mut current: Option<BuildingRequirements> = None;
    let mut group = "pembangunan".to_owned();
    for line in content.lines() {
        if let Some(captures) = building_re.captures(line) {
            if let Some(building) = current.take() {
                entries.push(building);
            }
            current = Some(BuildingRequirements {
                category: category.to_owned(),
                building_key: captures[1].trim().to_owned(),
                requirements: Vec::new(),
            });
            group = "pembangunan".to_owned();
            continue;
        }
        if let Some(captures) = group_re.captures(line) {
            if current.is_some() {
                group = captures[1].trim().trim_end_matches(':').trim().to_owned();
            }
            continue;
        }
        if let (Some(building), Some(captures)) = (current.as_mut(), item_re.captures(line)) {
            let label = captures[1].trim().to_owned();
            if label.is_empty() {
                continue;
            }
            let resource_key = captures
                .get(2)
                .map(|value| value.as_str().trim().to_owned())
                .unwrap_or_else(|| {
                    label
                        .split_whitespace()
                        .collect::<Vec<_>>()
                        .join("_")
                        .to_lowercase()
                });
            if !resource_key.is_empty() {
                building.requirements.push(RequirementItem {
                    group: group.clone(),
                    label,
                    resource_key,
                });
            }
        }
    }
    if let Some(building) = current {
        entries.push(building);
    }
    entries
}

pub async fn embassy_data(State(state): State<AppState>, headers: HeaderMap) -> Response {
    cached_endpoint(&state, &headers, "api_embassy_data", "SELECT country_slug, mitra_country, embassy_type, status FROM database_kedutaan_besar ORDER BY country_id, mitra_no", TWO_MINUTES, "database_kedutaan_besar returned no rows").await
}

pub async fn trade_agreement_data(State(state): State<AppState>, headers: HeaderMap) -> Response {
    cached_endpoint(&state, &headers, "api_trade_agreement_data", "SELECT country_slug, mitra_no, mitra_country, trade_type, status FROM database_mitra_perdagangan ORDER BY country_id, mitra_no", TWO_MINUTES, "database_mitra_perdagangan returned no rows").await
}

pub async fn relations_data(State(state): State<AppState>, headers: HeaderMap) -> Response {
    cached_endpoint(&state, &headers, "api_relations_data", "SELECT country_slug, target_country, relation FROM database_hubungan_antar_negara ORDER BY country_id, target_country_id", TWO_MINUTES, "database_hubungan_antar_negara returned no rows").await
}

pub async fn kebijakan_subsidi(State(state): State<AppState>, headers: HeaderMap) -> Response {
    cached_endpoint(&state, &headers, "api_kebijakan_subsidi", "SELECT id, item_id, name, category, description, is_subsidized_default, budget_cost, approval_impact, inflation_reduction, demo_risk FROM database_kebijakan_subsidi ORDER BY id ASC", Duration::from_secs(300), "").await
}

async fn cached_endpoint(
    state: &AppState,
    headers: &HeaderMap,
    key: &str,
    sql: &str,
    ttl: Duration,
    empty_error: &str,
) -> Response {
    if let Some((value, etag)) = cache::get(state, key, ttl).await {
        return cached_response(&value, &etag, headers);
    }
    match db::query_rows(&state.db, sql).await {
        Ok(rows) if !empty_error.is_empty() && rows.is_empty() => json_response(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": empty_error }),
        ),
        Ok(rows) => {
            let value = Value::Array(rows);
            let etag = cache::set(state, key, value.clone(), ttl).await;
            cached_response(&value, &etag, headers)
        }
        Err(error) => db_error(error, "Failed to fetch database data."),
    }
}

pub async fn retired_subsidy() -> Response {
    json_response(
        StatusCode::GONE,
        json!({ "error": "Subsidy state is session-only; save it through /api/game-save." }),
    )
}

pub async fn retired_economy() -> Response {
    json_response(
        StatusCode::GONE,
        json!({ "error": "Economic policy state is session-only; save it through /api/game-save." }),
    )
}

pub async fn travel_fuel_data(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    if let Some(response) = rate_limit::check(&state, &headers, Tier::Standard, None).await {
        return response;
    }
    if query.len() != 2 || !query.contains_key("origin") || !query.contains_key("target") {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter tidak valid: expected origin and target only" }),
        );
    }
    let origin = query.get("origin").map(|value| value.trim()).unwrap_or("");
    let target = query.get("target").map(|value| value.trim()).unwrap_or("");
    if origin.is_empty()
        || origin.len() > 100
        || target.is_empty()
        || target.len() > 100
        || origin.eq_ignore_ascii_case(target)
    {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter tidak valid: origin/target must be distinct non-empty values" }),
        );
    }
    let result = sqlx::query("SELECT country_slug, target_country_slug, konsumsi_minyak FROM database_perjalanan_antar_negara WHERE country_slug = ? AND target_country_slug = ? LIMIT 1")
        .bind(origin.to_lowercase())
        .bind(target.to_lowercase())
        .fetch_optional(&state.db)
        .await;
    match result {
        Ok(Some(row)) => {
            let value = db::row_to_json(&row);
            let country_slug = value
                .get("country_slug")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let target_country_slug = value
                .get("target_country_slug")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let consumption = db::value_to_f64(value.get("konsumsi_minyak"));
            if !consumption.is_some_and(|number| number.is_finite() && number >= 0.0) {
                tracing::error!("Invalid konsumsi_minyak in database_perjalanan_antar_negara");
                return json_response(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    json!({ "error": "Gagal memproses data rute perjalanan." }),
                );
            }
            Json(json!({
                "country_slug": country_slug,
                "target_country_slug": target_country_slug,
                "konsumsi_minyak": consumption.unwrap_or_default()
            }))
            .into_response()
        }
        Ok(None) => json_response(
            StatusCode::NOT_FOUND,
            json!({ "error": "Data konsumsi bahan bakar rute tidak ditemukan." }),
        ),
        Err(error) => db_error(error, "Gagal memproses data rute perjalanan."),
    }
}

pub async fn tourism_data(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    if let Some(response) = rate_limit::check(&state, &headers, Tier::Standard, None).await {
        return response;
    }
    if query.len() > 1 || query.keys().any(|key| key != "country") {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter query tidak valid: expected country only" }),
        );
    }
    let country = query.get("country").map(|value| value.trim());
    if country.is_some_and(|country| country.is_empty() || country.len() > 100) {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter query tidak valid" }),
        );
    }
    let rows = match db::query_rows(&state.db, "SELECT * FROM database_tempat_wisata").await {
        Ok(rows) => rows,
        Err(error) => return db_error(error, "Gagal memproses data tempat wisata."),
    };
    let Some(country) = country else {
        return Json(json!({ "status": "ok", "data": rows })).into_response();
    };
    let normalized = country.to_lowercase();
    let data: Vec<Value> = rows
        .iter()
        .filter(|row| {
            row.get("country_slug")
                .and_then(Value::as_str)
                .map(|slug| {
                    slug.to_lowercase() == normalized
                        || slug.replace('_', " ").to_lowercase() == normalized
                })
                .unwrap_or(false)
        })
        .map(|row| {
            json!({
                "nama": row.get("nama_wisata").cloned().unwrap_or(Value::Null),
                "penghasilan": row.get("penghasilan").cloned().unwrap_or(Value::Null)
            })
        })
        .collect();
    Json(json!({ "country": country, "tempat_wisata": data })).into_response()
}

pub async fn price_data(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    if let Some(response) = rate_limit::check(&state, &headers, Tier::Standard, None).await {
        return response;
    }
    if query.len() != 1 || !query.contains_key("country") {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter query tidak valid: expected country only" }),
        );
    }
    let country = query.get("country").map(|value| value.trim()).unwrap_or("");
    if country.is_empty() || country.len() > 100 {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter query tidak valid" }),
        );
    }
    let row = sqlx::query(
        "SELECT country, country_slug, harga_beras, harga_daging_sapi, harga_ayam, harga_minyak_goreng, harga_gula, harga_telur, harga_listrik, harga_air FROM database_harga_barang WHERE LOWER(country) = LOWER(?) OR LOWER(country_slug) = LOWER(?) OR REPLACE(LOWER(country_slug), '_', ' ') = LOWER(?) LIMIT 1",
    )
    .bind(country)
    .bind(country)
    .bind(country)
    .fetch_optional(&state.db)
    .await;
    match row {
        Ok(Some(row)) => {
            let row = db::row_to_json(&row);
            let mut prices = Map::new();
            for name in [
                "harga_beras",
                "harga_daging_sapi",
                "harga_ayam",
                "harga_minyak_goreng",
                "harga_gula",
                "harga_telur",
                "harga_listrik",
                "harga_air",
            ] {
                let number = db::value_to_f64(row.get(name)).unwrap_or(0.0);
                prices.insert(name.to_owned(), json!(number));
            }
            Json(json!({ "country": country, "prices": prices })).into_response()
        }
        Ok(None) => Json(json!({ "country": country, "prices": null })).into_response(),
        Err(error) => db_error(error, "Gagal memproses data harga barang."),
    }
}

pub async fn pajak_negara(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    if let Some(response) = rate_limit::check(&state, &headers, Tier::Standard, None).await {
        return response;
    }
    if query.len() > 2 || query.keys().any(|key| key != "country" && key != "slug") {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Parameter query tidak valid" }),
        );
    }
    let (sql, param) = if let Some(slug) = query.get("slug") {
        if slug.trim().is_empty() || slug.len() > 100 {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Parameter query tidak valid" }),
            );
        }
        (
            "SELECT * FROM database_pajak_negara WHERE LOWER(country_slug) = LOWER(?) LIMIT 1",
            Some(slug.trim().to_owned()),
        )
    } else if let Some(country) = query.get("country") {
        if country.trim().is_empty() || country.len() > 100 {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Parameter query tidak valid" }),
            );
        }
        (
            "SELECT * FROM database_pajak_negara WHERE LOWER(country) = LOWER(?) OR REPLACE(LOWER(country_slug), '_', ' ') = LOWER(?) LIMIT 1",
            Some(country.trim().to_owned()),
        )
    } else {
        ("SELECT * FROM database_pajak_negara", None)
    };
    let result = if let Some(param) = param {
        let mut query = sqlx::query(sql).bind(param.clone());
        if sql.contains("OR REPLACE") {
            query = query.bind(param);
        }
        query.fetch_all(&state.db).await
    } else {
        sqlx::query(sql).fetch_all(&state.db).await
    };
    match result {
        Ok(rows) => {
            let values: Vec<Value> = rows
                .iter()
                .map(|row| {
                    let mut object = db::row_to_json(row);
                    for field in [
                        "tarif_ppn",
                        "tarif_korporasi",
                        "tarif_penghasilan",
                        "tarif_bea_cukai",
                        "tarif_lingkungan",
                    ] {
                        let value = db::value_to_f64(object.get(field)).unwrap_or(0.0);
                        object[field] = json!(value);
                    }
                    object
                })
                .collect();
            if query.contains_key("slug") || query.contains_key("country") {
                values
                    .first()
                    .cloned()
                    .map(Json)
                    .map(IntoResponse::into_response)
                    .unwrap_or_else(|| Json(Value::Null).into_response())
            } else {
                Json(json!(values)).into_response()
            }
        }
        Err(error) => db_error(error, "Gagal memproses data pajak."),
    }
}

pub async fn doktrin_keterbukaan(
    State(state): State<AppState>,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    if query.len() > 1 || query.keys().any(|key| key != "country") {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Invalid query parameters" }),
        );
    }
    let rows = if let Some(country) = query
        .get("country")
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
    {
        let rows = sqlx::query("SELECT * FROM database_doktrin_keterbukaan WHERE LOWER(country) = LOWER(?) OR LOWER(name_en) = LOWER(?) LIMIT 1")
            .bind(country)
            .bind(country)
            .fetch_all(&state.db)
            .await;
        match rows {
            Ok(rows) if !rows.is_empty() => rows,
            Ok(_) => match sqlx::query("SELECT * FROM database_doktrin_keterbukaan")
                .fetch_all(&state.db)
                .await
            {
                Ok(rows) => rows,
                Err(error) => return db_error(error, "Failed to fetch openness doctrine data."),
            },
            Err(error) => return db_error(error, "Failed to fetch openness doctrine data."),
        }
    } else {
        match sqlx::query("SELECT * FROM database_doktrin_keterbukaan")
            .fetch_all(&state.db)
            .await
        {
            Ok(rows) => rows,
            Err(error) => return db_error(error, "Failed to fetch openness doctrine data."),
        }
    };
    let mapped: Vec<Value> = rows
        .iter()
        .map(|row| {
            let raw = db::row_to_json(row);
            let mut item = Map::new();
            for (target, source) in [
                ("id", "id"),
                ("country", "country"),
                ("name_en", "name_en"),
                ("speechScore", "speech_score"),
                ("religionScore", "religion_score"),
                ("demoScore", "demo_score"),
                ("transparencyScore", "transparency_score"),
                ("mediaScore", "media_score"),
                ("internetScore", "internet_score"),
                ("borderScore", "border_score"),
                ("tradeScore", "trade_score"),
                ("diplomacyScore", "diplomacy_score"),
                ("opennessIndex", "openness_index"),
            ] {
                item.insert(
                    target.to_owned(),
                    raw.get(source)
                        .cloned()
                        .or_else(|| raw.get(target).cloned())
                        .unwrap_or(Value::Null),
                );
            }
            Value::Object(item)
        })
        .collect();
    if query.contains_key("country") && !mapped.is_empty() {
        Json(mapped[0].clone()).into_response()
    } else {
        Json(json!(mapped)).into_response()
    }
}

pub async fn sda_data(
    State(state): State<AppState>,
    Query(query): Query<std::collections::HashMap<String, String>>,
) -> Response {
    let fields = [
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
    if let Some(country) = query
        .get("country")
        .filter(|value| !value.trim().is_empty())
    {
        let row = sqlx::query("SELECT country, country_slug, emas, uranium, batu_bara, minyak_bumi, gas_alam, garam, litium, logam_tanah_jarang, bijih_besi FROM database_sda WHERE LOWER(country) = LOWER(?) OR LOWER(country_slug) = LOWER(?) OR REPLACE(LOWER(country_slug), '_', ' ') = LOWER(?) LIMIT 1")
            .bind(country.trim()).bind(country.trim()).bind(country.trim()).fetch_optional(&state.db).await;
        return match row {
            Ok(Some(row)) => {
                let row = db::row_to_json(&row);
                let mut object = Map::new();
                for field in fields {
                    object.insert(
                        field.to_owned(),
                        json!(row.get(field).map(sqlite_truthy).unwrap_or(false)),
                    );
                }
                Json(Value::Object(object)).into_response()
            }
            Ok(None) => json_response(
                StatusCode::NOT_FOUND,
                json!({ "error": "Country not found" }),
            ),
            Err(error) => db_error(error, "Failed to fetch SDA data"),
        };
    }
    match db::query_rows(&state.db, "SELECT * FROM database_sda").await {
        Ok(rows) => {
            let mut result = Map::new();
            for row in rows {
                if let Some(country) = row.get("country").and_then(Value::as_str) {
                    let mut resources = Map::new();
                    for field in fields {
                        resources.insert(
                            field.to_owned(),
                            json!(row.get(field).map(sqlite_truthy).unwrap_or(false)),
                        );
                    }
                    result.insert(country.to_owned(), Value::Object(resources));
                }
            }
            Json(Value::Object(result)).into_response()
        }
        Err(error) => db_error(error, "Failed to fetch SDA data"),
    }
}

fn sqlite_truthy(value: &Value) -> bool {
    match value {
        Value::Bool(value) => *value,
        Value::Number(value) => value.as_f64().unwrap_or(0.0) != 0.0,
        Value::String(value) => !value.is_empty() && value != "0",
        _ => false,
    }
}

pub async fn icbm_data(State(state): State<AppState>) -> Response {
    match db::query_rows(
        &state.db,
        "SELECT * FROM database_icbm_negara ORDER BY country_id ASC",
    )
    .await
    {
        Ok(rows) => Json(json!(rows)).into_response(),
        Err(error) => db_error(error, "Gagal mengambil data ICBM"),
    }
}

#[allow(dead_code)]
fn _path(_: PathBuf, _: &Path) {}
