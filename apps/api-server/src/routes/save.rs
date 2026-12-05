use axum::{
    Json,
    body::to_bytes,
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use serde_json::{Map, Value, json};
use sqlx::Row;
use uuid::Uuid;

use crate::{
    AppState, auth, db,
    rate_limit::{self, Tier},
};

const MAX_SAVE_BYTES: usize = 15 * 1024 * 1024;
const CACHE_CONTROL: &str = "private, no-store, no-cache, must-revalidate";

fn json_response(status: StatusCode, value: Value) -> Response {
    let mut response = (status, Json(value)).into_response();
    response.headers_mut().insert(
        "cache-control",
        CACHE_CONTROL.parse().expect("valid cache-control header"),
    );
    response
        .headers_mut()
        .insert("pragma", "no-cache".parse().unwrap());
    response
}

fn db_error(error: sqlx::Error, message: &'static str) -> Response {
    tracing::error!(%error, "Game save database operation failed");
    json_response(
        StatusCode::INTERNAL_SERVER_ERROR,
        json!({ "error": message }),
    )
}

pub async fn get_saves(
    State(state): State<AppState>,
    headers: HeaderMap,
    request: axum::extract::Request,
) -> Response {
    let owner = match auth::require_user(&state, &headers).await {
        Ok(owner) => owner,
        Err(response) => return auth_response(response),
    };
    if let Err(error) = db::ensure_game_saves_schema(&state.db).await {
        return db_error(error, "Failed to fetch game saves.");
    }
    let id = request.uri().query().and_then(|query| {
        url::form_urlencoded::parse(query.as_bytes())
            .find(|(key, value)| key == "id" && !value.trim().is_empty())
            .map(|(_, value)| value.trim().to_owned())
    });

    if let Some(raw_id) = id {
        let numeric = raw_id.parse::<i64>().ok().filter(|value| *value > 0);
        let row = if let Some(numeric_id) = numeric {
            sqlx::query("SELECT * FROM game_saves WHERE (id = ? OR save_uuid = ?) AND owner_uid = ? LIMIT 1")
                .bind(numeric_id)
                .bind(&raw_id)
                .bind(&owner)
                .fetch_optional(&state.db)
                .await
        } else {
            sqlx::query("SELECT * FROM game_saves WHERE save_uuid = ? AND owner_uid = ? LIMIT 1")
                .bind(&raw_id)
                .bind(&owner)
                .fetch_optional(&state.db)
                .await
        };
        return match row {
            Ok(Some(row)) => {
                let mut value = db::row_to_json(&row);
                let budget = row
                    .try_get::<Option<f64>, _>("anggaran")
                    .ok()
                    .flatten()
                    .unwrap_or(0.0);
                value["anggaran"] = json!(budget.round());
                if value.get("version").and_then(Value::as_i64).is_none() {
                    value["version"] = json!(1);
                }
                if value
                    .get("schema_version")
                    .and_then(Value::as_str)
                    .is_none()
                {
                    value["schema_version"] = json!("v1");
                }
                if value
                    .get("updated_at")
                    .and_then(Value::as_str)
                    .map(str::is_empty)
                    .unwrap_or(true)
                {
                    let created_at = value.get("created_at").cloned().unwrap_or(Value::Null);
                    value["updated_at"] = created_at;
                }
                let details = match value.get("country_detail") {
                    Some(Value::String(text)) if text.is_empty() => None,
                    Some(Value::String(text)) => match serde_json::from_str::<Value>(text) {
                        Ok(details) => Some(details),
                        Err(error) => {
                            tracing::error!(%error, "Stored save contains invalid country_detail JSON");
                            return json_response(
                                StatusCode::INTERNAL_SERVER_ERROR,
                                json!({ "error": "Failed to fetch game saves." }),
                            );
                        }
                    },
                    Some(Value::Null) | None => None,
                    Some(details) => Some(details.clone()),
                };
                value["countryDetail"] = match details {
                    Some(details) => match normalize_country_financial_state(details) {
                        Ok(details) => details,
                        Err(message) => {
                            tracing::error!(%message, "Stored save contains invalid currency values");
                            return json_response(
                                StatusCode::INTERNAL_SERVER_ERROR,
                                json!({ "error": "Failed to fetch game saves." }),
                            );
                        }
                    },
                    None => Value::Null,
                };
                secure_response(Json(value).into_response())
            }
            Ok(None) => json_response(
                StatusCode::NOT_FOUND,
                json!({ "error": "Save file not found." }),
            ),
            Err(error) => db_error(error, "Failed to fetch game saves."),
        };
    }

    let rows = sqlx::query(
        "SELECT id, save_uuid, save_name, country_name, country_iso, game_date, capital,
                jumlah_penduduk, anggaran, ideology, religion, un_vote,
                COALESCE(version, 1) AS version,
                COALESCE(schema_version, 'v1') AS schema_version,
                COALESCE(updated_at, created_at) AS updated_at,
                created_at
         FROM game_saves
         WHERE owner_uid = ?
         ORDER BY COALESCE(updated_at, created_at) DESC, id DESC",
    )
    .bind(owner)
    .fetch_all(&state.db)
    .await;
    match rows {
        Ok(rows) => {
            let values: Vec<Value> = rows
                .iter()
                .map(|row| {
                    let mut value = db::row_to_json(row);
                    let budget = row
                        .try_get::<Option<f64>, _>("anggaran")
                        .ok()
                        .flatten()
                        .unwrap_or(0.0);
                    value["anggaran"] = json!(budget.round());
                    value
                })
                .collect();
            secure_response(Json(json!(values)).into_response())
        }
        Err(error) => db_error(error, "Failed to fetch game saves."),
    }
}

pub async fn save_game(
    State(state): State<AppState>,
    headers: HeaderMap,
    request: axum::extract::Request,
) -> Response {
    let owner = match auth::require_user(&state, &headers).await {
        Ok(owner) => owner,
        Err(response) => return auth_response(response),
    };
    if let Some(response) = rate_limit::check(&state, &headers, Tier::Strict, Some(&owner)).await {
        return response;
    }
    if headers
        .get("content-length")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<usize>().ok())
        .map(|length| length > MAX_SAVE_BYTES)
        .unwrap_or(false)
    {
        return json_response(
            StatusCode::PAYLOAD_TOO_LARGE,
            json!({ "error": "Payload save file melebihi batas ukuran 15MB." }),
        );
    }
    let body = match to_bytes(request.into_body(), MAX_SAVE_BYTES).await {
        Ok(body) => body,
        Err(_) => {
            return json_response(
                StatusCode::PAYLOAD_TOO_LARGE,
                json!({ "error": "Payload save file melebihi batas ukuran 15MB." }),
            );
        }
    };
    let payload: Value = match serde_json::from_slice(&body) {
        Ok(value) => value,
        Err(_) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": "Format JSON payload tidak valid." }),
            );
        }
    };
    let parsed = match validate_payload(payload) {
        Ok(payload) => payload,
        Err(message) => {
            return json_response(
                StatusCode::BAD_REQUEST,
                json!({ "error": format!("Payload tidak valid: {message}") }),
            );
        }
    };
    if let Err(error) = db::ensure_game_saves_schema(&state.db).await {
        return db_error(error, "Failed to save game state.");
    }

    if let Some(idempotency_key) = parsed.idempotency_key.as_deref() {
        let existing = sqlx::query(
            "SELECT id, save_uuid, version FROM game_saves WHERE owner_uid = ? AND idempotency_key = ? ORDER BY id DESC LIMIT 1",
        )
        .bind(&owner)
        .bind(idempotency_key)
        .fetch_optional(&state.db)
        .await;
        match existing {
            Ok(Some(row)) => {
                let id: i64 = row.try_get("id").unwrap_or_default();
                let uuid: Option<String> = row.try_get("save_uuid").ok();
                let version: Option<i64> = row.try_get("version").ok();
                return json_response(
                    StatusCode::OK,
                    json!({
                        "success": true,
                        "insertId": id,
                        "saveUuid": uuid,
                        "version": version.unwrap_or(1),
                        "message": "Game state saved successfully (idempotent)."
                    }),
                );
            }
            Ok(None) => {}
            Err(error) => return db_error(error, "Failed to save game state."),
        }
    }

    let budget_input = parsed
        .budget
        .as_ref()
        .or_else(|| parsed.country_detail.get("anggaran"));
    let normalized_budget = match round_neo(budget_input) {
        Ok(value) => value,
        Err(message) => return json_response(StatusCode::BAD_REQUEST, json!({ "error": message })),
    };
    let mut normalized_detail = parsed.country_detail.clone();
    normalized_detail.insert("anggaran".to_owned(), json!(normalized_budget));
    if let Err(response) = normalize_financial_fields(&mut normalized_detail) {
        return response;
    }
    let country_detail_json = match serde_json::to_string(&Value::Object(normalized_detail)) {
        Ok(json) => json,
        Err(error) => {
            return db_error(
                sqlx::Error::Protocol(error.to_string()),
                "Failed to save game state.",
            );
        }
    };

    if let Some(save_id) = parsed.save_id {
        let numeric_id = match &save_id {
            Value::Number(number) => number.as_i64().filter(|value| *value > 0),
            Value::String(value) => value.parse::<i64>().ok().filter(|value| *value > 0),
            _ => None,
        };
        let uuid = if numeric_id.is_none() {
            save_id.as_str().map(str::to_owned)
        } else {
            None
        };

        // SEC-004: Wajibkan expectedVersion (>= 1) saat menimpa save existing
        let expected_version = match parsed.expected_version {
            Some(v) if v >= 1 => v,
            _ => {
                return json_response(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": "expectedVersion (integer >= 1) wajib disertakan saat memperbarui save." }),
                );
            }
        };
        {
            let current = if let Some(id) = numeric_id {
                sqlx::query("SELECT version, budget FROM game_saves WHERE id = ? AND owner_uid = ?")
                    .bind(id)
                    .bind(&owner)
                    .fetch_optional(&state.db)
                    .await
            } else {
                sqlx::query("SELECT version, budget FROM game_saves WHERE save_uuid = ? AND owner_uid = ?")
                    .bind(uuid.as_deref().unwrap_or_default())
                    .bind(&owner)
                    .fetch_optional(&state.db)
                    .await
            };
            match current {
                Ok(None) => {
                    return json_response(
                        StatusCode::NOT_FOUND,
                        json!({ "error": "Save file not found." }),
                    );
                }
                Ok(Some(row)) => {
                    let prev_budget: f64 = row.try_get("budget").unwrap_or(0.0);
                    let max_delta: f64 = std::env::var("SAVE_ANOMALY_MAX_DELTA")
                        .ok()
                        .and_then(|v| v.parse::<f64>().ok())
                        .unwrap_or(500_000_000.0);
                    let delta = normalized_budget - prev_budget;
                    if delta.is_finite() && delta > max_delta {
                        let _ = sqlx::query(
                            "CREATE TABLE IF NOT EXISTS save_anomalies (
                                id INTEGER PRIMARY KEY AUTOINCREMENT,
                                uid TEXT NOT NULL,
                                save_id TEXT NOT NULL,
                                delta REAL NOT NULL,
                                reason TEXT NOT NULL,
                                created_at TEXT NOT NULL DEFAULT (datetime('now'))
                            )",
                        )
                        .execute(&state.db)
                        .await;
                        let _ = sqlx::query(
                            "INSERT INTO save_anomalies (uid, save_id, delta, reason) VALUES (?, ?, ?, 'EXTREME_BUDGET_DELTA')",
                        )
                        .bind(&owner)
                        .bind(save_id.to_string())
                        .bind(delta)
                        .execute(&state.db)
                        .await;
                    }
                    let current_version: i64 = row
                        .try_get::<Option<i64>, _>("version")
                        .ok()
                        .flatten()
                        .unwrap_or(1);
                    if current_version > expected_version {
                        return json_response(
                            StatusCode::CONFLICT,
                            json!({
                                "error": "Konflik save: Data telah diperbarui di perangkat atau tab lain.",
                                "code": "SAVE_CONFLICT",
                                "currentVersion": current_version
                            }),
                        );
                    }
                }
                Err(error) => return db_error(error, "Failed to save game state."),
            }
        }

        let result = if let Some(id) = numeric_id {
            sqlx::query(
                "UPDATE game_saves SET save_name=?, country_name=?, country_iso=?, game_date=?, capital=?,
                 jumlah_penduduk=?, anggaran=?, ideology=?, religion=?, un_vote=?, country_detail=?, schema_version=?,
                 version=COALESCE(version,1)+1, updated_at=CURRENT_TIMESTAMP, idempotency_key=?
                 WHERE id=? AND owner_uid=? RETURNING id, save_uuid, version",
            )
            .bind(&parsed.save_name).bind(&parsed.country_name).bind(&parsed.country_iso).bind(&parsed.game_date)
            .bind(parsed.capital.as_deref()).bind(parsed.population).bind(normalized_budget).bind(parsed.ideology.as_deref())
            .bind(parsed.religion.as_deref()).bind(parsed.un_vote).bind(&country_detail_json).bind(&parsed.schema_version)
            .bind(parsed.idempotency_key.as_deref()).bind(id).bind(&owner).fetch_optional(&state.db).await
        } else {
            sqlx::query(
                "UPDATE game_saves SET save_name=?, country_name=?, country_iso=?, game_date=?, capital=?,
                 jumlah_penduduk=?, anggaran=?, ideology=?, religion=?, un_vote=?, country_detail=?, schema_version=?,
                 version=COALESCE(version,1)+1, updated_at=CURRENT_TIMESTAMP, idempotency_key=?
                 WHERE save_uuid=? AND owner_uid=? RETURNING id, save_uuid, version",
            )
            .bind(&parsed.save_name).bind(&parsed.country_name).bind(&parsed.country_iso).bind(&parsed.game_date)
            .bind(parsed.capital.as_deref()).bind(parsed.population).bind(normalized_budget).bind(parsed.ideology.as_deref())
            .bind(parsed.religion.as_deref()).bind(parsed.un_vote).bind(&country_detail_json).bind(&parsed.schema_version)
            .bind(parsed.idempotency_key.as_deref()).bind(uuid.as_deref().unwrap_or_default()).bind(&owner)
            .fetch_optional(&state.db).await
        };
        return match result {
            Ok(Some(row)) => success_save_response(&row, "Save file berhasil diperbarui."),
            Ok(None) => json_response(
                StatusCode::NOT_FOUND,
                json!({ "error": "Save file not found." }),
            ),
            Err(error) => db_error(error, "Failed to save game state."),
        };
    }

    let save_uuid = Uuid::new_v4().to_string();
    let result = sqlx::query(
        "INSERT INTO game_saves
         (save_name, country_name, country_iso, game_date, capital, jumlah_penduduk, anggaran, ideology, religion,
          un_vote, country_detail, schema_version, version, updated_at, idempotency_key, owner_uid, save_uuid)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?, ?, ?)
         RETURNING id, save_uuid, version",
    )
    .bind(&parsed.save_name).bind(&parsed.country_name).bind(&parsed.country_iso).bind(&parsed.game_date)
    .bind(parsed.capital.as_deref()).bind(parsed.population).bind(normalized_budget).bind(parsed.ideology.as_deref())
    .bind(parsed.religion.as_deref()).bind(parsed.un_vote).bind(country_detail_json).bind(parsed.schema_version)
    .bind(parsed.idempotency_key.as_deref()).bind(owner).bind(save_uuid)
    .fetch_one(&state.db)
    .await;
    match result {
        Ok(row) => success_save_response(&row, "Game state saved successfully."),
        Err(error) => db_error(error, "Failed to save game state."),
    }
}

