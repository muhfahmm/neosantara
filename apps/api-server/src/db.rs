use serde_json::{Map, Number, Value};
use sqlx::{Column, Row, SqlitePool, TypeInfo, sqlite::SqliteRow};

pub async fn ensure_game_saves_schema(db: &SqlitePool) -> Result<(), sqlx::Error> {
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS game_saves (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            save_name TEXT NOT NULL,
            country_name TEXT NOT NULL,
            country_iso TEXT NOT NULL,
            game_date TEXT NOT NULL,
            capital TEXT,
            jumlah_penduduk INTEGER DEFAULT 0,
            anggaran REAL DEFAULT 0,
            ideology TEXT,
            religion TEXT,
            un_vote INTEGER DEFAULT 0,
            country_detail TEXT,
            owner_uid TEXT,
            save_uuid TEXT,
            schema_version TEXT DEFAULT 'v2',
            version INTEGER DEFAULT 1,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now')),
            idempotency_key TEXT
        )",
    )
    .execute(db)
    .await?;

    for statement in [
        "DROP INDEX IF EXISTS idx_game_saves_owner_id",
        "DROP INDEX IF EXISTS idx_game_saves_owner_uuid",
        "DROP INDEX IF EXISTS idx_game_saves_owner_updated",
        "CREATE INDEX IF NOT EXISTS game_saves_owner_uid_id_idx ON game_saves (owner_uid, id)",
        "CREATE INDEX IF NOT EXISTS game_saves_owner_uid_updated_idx ON game_saves (owner_uid, updated_at DESC, id DESC)",
        "CREATE INDEX IF NOT EXISTS game_saves_owner_uuid_idx ON game_saves (owner_uid, save_uuid)",
        "CREATE INDEX IF NOT EXISTS game_saves_owner_idempotency_idx ON game_saves (owner_uid, idempotency_key)",
    ] {
        sqlx::query(statement).execute(db).await?;
    }
    Ok(())
}

pub async fn query_rows(db: &SqlitePool, sql: &str) -> Result<Vec<Value>, sqlx::Error> {
    let rows = sqlx::query(sql).fetch_all(db).await?;
    Ok(rows.iter().map(row_to_json).collect())
}

pub fn row_to_json(row: &SqliteRow) -> Value {
    let mut object = Map::new();
    for (index, column) in row.columns().iter().enumerate() {
        let key = column.name().to_owned();
        let value = match column.type_info().name().to_ascii_uppercase().as_str() {
            "BOOLEAN" | "BOOL" => row
                .try_get::<Option<bool>, _>(index)
                .ok()
                .flatten()
                .map(Value::Bool)
                .or_else(|| {
                    row.try_get::<Option<i64>, _>(index)
                        .ok()
                        .flatten()
                        .map(|n| Value::Bool(n != 0))
                })
                .unwrap_or(Value::Null),
            "INTEGER" | "INT" | "BIGINT" | "SMALLINT" | "TINYINT" => row
                .try_get::<Option<i64>, _>(index)
                .ok()
                .flatten()
                .map(Value::from)
                .unwrap_or(Value::Null),
            "REAL" | "FLOAT" | "DOUBLE" | "NUMERIC" => row
                .try_get::<Option<f64>, _>(index)
                .ok()
                .flatten()
                .and_then(Number::from_f64)
                .map(Value::Number)
                .unwrap_or(Value::Null),
            "BLOB" => row
                .try_get::<Option<Vec<u8>>, _>(index)
                .ok()
                .flatten()
                .map(|bytes| Value::Array(bytes.into_iter().map(Value::from).collect()))
                .unwrap_or(Value::Null),
            _ => row
                .try_get::<Option<String>, _>(index)
                .ok()
                .flatten()
                .map(Value::String)
                .or_else(|| {
                    row.try_get::<Option<i64>, _>(index)
                        .ok()
                        .flatten()
                        .map(Value::from)
                })
                .or_else(|| {
                    row.try_get::<Option<f64>, _>(index)
                        .ok()
                        .flatten()
                        .and_then(Number::from_f64)
                        .map(Value::Number)
                })
                .or_else(|| {
                    row.try_get::<Option<bool>, _>(index)
                        .ok()
                        .flatten()
                        .map(Value::Bool)
                })
                .unwrap_or(Value::Null),
        };
        object.insert(key, value);
    }
    Value::Object(object)
}

pub fn value_to_f64(value: Option<&Value>) -> Option<f64> {
    match value {
        Some(Value::Number(number)) => number.as_f64(),
        Some(Value::String(value)) => value.trim().parse::<f64>().ok(),
        Some(Value::Bool(value)) => Some(u8::from(*value) as f64),
        _ => None,
    }
}
