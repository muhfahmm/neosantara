use std::time::{Duration, Instant};

use axum::{
    Json,
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header};
use serde::{Deserialize, Serialize};

use crate::AppState;

#[derive(Debug, Deserialize)]
struct FirebaseClaims {
    sub: String,
    aud: String,
    iss: String,
    #[serde(default)]
    user_id: Option<String>,
}

#[derive(Serialize)]
struct AuthError<'a> {
    error: &'a str,
}

pub async fn require_user(state: &AppState, headers: &HeaderMap) -> Result<String, Response> {
    let token = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            value.strip_prefix("Bearer ").or_else(|| {
                value
                    .get(..7)
                    .filter(|prefix| prefix.eq_ignore_ascii_case("Bearer "))
                    .and_then(|_| value.get(7..))
            })
        })
        .map(str::trim)
        .filter(|token| !token.is_empty())
        .ok_or_else(|| {
            auth_error(
                StatusCode::UNAUTHORIZED,
                "Google login is required to access game saves.",
            )
        })?;

    if state.firebase_project_id.is_empty() {
        tracing::error!("Firebase project ID is not configured");
        return Err(auth_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Firebase authentication is not configured.",
        ));
    }

    let header = decode_header(token).map_err(|_| {
        auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase login token is malformed.",
        )
    })?;
    if header.alg != Algorithm::RS256 {
        return Err(auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase token uses an unsupported signature algorithm.",
        ));
    }
    let kid = header.kid.ok_or_else(|| {
        auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase token missing key identifier (kid).",
        )
    })?;
    let pem = get_cert(state, &kid).await?;
    let key = DecodingKey::from_rsa_pem(pem.as_bytes()).map_err(|error| {
        tracing::error!(%error, "Could not parse Firebase signing certificate");
        auth_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Firebase authentication certificates are unavailable.",
        )
    })?;

    let issuer = format!(
        "https://securetoken.google.com/{}",
        state.firebase_project_id
    );
    let mut validation = Validation::new(Algorithm::RS256);
    validation.set_audience(&[state.firebase_project_id.as_str()]);
    validation.set_issuer(&[issuer.as_str()]);
    validation.set_required_spec_claims(&["exp", "aud", "iss", "sub"]);
    validation.validate_exp = true;
    validation.leeway = 0;

    let claims = decode::<FirebaseClaims>(token, &key, &validation)
        .map_err(|_| {
            auth_error(
                StatusCode::UNAUTHORIZED,
                "Firebase login token is invalid or expired.",
            )
        })?
        .claims;
    if claims.aud != state.firebase_project_id || claims.iss != issuer {
        return Err(auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase login token is invalid or expired.",
        ));
    }
    let uid = if claims.sub.trim().is_empty() {
        claims.user_id.unwrap_or_default()
    } else {
        claims.sub
    };
    if uid.trim().is_empty() {
        return Err(auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase token missing user ID (sub).",
        ));
    }
    Ok(uid)
}

async fn get_cert(state: &AppState, kid: &str) -> Result<String, Response> {
    {
        let cached = state.firebase_certs.lock().await;
        if let Some((certs, _)) = cached
            .as_ref()
            .filter(|(_, expires_at)| *expires_at > Instant::now())
        {
            return certs.get(kid).cloned().ok_or_else(|| {
                auth_error(
                    StatusCode::UNAUTHORIZED,
                    "Firebase token signed with unknown certificate.",
                )
            });
        }
    }

    let url =
        "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
    let response = state.http.get(url).send().await.map_err(|error| {
        tracing::error!(%error, "Failed to fetch Firebase public certificates");
        auth_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Firebase authentication certificates are temporarily unavailable.",
        )
    })?;
    if !response.status().is_success() {
        tracing::error!(status = %response.status(), "Failed to fetch Firebase public certificates");
        return Err(auth_error(
            StatusCode::SERVICE_UNAVAILABLE,
            "Firebase authentication certificates are temporarily unavailable.",
        ));
    }
    let max_age = response
        .headers()
        .get(header::CACHE_CONTROL)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            value.split(',').find_map(|directive| {
                directive
                    .trim()
                    .strip_prefix("max-age=")
                    .and_then(|seconds| seconds.parse::<u64>().ok())
            })
        })
        .unwrap_or(3600)
        .max(60);
    let certs = response
        .json::<std::collections::HashMap<String, String>>()
        .await
        .map_err(|error| {
            tracing::error!(%error, "Invalid Firebase public certificate response");
            auth_error(
                StatusCode::SERVICE_UNAVAILABLE,
                "Firebase authentication certificates are temporarily unavailable.",
            )
        })?;
    let cert = certs.get(kid).cloned().ok_or_else(|| {
        auth_error(
            StatusCode::UNAUTHORIZED,
            "Firebase token signed with unknown certificate.",
        )
    })?;
    *state.firebase_certs.lock().await =
        Some((certs, Instant::now() + Duration::from_secs(max_age)));
    Ok(cert)
}

pub fn auth_error(status: StatusCode, message: &'static str) -> Response {
    (status, Json(AuthError { error: message })).into_response()
}