pub async fn delete_save(
    State(state): State<AppState>,
    headers: HeaderMap,
    request: axum::extract::Request,
) -> Response {
    let owner = match auth::require_user(&state, &headers).await {
        Ok(owner) => owner,
        Err(response) => return auth_response(response),
    };
    let raw_id = request.uri().query().and_then(|query| {
        url::form_urlencoded::parse(query.as_bytes())
            .find(|(key, value)| key == "id" && !value.trim().is_empty())
            .map(|(_, value)| value.trim().to_owned())
    });
    let Some(raw_id) = raw_id else {
        return json_response(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Invalid save file ID." }),
        );
    };
    if let Err(error) = db::ensure_game_saves_schema(&state.db).await {
        return db_error(error, "Failed to delete save file.");
    }
    let numeric = raw_id.parse::<i64>().ok().filter(|value| *value > 0);
    let result = if let Some(id) = numeric {
        sqlx::query("DELETE FROM game_saves WHERE (id = ? OR save_uuid = ?) AND owner_uid = ?")
            .bind(id)
            .bind(&raw_id)
            .bind(owner)
            .execute(&state.db)
            .await
    } else {
        sqlx::query("DELETE FROM game_saves WHERE save_uuid = ? AND owner_uid = ?")
            .bind(raw_id)
            .bind(owner)
            .execute(&state.db)
            .await
    };
    match result {
        Ok(result) if result.rows_affected() == 0 => json_response(
            StatusCode::NOT_FOUND,
            json!({ "error": "Save file not found." }),
        ),
        Ok(_) => json_response(
            StatusCode::OK,
            json!({ "success": true, "message": "Save file deleted successfully." }),
        ),
        Err(error) => db_error(error, "Failed to delete save file."),
    }
}

