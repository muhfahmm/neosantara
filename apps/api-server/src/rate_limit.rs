use std::time::{Duration, Instant};

use axum::{
    Json,
    http::{HeaderMap, HeaderName, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
};
use serde_json::json;
use uuid::Uuid;

use crate::AppState;

#[derive(Clone, Copy)]
pub enum Tier {
    Strict,
    Standard,
}

impl Tier {
    fn config(self) -> (usize, Duration, &'static str) {
        match self {
            Tier::Strict => (15, Duration::from_secs(60), "strict"),
            Tier::Standard => (60, Duration::from_secs(60), "standard"),
        }
    }
}

pub async fn check(
    state: &AppState,
    headers: &HeaderMap,
    tier: Tier,
    custom_identifier: Option<&str>,
) -> Option<Response> {
    let (limit, window, tier_name) = tier.config();
    let identifier = custom_identifier
        .map(str::to_owned)
        .unwrap_or_else(|| client_ip(headers));
    let key = format!("{tier_name}:{identifier}");
    let result = if state.upstash_url.is_some() && state.upstash_token.is_some() {
        match upstash_limit(state, &key, limit, window).await {
            Ok(result) => result,
            Err(error) => {
                tracing::warn!(%error, "Upstash rate limit failed; using in-memory limiter");
                memory_limit(state, &key, limit, window).await
            }
        }
    } else {
        memory_limit(state, &key, limit, window).await
    };
    if result.allowed {
        return None;
    }

    let retry_seconds = result.retry_after.max(1);
    let mut response = (
        StatusCode::TOO_MANY_REQUESTS,
        Json(json!({
            "error": "Terlalu banyak permintaan (Rate Limit Exceeded). Harap coba beberapa saat lagi.",
            "retryAfter": retry_seconds
        })),
    )
        .into_response();
    response.headers_mut().insert(
        HeaderName::from_static("retry-after"),
        HeaderValue::from_str(&retry_seconds.to_string())
            .expect("numeric Retry-After value is a valid header"),
    );
    response.headers_mut().insert(
        HeaderName::from_static("cache-control"),
        HeaderValue::from_static("no-store, private"),
    );
    Some(response)
}

pub fn client_ip(headers: &HeaderMap) -> String {
    let trust_proxy = std::env::var("TRUSTED_PROXY")
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    if trust_proxy == "1" || trust_proxy == "true" {
        for name in ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"] {
            if let Some(value) = headers.get(name).and_then(|value| value.to_str().ok()) {
                let first = value.split(',').next().unwrap_or("").trim();
                if !first.is_empty() {
                    return first.to_owned();
                }
            }
        }
    }
    "127.0.0.1".to_owned()
}

struct LimitResult {
    allowed: bool,
    retry_after: u64,
}

async fn memory_limit(state: &AppState, key: &str, limit: usize, window: Duration) -> LimitResult {
    let now = Instant::now();
    let cutoff = now - window;
    let mut buckets = state.memory_rates.lock().await;
    let bucket = buckets.entry(key.to_owned()).or_default();
    while bucket.front().map(|time| *time <= cutoff).unwrap_or(false) {
        bucket.pop_front();
    }
    if bucket.len() >= limit {
        let retry_after = bucket
            .front()
            .map(|first| *first + window)
            .unwrap_or(now + window)
            .saturating_duration_since(now)
            .as_secs()
            .max(1);
        return LimitResult {
            allowed: false,
            retry_after,
        };
    }
    bucket.push_back(now);
    LimitResult {
        allowed: true,
        retry_after: 0,
    }
}

async fn upstash_limit(
    state: &AppState,
    key: &str,
    limit: usize,
    window: Duration,
) -> Result<LimitResult, Box<dyn std::error::Error + Send + Sync>> {
    let url = state.upstash_url.as_deref().ok_or("missing Upstash URL")?;
    let token = state
        .upstash_token
        .as_deref()
        .ok_or("missing Upstash token")?;
    let script = "local now=tonumber(ARGV[1]); local window=tonumber(ARGV[2]); local limit=tonumber(ARGV[3]); redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-window); local count=redis.call('ZCARD',KEYS[1]); if count>=limit then local first=redis.call('ZRANGE',KEYS[1],0,0,'WITHSCORES'); return {0,0,first[2]}; end; redis.call('ZADD',KEYS[1],now,ARGV[4]); redis.call('PEXPIRE',KEYS[1],window); return {1,limit-count-1,now+window};";
    let now_ms = chrono::Utc::now().timestamp_millis();
    let window_ms = window.as_millis() as u64;
    let response = state
        .http
        .post(url)
        .bearer_auth(token)
        .json(&serde_json::json!([
            "EVAL",
            script,
            "1",
            format!("ratelimit:{key}"),
            now_ms.to_string(),
            window_ms.to_string(),
            limit.to_string(),
            Uuid::new_v4().to_string()
        ]))
        .send()
        .await?;
    if !response.status().is_success() {
        return Err(format!("Upstash returned {}", response.status()).into());
    }
    let body: serde_json::Value = response.json().await?;
    let values = body
        .get("result")
        .and_then(serde_json::Value::as_array)
        .ok_or("invalid Upstash rate-limit response")?;
    let allowed = values
        .first()
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(0)
        == 1;
    let reset_ms = values
        .get(2)
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(now_ms + window_ms as i64);
    Ok(LimitResult {
        allowed,
        retry_after: ((reset_ms - now_ms).max(0) as u64).div_ceil(1000),
    })
}
