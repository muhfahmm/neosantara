use std::time::{Duration, Instant};

use axum::{
    body::Body,
    http::{HeaderMap, HeaderValue, StatusCode, header},
    response::Response,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::AppState;

pub async fn get(state: &AppState, key: &str, _ttl: Duration) -> Option<(Value, String)> {
    let mut cache = state.response_cache.lock().await;
    let entry = cache.get(key)?;
    if entry.expires_at <= Instant::now() {
        cache.remove(key);
        return None;
    }
    let entry = entry.clone();
    Some((entry.value, entry.etag))
}

pub async fn set(state: &AppState, key: &str, value: Value, ttl: Duration) -> String {
    let bytes = serde_json::to_vec(&value).expect("JSON values serialize");
    let digest = Sha256::digest(&bytes);
    let etag = format!(
        "W/\"{}-{}\"",
        URL_SAFE_NO_PAD.encode(&digest[..12]),
        bytes.len()
    );
    state.response_cache.lock().await.insert(
        key.to_owned(),
        crate::state::CachedValue {
            value,
            etag: etag.clone(),
            expires_at: Instant::now() + ttl,
        },
    );
    etag
}

pub fn response(
    value: &Value,
    etag: &str,
    request_headers: &HeaderMap,
    cache_control: &'static str,
) -> Response {
    let matches = request_headers
        .get(header::IF_NONE_MATCH)
        .and_then(|value| value.to_str().ok())
        .map(|value| value == etag || value.contains(etag))
        .unwrap_or(false);

    let mut builder = Response::builder()
        .header(header::ETAG, etag)
        .header(header::CACHE_CONTROL, cache_control);
    if matches {
        return builder
            .status(StatusCode::NOT_MODIFIED)
            .body(Body::empty())
            .expect("valid cached response");
    }

    builder = builder
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::VARY, "Accept-Encoding, Origin");
    if let Ok(expose) = HeaderValue::from_str("ETag") {
        builder = builder.header("Access-Control-Expose-Headers", expose);
    }
    builder
        .body(Body::from(
            serde_json::to_vec(value).expect("JSON values serialize"),
        ))
        .expect("valid cached response")
}