fn auth_response(response: Response) -> Response {
    secure_response(response)
}

fn secure_response(mut response: Response) -> Response {
    response.headers_mut().insert(
        "cache-control",
        CACHE_CONTROL.parse().expect("valid cache-control header"),
    );
    response
        .headers_mut()
        .insert("pragma", "no-cache".parse().unwrap());
    response
}

fn success_save_response(row: &sqlx::sqlite::SqliteRow, message: &str) -> Response {
    let id: i64 = row.try_get("id").unwrap_or_default();
    let uuid: Option<String> = row.try_get("save_uuid").ok();
    let version: Option<i64> = row.try_get("version").ok();
    json_response(
        StatusCode::OK,
        json!({
            "success": true,
            "insertId": id,
            "saveUuid": uuid,
            "version": version.unwrap_or(1),
            "message": message,
        }),
    )
}

struct ValidatedPayload {
    save_id: Option<Value>,
    save_name: String,
    country_name: String,
    country_iso: String,
    game_date: String,
    capital: Option<String>,
    population: f64,
    budget: Option<Value>,
    ideology: Option<String>,
    religion: Option<String>,
    un_vote: f64,
    country_detail: Map<String, Value>,
    expected_version: Option<i64>,
    idempotency_key: Option<String>,
    schema_version: String,
}

fn validate_payload(payload: Value) -> Result<ValidatedPayload, String> {
    let object = payload
        .as_object()
        .ok_or_else(|| "Expected object, received other".to_owned())?;
    let allowed = [
        "saveId",
        "saveName",
        "countryName",
        "countryIso",
        "gameDate",
        "capital",
        "jumlahPenduduk",
        "anggaran",
        "ideology",
        "religion",
        "unVote",
        "kepuasan",
        "countryDetail",
        "expectedVersion",
        "idempotencyKey",
        "schemaVersion",
    ];
    if let Some(key) = object.keys().find(|key| !allowed.contains(&key.as_str())) {
        return Err(format!("Unrecognized key(s) in object: '{key}'"));
    }
    let save_id = object
        .get("saveId")
        .filter(|value| !value.is_null())
        .cloned();
    if let Some(value) = &save_id {
        let valid = value.as_i64().map(|number| number > 0).unwrap_or(false)
            || value
                .as_str()
                .map(|text| !text.trim().is_empty())
                .unwrap_or(false);
        if !valid {
            return Err("Invalid saveId".to_owned());
        }
    }
    let save_name = required_string(object, "saveName", 255)?;
    let country_name = required_string(object, "countryName", 255)?;
    let country_iso = required_string(object, "countryIso", 10)?;
    let game_date = required_string(object, "gameDate", 100)?;
    let capital = optional_string(object, "capital", 255)?;
    let ideology = optional_string(object, "ideology", 100)?;
    let religion = optional_string(object, "religion", 100)?;
    let population = numeric_as_f64(object.get("jumlahPenduduk"), 0.0)?;
    let un_vote = numeric_as_f64(object.get("unVote"), 0.0)?;
    let budget = object
        .get("anggaran")
        .filter(|value| !value.is_null())
        .cloned();
    if let Some(value) = &budget {
        validate_numeric(value)?;
    }
    let country_detail = object
        .get("countryDetail")
        .and_then(Value::as_object)
        .cloned()
        .ok_or_else(|| "Invalid input: expected record, received undefined".to_owned())?;
    let expected_version = match object.get("expectedVersion") {
        None | Some(Value::Null) => None,
        Some(Value::Number(number)) if number.is_i64() => Some(number.as_i64().unwrap_or_default()),
        Some(_) => return Err("Invalid expectedVersion".to_owned()),
    };
    let idempotency_key = optional_string(object, "idempotencyKey", 128)?;
    let schema_version = match object.get("schemaVersion") {
        None => "v2".to_owned(),
        Some(Value::String(value)) if value.trim().len() <= 20 => value.trim().to_owned(),
        Some(_) => return Err("Invalid schemaVersion".to_owned()),
    };
    Ok(ValidatedPayload {
        save_id,
        save_name,
        country_name,
        country_iso,
        game_date,
        capital,
        population,
        budget,
        ideology,
        religion,
        un_vote,
        country_detail,
        expected_version,
        idempotency_key,
        schema_version,
    })
}

fn required_string(object: &Map<String, Value>, field: &str, max: usize) -> Result<String, String> {
    let value = object
        .get(field)
        .and_then(Value::as_str)
        .ok_or_else(|| format!("Invalid {field}"))?;
    let value = value.trim();
    if value.is_empty() || value.chars().count() > max {
        return Err(format!("Invalid {field}"));
    }
    Ok(value.to_owned())
}

fn optional_string(
    object: &Map<String, Value>,
    field: &str,
    max: usize,
) -> Result<Option<String>, String> {
    match object.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) => {
            let value = value.trim();
            if value.chars().count() > max {
                Err(format!("Invalid {field}"))
            } else if value.is_empty() {
                Ok(None)
            } else {
                Ok(Some(value.to_owned()))
            }
        }
        Some(_) => Err(format!("Invalid {field}")),
    }
}

fn numeric_as_f64(value: Option<&Value>, fallback: f64) -> Result<f64, String> {
    match value {
        None | Some(Value::Null) => Ok(fallback),
        Some(value) => {
            validate_numeric(value)?;
            match value {
                Value::Number(number) => Ok(number.as_f64().unwrap_or(fallback)),
                Value::String(value) if value.trim().is_empty() => Ok(fallback),
                Value::String(value) => value
                    .parse()
                    .map_err(|_| "Invalid numeric value".to_owned()),
                _ => Ok(fallback),
            }
        }
    }
}

fn validate_numeric(value: &Value) -> Result<(), String> {
    match value {
        Value::Number(number) if number.as_f64().is_some_and(f64::is_finite) => Ok(()),
        Value::String(value)
            if value.trim().is_empty() || value.trim().parse::<f64>().is_ok_and(f64::is_finite) =>
        {
            Ok(())
        }
        _ => Err("Invalid input: expected number or numeric string".to_owned()),
    }
}

fn round_neo(value: Option<&Value>) -> Result<f64, &'static str> {
    let Some(value) = value else { return Ok(0.0) };
    if value.is_null() {
        return Ok(0.0);
    }
    let number = match value {
        Value::Number(number) => number.as_f64(),
        Value::String(text) if !text.trim().is_empty() => text.trim().parse::<f64>().ok(),
        _ => None,
    }
    .filter(|number| number.is_finite())
    .ok_or("Nilai NEO harus berupa angka yang valid.")?;
    Ok((number + 0.5).floor())
}

fn normalize_country_financial_state(detail: Value) -> Result<Value, &'static str> {
    let mut detail = detail;
    let object = detail
        .as_object_mut()
        .ok_or("Data keuangan negara harus berupa objek.")?;
    for key in ["anggaran", "kas_negara", "kas", "totalHutang"] {
        if let Some(value) = object.get(key).cloned() {
            object.insert(key.to_owned(), json!(round_neo(Some(&value))?));
        }
    }
    if let Some(Value::Array(loans)) = object.get_mut("pinjamanList") {
        for loan in loans.iter_mut() {
            if let Some(loan) = loan.as_object_mut() {
                for key in [
                    "amount",
                    "totalRepayment",
                    "paidAmount",
                    "accumulatedPenalty",
                ] {
                    if let Some(value) = loan.get(key).cloned() {
                        loan.insert(key.to_owned(), json!(round_neo(Some(&value))?));
                    }
                }
            }
        }
    }
    Ok(detail)
}

fn normalize_financial_fields(detail: &mut Map<String, Value>) -> Result<(), Response> {
    for key in ["anggaran", "kas_negara", "kas", "totalHutang"] {
        if let Some(value) = detail.get(key).cloned() {
            detail.insert(
                key.to_owned(),
                json!(round_neo(Some(&value)).map_err(|message| {
                    json_response(StatusCode::BAD_REQUEST, json!({ "error": message }))
                })?),
            );
        }
    }
    if let Some(Value::Array(loans)) = detail.get_mut("pinjamanList") {
        for loan in loans.iter_mut() {
            if let Some(loan) = loan.as_object_mut() {
                for key in [
                    "amount",
                    "totalRepayment",
                    "paidAmount",
                    "accumulatedPenalty",
                ] {
                    if let Some(value) = loan.get(key).cloned() {
                        let rounded = round_neo(Some(&value)).map_err(|message| {
                            json_response(StatusCode::BAD_REQUEST, json!({ "error": message }))
                        })?;
                        loan.insert(key.to_owned(), json!(rounded));
                    }
                }
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{normalize_country_financial_state, round_neo};
    use serde_json::json;

    #[test]
    fn neo_rounding_matches_javascript_ties() {
        assert_eq!(round_neo(Some(&json!(1.5))).unwrap(), 2.0);
        assert_eq!(round_neo(Some(&json!(-1.5))).unwrap(), -1.0);
        assert_eq!(round_neo(Some(&json!("2.4"))).unwrap(), 2.0);
    }

    #[test]
    fn save_load_normalizes_all_financial_fields() {
        let value = normalize_country_financial_state(json!({
            "anggaran": 10.6,
            "kas": "7.4",
            "pinjamanList": [{
                "amount": 4.5,
                "paidAmount": 2.1,
                "label": "unchanged"
            }]
        }))
        .unwrap();
        assert_eq!(value["anggaran"].as_f64(), Some(11.0));
        assert_eq!(value["kas"].as_f64(), Some(7.0));
        assert_eq!(value["pinjamanList"][0]["amount"].as_f64(), Some(5.0));
        assert_eq!(value["pinjamanList"][0]["paidAmount"].as_f64(), Some(2.0));
        assert_eq!(value["pinjamanList"][0]["label"], "unchanged");
    }
}
