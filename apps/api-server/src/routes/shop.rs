use std::collections::HashMap;
use std::env;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

const MIDTRANS_STATUS_COOLDOWN_SECS: u64 = 3;
static STATUS_SYNC_COOLDOWN: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();

fn can_sync_midtrans_status(order_id: &str) -> bool {
    let map = STATUS_SYNC_COOLDOWN.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(mut guard) = map.lock() {
        let now = Instant::now();
        if let Some(last) = guard.get(order_id) {
            if now.duration_since(*last).as_secs() < MIDTRANS_STATUS_COOLDOWN_SECS {
                return false;
            }
        }
        guard.insert(order_id.to_owned(), now);
        return true;
    }
    true
}

use axum::{
    Json,
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use base64::{Engine as _, engine::general_purpose::STANDARD as BASE64};
use chrono::{Datelike, Duration as ChronoDuration, Utc};
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha512};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::{
    AppState, auth,
    rate_limit::{self, Tier},
};

struct ShopPackage {
    package_id: &'static str,
    item_type: &'static str,
    name: &'static str,
    amount: i64,
    bonus: i64,
    idr_price: i64,
}

const SHOP_CATALOG: &[ShopPackage] = &[
    ShopPackage { package_id: "coin_pkg_1", item_type: "neo", name: "Paket NEO Pemula", amount: 50_000, bonus: 0, idr_price: 15_000 },
    ShopPackage { package_id: "coin_pkg_2", item_type: "neo", name: "Paket NEO Standar", amount: 150_000, bonus: 15_000, idr_price: 39_000 },
    ShopPackage { package_id: "coin_pkg_3", item_type: "neo", name: "Paket NEO Populer", amount: 400_000, bonus: 60_000, idr_price: 89_000 },
    ShopPackage { package_id: "coin_pkg_4", item_type: "neo", name: "Paket NEO Besar", amount: 1_000_000, bonus: 200_000, idr_price: 199_000 },
    ShopPackage { package_id: "coin_pkg_5", item_type: "neo", name: "Paket NEO Sultan", amount: 2_500_000, bonus: 625_000, idr_price: 399_000 },
    ShopPackage { package_id: "coin_pkg_6", item_type: "neo", name: "Paket NEO Nasional", amount: 7_000_000, bonus: 2_450_000, idr_price: 899_000 },
    ShopPackage { package_id: "gem_pkg_1", item_type: "gems", name: "Paket Gems Pemula", amount: 100, bonus: 0, idr_price: 15_000 },
    ShopPackage { package_id: "gem_pkg_2", item_type: "gems", name: "Paket Gems Standar", amount: 300, bonus: 30, idr_price: 45_000 },
    ShopPackage { package_id: "gem_pkg_3", item_type: "gems", name: "Paket Gems Populer", amount: 750, bonus: 150, idr_price: 99_000 },
    ShopPackage { package_id: "gem_pkg_4", item_type: "gems", name: "Paket Gems Besar", amount: 1_800, bonus: 450, idr_price: 219_000 },
    ShopPackage { package_id: "gem_pkg_5", item_type: "gems", name: "Paket Gems Sultan", amount: 4_000, bonus: 1_200, idr_price: 449_000 },
    ShopPackage { package_id: "gem_pkg_6", item_type: "gems", name: "Paket Gems Nasional", amount: 10_000, bonus: 4_000, idr_price: 999_000 },
    ShopPackage { package_id: "premium_un_permanent_seat", item_type: "premium", name: "Duduki Dewan Keamanan Tetap PBB", amount: 1, bonus: 0, idr_price: 149_000 },
    ShopPackage { package_id: "premium_un_vote_boost_50", item_type: "premium", name: "+50% Tambahan Suara di PBB", amount: 1, bonus: 0, idr_price: 99_000 },
    ShopPackage { package_id: "premium_disable_event_disaster", item_type: "premium", name: "Hapus Event Bencana Alam", amount: 1, bonus: 0, idr_price: 59_000 },
    ShopPackage { package_id: "premium_disable_event_pandemic", item_type: "premium", name: "Hapus Event Pandemi & Epidemi", amount: 1, bonus: 0, idr_price: 79_000 },
    ShopPackage { package_id: "premium_disable_event_rebellion", item_type: "premium", name: "Hapus Event Pemberontakan", amount: 1, bonus: 0, idr_price: 69_000 },
    ShopPackage { package_id: "premium_unlock_speed_3x", item_type: "premium", name: "Buka Tombol Kecepatan 3x", amount: 1, bonus: 0, idr_price: 39_000 },
    ShopPackage { package_id: "premium_fast_construction_50", item_type: "premium", name: "Percepatan Pembangunan (Bangunan, Produksi & Militer)", amount: 1, bonus: 0, idr_price: 89_000 },
    ShopPackage { package_id: "offer_gem_10k", item_type: "gems", name: "Penawaran Spesial 10.000 Gems", amount: 10_000, bonus: 0, idr_price: 599_000 },
    ShopPackage { package_id: "offer_gem_15k", item_type: "gems", name: "Penawaran Spesial 15.000 Gems", amount: 15_000, bonus: 0, idr_price: 849_000 },
    ShopPackage { package_id: "offer_gem_20k", item_type: "gems", name: "Penawaran Spesial 20.000 Gems", amount: 20_000, bonus: 0, idr_price: 1_099_000 },
    ShopPackage { package_id: "offer_neo_50m", item_type: "neo", name: "Penawaran Spesial 50 Juta NEO", amount: 50_000_000, bonus: 0, idr_price: 1_499_000 },
    ShopPackage { package_id: "offer_neo_75m", item_type: "neo", name: "Penawaran Spesial 75 Juta NEO", amount: 75_000_000, bonus: 0, idr_price: 1_999_000 },
    ShopPackage { package_id: "offer_neo_100m", item_type: "neo", name: "Penawaran Spesial 100 Juta NEO", amount: 100_000_000, bonus: 0, idr_price: 2_499_000 },
    ShopPackage { package_id: "discount_neo_starter", item_type: "neo", name: "Flash Sale 250.000 NEO", amount: 250_000, bonus: 0, idr_price: 35_000 },
    ShopPackage { package_id: "discount_neo_mega", item_type: "neo", name: "Flash Sale 1.500.000 NEO", amount: 1_500_000, bonus: 0, idr_price: 149_000 },
    ShopPackage { package_id: "discount_gem_starter", item_type: "gems", name: "Flash Sale 500 Gems", amount: 500, bonus: 0, idr_price: 39_000 },
    ShopPackage { package_id: "discount_gem_mega", item_type: "gems", name: "Flash Sale 3.000 Gems", amount: 3_000, bonus: 0, idr_price: 199_000 },
];

fn find_package(package_id: &str) -> Option<&'static ShopPackage> {
    SHOP_CATALOG.iter().find(|p| p.package_id == package_id.trim())
}

fn get_wib_promo_discount_percent() -> i64 {
    let wib_now = Utc::now() + ChronoDuration::hours(7);
    let day = wib_now.day();
    let month = wib_now.month();
    if day == month {
        if month == 11 || month == 12 {
            30
        } else {
            20
        }
    } else if (25..=28).contains(&day) {
        10
    } else {
        0
    }
}

fn effective_idr_price(pkg: &ShopPackage) -> i64 {
    if pkg.item_type != "neo" && pkg.item_type != "gems" {
        return pkg.idr_price;
    }
    let discount = get_wib_promo_discount_percent();
    if discount <= 0 {
        return pkg.idr_price;
    }
    let raw = (pkg.idr_price as f64) * ((100 - discount) as f64) / 100.0;
    let rounded = ((raw / 1000.0).round() as i64) * 1000;
    rounded.max(1_000)
}

fn no_store_json(status: StatusCode, value: Value) -> Response {
    (
        status,
        [(axum::http::header::CACHE_CONTROL, "no-store")],
        Json(value),
    )
        .into_response()
}

fn midtrans_config() -> Result<(String, String), String> {
    let server_key = env::var("MIDTRANS_SERVER_KEY").unwrap_or_default().trim().to_owned();
    if server_key.is_empty() {
        return Err("MIDTRANS_SERVER_KEY belum dikonfigurasi di server.".to_owned());
    }
    let is_prod = env::var("MIDTRANS_IS_PRODUCTION")
        .unwrap_or_else(|_| "false".to_owned())
        .trim()
        .eq_ignore_ascii_case("true");
    if is_prod && server_key.starts_with("SB-") {
        return Err("Konfigurasi tidak valid: MIDTRANS_IS_PRODUCTION=true tidak boleh memakai key Sandbox (SB-).".to_owned());
    }
    if !is_prod && server_key.starts_with("Mid-server-") {
        return Err("Konfigurasi tidak valid: MIDTRANS_IS_PRODUCTION=false tidak boleh memakai key Live.".to_owned());
    }
    let default_base = if is_prod {
        "https://api.midtrans.com"
    } else {
        "https://api.sandbox.midtrans.com"
    };
    let api_base = env::var("MIDTRANS_API_BASE")
        .ok()
        .map(|s| s.trim().trim_end_matches('/').to_owned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| default_base.to_owned());
    if is_prod {
        if api_base != "https://api.midtrans.com" {
            return Err("MIDTRANS_API_BASE di produksi wajib https://api.midtrans.com.".to_owned());
        }
    } else {
        let allowed = api_base == "https://api.sandbox.midtrans.com"
            || api_base == "https://api.midtrans.com"
            || api_base.starts_with("http://127.0.0.1:")
            || api_base.starts_with("http://localhost:");
        if !allowed {
            return Err("MIDTRANS_API_BASE hanya mengizinkan host resmi Midtrans.".to_owned());
        }
    }
    Ok((server_key, api_base))
}

fn normalize_midtrans_expiry_utc(raw: Option<&str>, fallback_iso: &str) -> String {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return fallback_iso.to_owned();
    };
    // Format Midtrans: "YYYY-MM-DD HH:mm:ss" (WIB +07:00)
    if let Ok(naive) = chrono::NaiveDateTime::parse_from_str(trimmed, "%Y-%m-%d %H:%M:%S") {
        let utc_dt = naive - ChronoDuration::hours(7);
        return chrono::DateTime::<Utc>::from_naive_utc_and_offset(utc_dt, Utc).to_rfc3339();
    }
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(trimmed) {
        return dt.with_timezone(&Utc).to_rfc3339();
    }
    fallback_iso.to_owned()
}

fn basic_auth(server_key: &str) -> String {
    format!("Basic {}", BASE64.encode(format!("{server_key}:")))
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn verify_signature(order_id: &str, status_code: &str, gross_amount: &str, sig: &str, server_key: &str) -> bool {
    if order_id.is_empty() || status_code.is_empty() || gross_amount.is_empty() || sig.is_empty() {
        return false;
    }
    let mut hasher = Sha512::new();
    hasher.update(format!("{order_id}{status_code}{gross_amount}{server_key}").as_bytes());
    let digest = hasher.finalize();
    let expected: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    constant_time_eq(expected.as_bytes(), sig.trim().to_ascii_lowercase().as_bytes())
}

fn gross_matches(expected: i64, raw: Option<&Value>) -> bool {
    match raw {
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty() {
                return false;
            }
            let mut parts = t.split('.');
            let int_part = parts.next().unwrap_or("");
            let frac_part = parts.next();
            if parts.next().is_some()
                || int_part.is_empty()
                || !int_part.bytes().all(|b| b.is_ascii_digit())
            {
                return false;
            }
            if let Some(frac) = frac_part {
                if frac.is_empty() || frac.len() > 2 || !frac.bytes().all(|b| b.is_ascii_digit()) {
                    return false;
                }
            }
            t.parse::<f64>()
                .ok()
                .map(|v| (v - expected as f64).abs() < 0.001)
                .unwrap_or(false)
        }
        Some(Value::Number(n)) => n
            .as_f64()
            .map(|v| (v - expected as f64).abs() < 0.001)
            .unwrap_or(false),
        _ => false,
    }
}

pub async fn ensure_shop_schema(db: &SqlitePool) -> Result<(), sqlx::Error> {
    for stmt in [
        "CREATE TABLE IF NOT EXISTS wallets (
            uid TEXT PRIMARY KEY,
            neo INTEGER NOT NULL DEFAULT 0,
            gems INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        "CREATE TABLE IF NOT EXISTS orders (
            order_id TEXT PRIMARY KEY,
            uid TEXT NOT NULL,
            package_id TEXT NOT NULL,
            item_type TEXT NOT NULL,
            amount INTEGER NOT NULL,
            bonus INTEGER NOT NULL DEFAULT 0,
            gross_amount INTEGER NOT NULL,
            payment_type TEXT NOT NULL,
            bank TEXT,
            status TEXT NOT NULL DEFAULT 'pending',
            credited INTEGER NOT NULL DEFAULT 0,
            payment_payload TEXT,
            expires_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        "CREATE INDEX IF NOT EXISTS idx_orders_uid_status ON orders (uid, status)",
        "CREATE INDEX IF NOT EXISTS idx_orders_uid_created ON orders (uid, created_at DESC)",
        "CREATE TABLE IF NOT EXISTS wallet_ledger (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uid TEXT NOT NULL,
            order_id TEXT NOT NULL UNIQUE,
            item_type TEXT NOT NULL,
            delta INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        "CREATE INDEX IF NOT EXISTS idx_wallet_ledger_uid ON wallet_ledger (uid, created_at DESC)",
        "CREATE TABLE IF NOT EXISTS user_entitlements (
            uid TEXT NOT NULL,
            item_id TEXT NOT NULL,
            order_id TEXT NOT NULL UNIQUE,
            status TEXT NOT NULL DEFAULT 'active',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            revoked_at TEXT,
            PRIMARY KEY (uid, item_id)
        )",
        "CREATE TABLE IF NOT EXISTS payment_audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor TEXT NOT NULL,
            action TEXT NOT NULL,
            order_id TEXT,
            uid TEXT,
            detail TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )",
        "CREATE TABLE IF NOT EXISTS pending_neo_credits (
            claim_id TEXT PRIMARY KEY,
            uid TEXT NOT NULL,
            save_id TEXT,
            amount INTEGER NOT NULL CHECK (amount > 0),
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            applied_at TEXT
        )",
    ] {
        sqlx::query(stmt).execute(db).await?;
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CheckoutBody {
    package_id: String,
    payment_type: String,
    bank: Option<String>,
}

pub async fn checkout(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<CheckoutBody>,
) -> Response {
    let uid = match auth::require_user(&state, &headers).await {
        Ok(uid) => uid,
        Err(resp) => return resp,
    };

    let rl_key = format!("shop-checkout:{uid}");
    if let Some(resp) = rate_limit::check(&state, &headers, Tier::Strict, Some(&rl_key)).await {
        return resp;
    }

    if let Err(error) = ensure_shop_schema(&state.db).await {
        tracing::error!(%error, "Failed to ensure shop schema");
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Database shop tidak siap." }));
    }

    let payment_type = body.payment_type.trim();
    if !matches!(payment_type, "qris" | "gopay" | "shopeepay" | "bank_transfer") {
        return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Metode pembayaran tidak didukung." }));
    }
    let bank = body.bank.as_deref().map(str::trim).filter(|s| !s.is_empty());
    if payment_type == "bank_transfer" {
        if !matches!(bank, Some("bca" | "bni" | "bri" | "permata" | "cimb")) {
            return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Bank tujuan wajib dipilih." }));
        }
    }

    let Some(pkg) = find_package(&body.package_id) else {
        return no_store_json(StatusCode::NOT_FOUND, json!({ "error": "Paket top up tidak ditemukan atau tidak aktif." }));
    };
    if pkg.item_type == "premium" {
        if let Some(item_id) = pkg.package_id.strip_prefix("premium_") {
            let owned: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM user_entitlements WHERE uid = ? AND item_id = ? AND status = 'active'",
            )
            .bind(&uid)
            .bind(item_id)
            .fetch_one(&state.db)
            .await
            .unwrap_or(0);
            if owned > 0 {
                return no_store_json(StatusCode::CONFLICT, json!({ "error": "Item premium ini sudah dimiliki akun Anda." }));
            }
        }
    }
    let effective_price = effective_idr_price(pkg);

    let now_iso = Utc::now().to_rfc3339();
    let short_uid: String = uid.chars().filter(|c| c.is_ascii_alphanumeric()).take(6).collect();
    let short_uid = if short_uid.is_empty() { "USR".to_owned() } else { short_uid.to_ascii_uppercase() };
    let rand_hex: String = Uuid::new_v4().simple().to_string().chars().take(6).collect();
    let order_id = format!("NEO-{short_uid}-{}-{}", Utc::now().timestamp_millis(), rand_hex.to_ascii_uppercase());
    let expires_at = (Utc::now() + ChronoDuration::minutes(30)).to_rfc3339();

    let (server_key, api_base) = match midtrans_config() {
        Ok(cfg) => cfg,
        Err(msg) => return no_store_json(StatusCode::SERVICE_UNAVAILABLE, json!({ "error": msg })),
    };

    // SEC-006: Cek kuota pending order + INSERT order secara atomik dalam BEGIN IMMEDIATE
    let Ok(mut quota_tx) = state.db.begin_with("BEGIN IMMEDIATE").await else {
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memulai transaksi checkout." }));
    };
    let _ = sqlx::query(
        "UPDATE orders SET status = 'expire', updated_at = ? WHERE uid = ? AND status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?",
    )
    .bind(&now_iso)
    .bind(&uid)
    .bind(&now_iso)
    .execute(&mut *quota_tx)
    .await;

    let pending_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM orders WHERE uid = ? AND status = 'pending'")
        .bind(&uid)
        .fetch_one(&mut *quota_tx)
        .await
        .unwrap_or(0);
    if pending_count >= 3 {
        let _ = quota_tx.commit().await;
        return no_store_json(
            StatusCode::TOO_MANY_REQUESTS,
            json!({ "error": "Maksimal 3 transaksi menunggu pembayaran secara bersamaan." }),
        );
    }

    if let Err(error) = sqlx::query(
        "INSERT INTO orders (order_id, uid, package_id, item_type, amount, bonus, gross_amount, payment_type, bank, status, credited, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)",
    )
    .bind(&order_id)
    .bind(&uid)
    .bind(pkg.package_id)
    .bind(pkg.item_type)
    .bind(pkg.amount)
    .bind(pkg.bonus)
    .bind(effective_price)
    .bind(payment_type)
    .bind(bank)
    .bind(&expires_at)
    .bind(&now_iso)
    .bind(&now_iso)
    .execute(&mut *quota_tx)
    .await
    {
        let _ = quota_tx.rollback().await;
        tracing::error!(%error, "Failed to insert pending order");
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal membuat pesanan." }));
    }
    if quota_tx.commit().await.is_err() {
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal menyimpan pesanan." }));
    }

    let mt_payment_type = if payment_type == "bank_transfer" && bank == Some("permata") {
        "permata"
    } else {
        payment_type
    };
    let mut charge_body = json!({
        "payment_type": mt_payment_type,
        "transaction_details": { "order_id": order_id, "gross_amount": effective_price },
        "item_details": [{ "id": pkg.package_id, "price": effective_price, "quantity": 1, "name": pkg.name }],
        "customer_details": { "first_name": format!("Pemain {short_uid}"), "email": format!("{short_uid}@neosantara.local") },
        "custom_expiry": { "expiry_duration": 30, "unit": "minute" }
    });
    if let Some(obj) = charge_body.as_object_mut() {
        if payment_type == "bank_transfer" && bank != Some("permata") {
            obj.insert("bank_transfer".to_owned(), json!({ "bank": bank }));
        } else if payment_type == "qris" {
            obj.insert("qris".to_owned(), json!({ "acquirer": "gopay" }));
        } else if payment_type == "gopay" {
            obj.insert("gopay".to_owned(), json!({ "enable_callback": false }));
        } else if payment_type == "shopeepay" {
            let is_prod = env::var("MIDTRANS_IS_PRODUCTION")
                .unwrap_or_else(|_| "false".to_owned())
                .trim()
                .eq_ignore_ascii_case("true");
            let env_cb = env::var("MIDTRANS_CALLBACK_URL")
                .ok()
                .map(|s| s.trim().to_owned())
                .filter(|s| !s.is_empty());
            let callback_url = if is_prod {
                match env_cb {
                    Some(url) if url.starts_with("https://") && !url.contains("sandbox.midtrans.com") && !url.contains("ngrok") => url,
                    _ => return no_store_json(StatusCode::SERVICE_UNAVAILABLE, json!({ "error": "MIDTRANS_CALLBACK_URL HTTPS produksi wajib dikonfigurasi." })),
                }
            } else {
                env_cb.unwrap_or_else(|| "https://simulator.sandbox.midtrans.com".to_owned())
            };
            obj.insert("shopeepay".to_owned(), json!({ "callback_url": callback_url }));
        }
    }

    let charge_resp = state
        .http
        .post(format!("{api_base}/v2/charge"))
        .header("Accept", "application/json")
        .header("Authorization", basic_auth(&server_key))
        .json(&charge_body)
        .send()
        .await;

    let raw: Value = match charge_resp {
        Ok(resp) if resp.status().is_success() => resp.json().await.unwrap_or_else(|_| json!({})),
        Ok(resp) => {
            let err_json: Value = resp.json().await.unwrap_or_else(|_| json!({}));
            let _ = sqlx::query("UPDATE orders SET status = 'charge_failed', updated_at = ? WHERE order_id = ?")
                .bind(Utc::now().to_rfc3339())
                .bind(&order_id)
                .execute(&state.db)
                .await;
            let msg = err_json.get("status_message").and_then(Value::as_str).unwrap_or("Gagal membuat transaksi Midtrans.");
            return no_store_json(StatusCode::BAD_GATEWAY, json!({ "error": msg }));
        }
        Err(_) => {
            let _ = sqlx::query("UPDATE orders SET status = 'charge_failed', updated_at = ? WHERE order_id = ?")
                .bind(Utc::now().to_rfc3339())
                .bind(&order_id)
                .execute(&state.db)
                .await;
            return no_store_json(StatusCode::BAD_GATEWAY, json!({ "error": "Tidak dapat menghubungi Midtrans." }));
        }
    };

    let actions = raw.get("actions").and_then(Value::as_array);
    let qr_image_url = actions
        .and_then(|arr| arr.iter().find(|a| matches!(a.get("name").and_then(Value::as_str), Some("generate-qr-code" | "generate-qr-code-v2"))))
        .and_then(|a| a.get("url"))
        .and_then(Value::as_str);
    let deeplink_url = actions
        .and_then(|arr| arr.iter().find(|a| a.get("name").and_then(Value::as_str) == Some("deeplink-redirect")))
        .and_then(|a| a.get("url"))
        .and_then(Value::as_str);
    let first_va = raw.get("va_numbers").and_then(Value::as_array).and_then(|a| a.first());
    let va_number = raw
        .get("permata_va_number")
        .and_then(Value::as_str)
        .or_else(|| first_va.and_then(|v| v.get("va_number")).and_then(Value::as_str));
    let va_bank = if raw.get("permata_va_number").is_some() {
        Some("permata")
    } else {
        first_va.and_then(|v| v.get("bank")).and_then(Value::as_str).or(bank)
    };
    let expiry_time = normalize_midtrans_expiry_utc(raw.get("expiry_time").and_then(Value::as_str), &expires_at);

    let client_payload = json!({
        "paymentType": payment_type,
        "bank": bank,
        "qrString": raw.get("qr_string").and_then(Value::as_str),
        "qrImageUrl": qr_image_url,
        "vaNumber": va_number,
        "vaBank": va_bank,
        "deeplinkUrl": deeplink_url,
        "expiryTime": expiry_time
    });

    let _ = sqlx::query("UPDATE orders SET payment_payload = ?, expires_at = ?, updated_at = ? WHERE order_id = ?")
        .bind(client_payload.to_string())
        .bind(&expiry_time)
        .bind(Utc::now().to_rfc3339())
        .bind(&order_id)
        .execute(&state.db)
        .await;

    no_store_json(
        StatusCode::CREATED,
        json!({
            "orderId": order_id,
            "packageId": pkg.package_id,
            "itemType": pkg.item_type,
            "amount": pkg.amount,
            "bonus": pkg.bonus,
            "grossAmount": effective_price,
            "status": "pending",
            "expiresAt": expiry_time,
            "payment": client_payload
        }),
    )
}

pub async fn midtrans_notification(State(state): State<AppState>, body: Bytes) -> Response {
    let payload: Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(_) => return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Payload tidak valid." })),
    };

    let order_id = payload.get("order_id").and_then(Value::as_str).unwrap_or("").trim();
    let status_code = payload.get("status_code").and_then(Value::as_str).unwrap_or("").trim();
    let gross_amount = payload.get("gross_amount").and_then(Value::as_str).unwrap_or("").trim();
    let sig = payload.get("signature_key").and_then(Value::as_str).unwrap_or("").trim();

    let (server_key, api_base) = match midtrans_config() {
        Ok(cfg) => cfg,
        Err(_) => return no_store_json(StatusCode::SERVICE_UNAVAILABLE, json!({ "error": "Konfigurasi Midtrans tidak tersedia." })),
    };

    if !verify_signature(order_id, status_code, gross_amount, sig, &server_key) {
        return no_store_json(StatusCode::FORBIDDEN, json!({ "error": "Signature tidak valid." }));
    }

    if ensure_shop_schema(&state.db).await.is_err() {
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Database shop tidak siap." }));
    }

    let order_row = sqlx::query("SELECT uid, package_id, item_type, amount, bonus, gross_amount, credited FROM orders WHERE order_id = ?")
        .bind(order_id)
        .fetch_optional(&state.db)
        .await
        .ok()
        .flatten();

    let Some(order_row) = order_row else {
        return no_store_json(StatusCode::OK, json!({ "ok": true, "ignored": "order_not_found" }));
    };

    let expected_gross: i64 = order_row.try_get("gross_amount").unwrap_or(0);
    if !gross_matches(expected_gross, Some(&Value::String(gross_amount.to_owned()))) {
        return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Nominal transaksi tidak sesuai." }));
    }

    let status_resp = state
        .http
        .get(format!("{api_base}/v2/{order_id}/status"))
        .header("Accept", "application/json")
        .header("Authorization", basic_auth(&server_key))
        .send()
        .await;

    let verified: Value = match status_resp {
        Ok(resp) if resp.status().is_success() => resp.json().await.unwrap_or_else(|_| json!({})),
        _ => return no_store_json(StatusCode::BAD_GATEWAY, json!({ "error": "Gagal verifikasi status Midtrans." })),
    };

    if let Some(v_oid) = verified.get("order_id").and_then(Value::as_str) {
        if v_oid != order_id {
            return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Order ID status Midtrans tidak sesuai." }));
        }
    }
    if let Some(v_curr) = verified.get("currency").and_then(Value::as_str) {
        if !v_curr.eq_ignore_ascii_case("IDR") {
            return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Mata uang transaksi tidak didukung." }));
        }
    }
    if !gross_matches(expected_gross, verified.get("gross_amount")) {
        return no_store_json(StatusCode::BAD_REQUEST, json!({ "error": "Nominal status Midtrans tidak sesuai." }));
    }

    let tx_status = verified.get("transaction_status").and_then(Value::as_str).unwrap_or("").to_ascii_lowercase();
    let fraud_status = verified.get("fraud_status").and_then(Value::as_str).unwrap_or("").to_ascii_lowercase();
    let now_iso = Utc::now().to_rfc3339();

    let should_credit = tx_status == "settlement" || (tx_status == "capture" && fraud_status == "accept");
    let should_reverse = matches!(tx_status.as_str(), "refund" | "partial_refund" | "chargeback" | "partial_chargeback");
    let should_fail = matches!(tx_status.as_str(), "expire" | "cancel" | "deny" | "failure") || (tx_status == "capture" && fraud_status == "deny");

    if should_credit {
        let uid: String = order_row.try_get("uid").unwrap_or_default();
        let item_type: String = order_row.try_get("item_type").unwrap_or_default();
        let amount: i64 = order_row.try_get("amount").unwrap_or(0);
        let bonus: i64 = order_row.try_get("bonus").unwrap_or(0);
        let total_delta = amount + bonus;

        let mut tx = match state.db.begin_with("BEGIN IMMEDIATE").await {
            Ok(tx) => tx,
            Err(error) => {
                tracing::error!(%error, "Failed to begin immediate tx in midtrans_notification");
                return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memproses transaksi." }));
            }
        };
        let updated = match sqlx::query("UPDATE orders SET status = ?, credited = 1, updated_at = ? WHERE order_id = ? AND credited = 0")
            .bind(&tx_status)
            .bind(&now_iso)
            .bind(order_id)
            .execute(&mut *tx)
            .await
        {
            Ok(res) => res,
            Err(error) => {
                let _ = tx.rollback().await;
                tracing::error!(%error, "Failed to update order credited flag");
                return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memperbarui order." }));
            }
        };
        if updated.rows_affected() == 1 {
            let neo_delta = if item_type == "neo" { total_delta } else { 0 };
            let gems_delta = if item_type == "gems" { total_delta } else { 0 };
            let ledger_res = sqlx::query(
                "INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, ?, ?, ?)",
            )
            .bind(&uid)
            .bind(order_id)
            .bind(&item_type)
            .bind(total_delta)
            .bind(&now_iso)
            .execute(&mut *tx)
            .await;
            let wallet_res = sqlx::query(
                "INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)
                 ON CONFLICT(uid) DO UPDATE SET neo = neo + excluded.neo, gems = gems + excluded.gems, updated_at = excluded.updated_at",
            )
            .bind(&uid)
            .bind(neo_delta)
            .bind(gems_delta)
            .bind(&now_iso)
            .execute(&mut *tx)
            .await;
            if ledger_res.is_err() || wallet_res.is_err() {
                let _ = tx.rollback().await;
                tracing::error!("Failed to credit wallet or insert ledger in midtrans_notification");
                return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal mengkreditkan saldo." }));
            }
            let package_id: String = order_row.try_get("package_id").unwrap_or_default();
            if item_type == "premium" {
                if let Some(item_id) = package_id.strip_prefix("premium_") {
                    if sqlx::query(
                        "INSERT INTO user_entitlements (uid, item_id, order_id, status, created_at, revoked_at)
                         VALUES (?, ?, ?, 'active', ?, NULL)
                         ON CONFLICT(uid, item_id) DO UPDATE SET order_id = excluded.order_id, status = 'active', revoked_at = NULL",
                    )
                    .bind(&uid)
                    .bind(item_id)
                    .bind(order_id)
                    .bind(&now_iso)
                    .execute(&mut *tx)
                    .await
                    .is_err()
                    {
                        let _ = tx.rollback().await;
                        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal menyimpan entitlement." }));
                    }
                }
            }
        }
        if let Err(error) = tx.commit().await {
            tracing::error!(%error, "Failed to commit midtrans_notification tx");
            return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal menyimpan kredit saldo." }));
        }
    } else if should_reverse {
        let uid: String = order_row.try_get("uid").unwrap_or_default();
        let package_id: String = order_row.try_get("package_id").unwrap_or_default();
        let item_type: String = order_row.try_get("item_type").unwrap_or_default();
        let amount: i64 = order_row.try_get("amount").unwrap_or(0);
        let bonus: i64 = order_row.try_get("bonus").unwrap_or(0);
        let credited: i64 = order_row.try_get("credited").unwrap_or(0);
        let reversal_key = format!("reversal:{order_id}");
        if let Ok(mut tx) = state.db.begin_with("BEGIN IMMEDIATE").await {
            let _ = sqlx::query("UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?")
                .bind(&tx_status)
                .bind(&now_iso)
                .bind(order_id)
                .execute(&mut *tx)
                .await;
            let already: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM wallet_ledger WHERE order_id = ?")
                .bind(&reversal_key)
                .fetch_one(&mut *tx)
                .await
                .unwrap_or(0);
            if credited == 1 && already == 0 {
                let total_delta = amount + bonus;
                let neo_delta = if item_type == "neo" { total_delta } else { 0 };
                let gems_delta = if item_type == "gems" { total_delta } else { 0 };
                let _ = sqlx::query(
                    "INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, ?, ?, ?)",
                )
                .bind(&uid)
                .bind(&reversal_key)
                .bind(&item_type)
                .bind(-total_delta)
                .bind(&now_iso)
                .execute(&mut *tx)
                .await;
                let _ = sqlx::query(
                    "INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)
                     ON CONFLICT(uid) DO UPDATE SET neo = neo - ?, gems = gems - ?, updated_at = excluded.updated_at",
                )
                .bind(&uid)
                .bind(-neo_delta)
                .bind(-gems_delta)
                .bind(&now_iso)
                .bind(neo_delta)
                .bind(gems_delta)
                .execute(&mut *tx)
                .await;
                if item_type == "premium" {
                    if let Some(item_id) = package_id.strip_prefix("premium_") {
                        let _ = sqlx::query(
                            "UPDATE user_entitlements SET status = 'revoked', revoked_at = ? WHERE uid = ? AND item_id = ?",
                        )
                        .bind(&now_iso)
                        .bind(&uid)
                        .bind(item_id)
                        .execute(&mut *tx)
                        .await;
                    }
                }
                let _ = sqlx::query(
                    "INSERT INTO payment_audit_logs (actor, action, order_id, uid, detail, created_at)
                     VALUES ('midtrans_webhook', ?, ?, ?, ?, ?)",
                )
                .bind(&tx_status)
                .bind(order_id)
                .bind(&uid)
                .bind(format!("Reversed {total_delta} {item_type}"))
                .bind(&now_iso)
                .execute(&mut *tx)
                .await;
            }
            if let Err(error) = tx.commit().await {
                tracing::error!(%error, "Failed to commit reversal tx");
                return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memproses reversal." }));
            }
        }
    } else if should_fail {
        let _ = sqlx::query("UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ? AND credited = 0")
            .bind(&tx_status)
            .bind(&now_iso)
            .bind(order_id)
            .execute(&state.db)
            .await;
    }

    no_store_json(StatusCode::OK, json!({ "ok": true }))
}

pub async fn get_order(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(order_id): Path<String>,
) -> Response {
    let uid = match auth::require_user(&state, &headers).await {
        Ok(uid) => uid,
        Err(resp) => return resp,
    };

    if ensure_shop_schema(&state.db).await.is_err() {
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Database shop tidak siap." }));
    }

    let row = sqlx::query(
        "SELECT order_id, package_id, item_type, amount, bonus, gross_amount, status, credited, payment_payload, expires_at
         FROM orders WHERE order_id = ? AND uid = ?",
    )
    .bind(order_id.trim())
    .bind(&uid)
    .fetch_optional(&state.db)
    .await
    .ok()
    .flatten();

    let Some(row) = row else {
        return no_store_json(StatusCode::NOT_FOUND, json!({ "error": "Order tidak ditemukan." }));
    };

    let mut status: String = row.try_get("status").unwrap_or_default();
    let mut credited: i64 = row.try_get("credited").unwrap_or(0);
    let expected_gross: i64 = row.try_get("gross_amount").unwrap_or(0);
    let item_type: String = row.try_get("item_type").unwrap_or_default();
    let amount: i64 = row.try_get("amount").unwrap_or(0);
    let bonus: i64 = row.try_get("bonus").unwrap_or(0);

    // Sinkronkan langsung ke Midtrans /v2/{order_id}/status jika masih pending
    if status == "pending" && credited == 0 && can_sync_midtrans_status(order_id.trim()) {
        if let Ok((server_key, api_base)) = midtrans_config() {
            if let Ok(resp) = state
                .http
                .get(format!("{api_base}/v2/{}/status", order_id.trim()))
                .header("Accept", "application/json")
                .header("Authorization", basic_auth(&server_key))
                .send()
                .await
            {
                if resp.status().is_success() {
                    if let Ok(verified) = resp.json::<Value>().await {
                        let v_oid_ok = verified
                            .get("order_id")
                            .and_then(Value::as_str)
                            .map(|v| v == order_id.trim())
                            .unwrap_or(true);
                        let v_curr_ok = verified
                            .get("currency")
                            .and_then(Value::as_str)
                            .map(|v| v.eq_ignore_ascii_case("IDR"))
                            .unwrap_or(true);
                        if v_oid_ok && v_curr_ok && gross_matches(expected_gross, verified.get("gross_amount")) {
                            let tx_status = verified
                                .get("transaction_status")
                                .and_then(Value::as_str)
                                .unwrap_or("")
                                .to_ascii_lowercase();
                            let fraud_status = verified
                                .get("fraud_status")
                                .and_then(Value::as_str)
                                .unwrap_or("")
                                .to_ascii_lowercase();
                            let now_iso = Utc::now().to_rfc3339();
                            let should_credit = tx_status == "settlement"
                                || (tx_status == "capture" && fraud_status == "accept");
                            let should_fail = matches!(tx_status.as_str(), "expire" | "cancel" | "deny" | "failure")
                                || (tx_status == "capture" && fraud_status == "deny");

                            if should_credit {
                                let total_delta = amount + bonus;
                                if let Ok(mut tx) = state.db.begin().await {
                                    if let Ok(res) = sqlx::query(
                                        "UPDATE orders SET status = ?, credited = 1, updated_at = ? WHERE order_id = ? AND credited = 0",
                                    )
                                    .bind(&tx_status)
                                    .bind(&now_iso)
                                    .bind(order_id.trim())
                                    .execute(&mut *tx)
                                    .await
                                    {
                                        if res.rows_affected() == 1 {
                                            let neo_delta = if item_type == "neo" { total_delta } else { 0 };
                                            let gems_delta = if item_type == "gems" { total_delta } else { 0 };
                                            let ledger_ok = sqlx::query(
                                                "INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, ?, ?, ?)",
                                            )
                                            .bind(&uid)
                                            .bind(order_id.trim())
                                            .bind(&item_type)
                                            .bind(total_delta)
                                            .bind(&now_iso)
                                            .execute(&mut *tx)
                                            .await
                                            .is_ok();
                                            let wallet_ok = sqlx::query(
                                                "INSERT INTO wallets (uid, neo, gems, updated_at) VALUES (?, ?, ?, ?)
                                                 ON CONFLICT(uid) DO UPDATE SET neo = neo + excluded.neo, gems = gems + excluded.gems, updated_at = excluded.updated_at",
                                            )
                                            .bind(&uid)
                                            .bind(neo_delta)
                                            .bind(gems_delta)
                                            .bind(&now_iso)
                                            .execute(&mut *tx)
                                            .await
                                            .is_ok();
                                            if ledger_ok && wallet_ok {
                                                if tx.commit().await.is_ok() {
                                                    status = tx_status;
                                                    credited = 1;
                                                }
                                            } else {
                                                let _ = tx.rollback().await;
                                            }
                                        } else {
                                            let _ = tx.commit().await;
                                        }
                                    }
                                }
                            } else if should_fail {
                                if sqlx::query(
                                    "UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ? AND credited = 0",
                                )
                                .bind(&tx_status)
                                .bind(&now_iso)
                                .bind(order_id.trim())
                                .execute(&state.db)
                                .await
                                .is_ok()
                                {
                                    status = tx_status;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let payment_raw: Option<String> = row.try_get("payment_payload").ok().flatten();
    let payment: Value = payment_raw
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok())
        .unwrap_or(Value::Null);

    no_store_json(
        StatusCode::OK,
        json!({
            "orderId": row.try_get::<String, _>("order_id").unwrap_or_default(),
            "packageId": row.try_get::<String, _>("package_id").unwrap_or_default(),
            "itemType": item_type,
            "amount": amount,
            "bonus": bonus,
            "grossAmount": expected_gross,
            "status": status,
            "credited": credited == 1,
            "expiresAt": row.try_get::<Option<String>, _>("expires_at").ok().flatten(),
            "payment": payment
        }),
    )
}

pub async fn get_wallet(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let uid = match auth::require_user(&state, &headers).await {
        Ok(uid) => uid,
        Err(resp) => return resp,
    };

    if ensure_shop_schema(&state.db).await.is_err() {
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Database shop tidak siap." }));
    }

    let now_iso = Utc::now().to_rfc3339();
    let _ = sqlx::query("INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)")
        .bind(&uid)
        .bind(&now_iso)
        .execute(&state.db)
        .await;

    let row = sqlx::query("SELECT uid, neo, gems, updated_at FROM wallets WHERE uid = ?")
        .bind(&uid)
        .fetch_optional(&state.db)
        .await
        .ok()
        .flatten();

    let (neo, gems, updated_at) = match row {
        Some(r) => (
            r.try_get::<i64, _>("neo").unwrap_or(0),
            r.try_get::<i64, _>("gems").unwrap_or(0),
            r.try_get::<String, _>("updated_at").unwrap_or(now_iso),
        ),
        None => (0, 0, now_iso),
    };

    let entitlements: Vec<String> = sqlx::query_scalar(
        "SELECT item_id FROM user_entitlements WHERE uid = ? AND status = 'active'",
    )
    .bind(&uid)
    .fetch_all(&state.db)
    .await
    .unwrap_or_default();

    no_store_json(
        StatusCode::OK,
        json!({
            "uid": uid,
            "neo": neo,
            "gems": gems,
            "entitlements": entitlements,
            "updatedAt": updated_at
        }),
    )
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ClaimNeoBody {
    amount: i64,
    claim_id: String,
    #[serde(default)]
    save_id: Option<String>,
}

pub async fn claim_neo(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ClaimNeoBody>,
) -> Response {
    let _ = &body.save_id;
    let uid = match auth::require_user(&state, &headers).await {
        Ok(uid) => uid,
        Err(resp) => return resp,
    };

    let claim_id = body.claim_id.trim();
    if body.amount <= 0 || body.amount > 1_000_000_000 || claim_id.len() < 4 || claim_id.len() > 128 {
        return no_store_json(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Permintaan pencairan NEO tidak valid." }),
        );
    }

    if ensure_shop_schema(&state.db).await.is_err() {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Database shop tidak siap." }),
        );
    }

    let now_iso = Utc::now().to_rfc3339();
    let ledger_key = format!("claim:{uid}:{claim_id}");
    let legacy_key = format!("claim:{claim_id}");

    let Ok(mut tx) = state.db.begin_with("BEGIN IMMEDIATE").await else {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal memulai transaksi." }),
        );
    };

    if sqlx::query("INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)")
        .bind(&uid)
        .bind(&now_iso)
        .execute(&mut *tx)
        .await
        .is_err()
    {
        let _ = tx.rollback().await;
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal menyiapkan dompet." }));
    }

    let existing = match sqlx::query("SELECT uid, delta FROM wallet_ledger WHERE order_id = ? OR (order_id = ? AND uid = ?)")
        .bind(&ledger_key)
        .bind(&legacy_key)
        .bind(&uid)
        .fetch_optional(&mut *tx)
        .await
    {
        Ok(row) => row,
        Err(_) => {
            let _ = tx.rollback().await;
            return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memeriksa ledger." }));
        }
    };

    if let Some(row) = existing {
        let owner: String = row.try_get("uid").unwrap_or_default();
        let delta: i64 = row.try_get("delta").unwrap_or(0);
        if owner != uid {
            let _ = tx.commit().await;
            return no_store_json(StatusCode::FORBIDDEN, json!({ "error": "Claim ID tidak valid." }));
        }
        if delta.abs() != body.amount {
            let _ = tx.commit().await;
            return no_store_json(StatusCode::CONFLICT, json!({ "error": "Claim ID sudah digunakan untuk nominal berbeda." }));
        }
        let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
            .bind(&uid)
            .fetch_optional(&mut *tx)
            .await
            .ok()
            .flatten();
        let _ = tx.commit().await;
        if owner != uid {
            return no_store_json(StatusCode::FORBIDDEN, json!({ "error": "Claim ID tidak valid." }));
        }
        let (neo, gems, updated_at) = wallet_row
            .map(|r| (
                r.try_get::<i64, _>("neo").unwrap_or(0),
                r.try_get::<i64, _>("gems").unwrap_or(0),
                r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
            ))
            .unwrap_or((0, 0, now_iso));
        return no_store_json(
            StatusCode::OK,
            json!({
                "creditedNow": false,
                "alreadyClaimed": true,
                "claimedAmount": delta.abs(),
                "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
            }),
        );
    }

    let deduct = sqlx::query("UPDATE wallets SET neo = neo - ?, updated_at = ? WHERE uid = ? AND neo >= ?")
        .bind(body.amount)
        .bind(&now_iso)
        .bind(&uid)
        .bind(body.amount)
        .execute(&mut *tx)
        .await;

    let rows_affected = deduct.map(|r| r.rows_affected()).unwrap_or(0);
    if rows_affected == 0 {
        let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
            .bind(&uid)
            .fetch_optional(&mut *tx)
            .await
            .ok()
            .flatten();
        let _ = tx.commit().await;
        let (neo, gems, updated_at) = wallet_row
            .map(|r| (
                r.try_get::<i64, _>("neo").unwrap_or(0),
                r.try_get::<i64, _>("gems").unwrap_or(0),
                r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
            ))
            .unwrap_or((0, 0, now_iso));
        return no_store_json(
            StatusCode::CONFLICT,
            json!({
                "error": "Saldo NEO di Dompet Akun tidak mencukupi.",
                "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
            }),
        );
    }

    let ledger_ok = sqlx::query(
        "INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, 'neo', ?, ?)",
    )
    .bind(&uid)
    .bind(&ledger_key)
    .bind(-body.amount)
    .bind(&now_iso)
    .execute(&mut *tx)
    .await
    .is_ok();

    if !ledger_ok {
        let _ = tx.rollback().await;
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal mencatat ledger pencairan." }),
        );
    }

    let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
        .bind(&uid)
        .fetch_optional(&mut *tx)
        .await
        .ok()
        .flatten();

    if tx.commit().await.is_err() {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal menyelesaikan transaksi pencairan." }),
        );
    }

    let (neo, gems, updated_at) = wallet_row
        .map(|r| (
            r.try_get::<i64, _>("neo").unwrap_or(0),
            r.try_get::<i64, _>("gems").unwrap_or(0),
            r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
        ))
        .unwrap_or((0, 0, now_iso));

    no_store_json(
        StatusCode::OK,
        json!({
            "creditedNow": true,
            "alreadyClaimed": false,
            "claimedAmount": body.amount,
            "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
        }),
    )
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct SpendGemsBody {
    amount: i64,
    spend_id: String,
}

pub async fn spend_gems(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<SpendGemsBody>,
) -> Response {
    let uid = match auth::require_user(&state, &headers).await {
        Ok(uid) => uid,
        Err(resp) => return resp,
    };

    let spend_id = body.spend_id.trim();
    if body.amount <= 0 || body.amount > 10_000_000 || spend_id.len() < 4 || spend_id.len() > 128 {
        return no_store_json(
            StatusCode::BAD_REQUEST,
            json!({ "error": "Permintaan pemakaian Gems tidak valid." }),
        );
    }

    if ensure_shop_schema(&state.db).await.is_err() {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Database shop tidak siap." }),
        );
    }

    let now_iso = Utc::now().to_rfc3339();
    let ledger_key = format!("spend:{uid}:{spend_id}");
    let legacy_key = format!("spend:{spend_id}");

    let Ok(mut tx) = state.db.begin_with("BEGIN IMMEDIATE").await else {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal memulai transaksi." }),
        );
    };

    if sqlx::query("INSERT OR IGNORE INTO wallets (uid, neo, gems, updated_at) VALUES (?, 0, 0, ?)")
        .bind(&uid)
        .bind(&now_iso)
        .execute(&mut *tx)
        .await
        .is_err()
    {
        let _ = tx.rollback().await;
        return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal menyiapkan dompet." }));
    }

    let existing = match sqlx::query("SELECT uid, delta FROM wallet_ledger WHERE order_id = ? OR (order_id = ? AND uid = ?)")
        .bind(&ledger_key)
        .bind(&legacy_key)
        .bind(&uid)
        .fetch_optional(&mut *tx)
        .await
    {
        Ok(row) => row,
        Err(_) => {
            let _ = tx.rollback().await;
            return no_store_json(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "Gagal memeriksa ledger." }));
        }
    };

    if let Some(row) = existing {
        let owner: String = row.try_get("uid").unwrap_or_default();
        let delta: i64 = row.try_get("delta").unwrap_or(0);
        if owner != uid {
            let _ = tx.commit().await;
            return no_store_json(StatusCode::FORBIDDEN, json!({ "error": "Spend ID tidak valid." }));
        }
        if delta.abs() != body.amount {
            let _ = tx.commit().await;
            return no_store_json(StatusCode::CONFLICT, json!({ "error": "Spend ID sudah digunakan untuk nominal berbeda." }));
        }
        let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
            .bind(&uid)
            .fetch_optional(&mut *tx)
            .await
            .ok()
            .flatten();
        let _ = tx.commit().await;
        if owner != uid {
            return no_store_json(StatusCode::FORBIDDEN, json!({ "error": "Spend ID tidak valid." }));
        }
        let (neo, gems, updated_at) = wallet_row
            .map(|r| (
                r.try_get::<i64, _>("neo").unwrap_or(0),
                r.try_get::<i64, _>("gems").unwrap_or(0),
                r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
            ))
            .unwrap_or((0, 0, now_iso));
        return no_store_json(
            StatusCode::OK,
            json!({
                "spentNow": false,
                "alreadySpent": true,
                "spentAmount": delta.abs(),
                "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
            }),
        );
    }

    let deduct = sqlx::query("UPDATE wallets SET gems = gems - ?, updated_at = ? WHERE uid = ? AND gems >= ?")
        .bind(body.amount)
        .bind(&now_iso)
        .bind(&uid)
        .bind(body.amount)
        .execute(&mut *tx)
        .await;

    let rows_affected = deduct.map(|r| r.rows_affected()).unwrap_or(0);
    if rows_affected == 0 {
        let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
            .bind(&uid)
            .fetch_optional(&mut *tx)
            .await
            .ok()
            .flatten();
        let _ = tx.commit().await;
        let (neo, gems, updated_at) = wallet_row
            .map(|r| (
                r.try_get::<i64, _>("neo").unwrap_or(0),
                r.try_get::<i64, _>("gems").unwrap_or(0),
                r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
            ))
            .unwrap_or((0, 0, now_iso));
        return no_store_json(
            StatusCode::CONFLICT,
            json!({
                "error": "Saldo Gems di Dompet Akun tidak mencukupi.",
                "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
            }),
        );
    }

    let ledger_ok = sqlx::query(
        "INSERT INTO wallet_ledger (uid, order_id, item_type, delta, created_at) VALUES (?, ?, 'gems', ?, ?)",
    )
    .bind(&uid)
    .bind(&ledger_key)
    .bind(-body.amount)
    .bind(&now_iso)
    .execute(&mut *tx)
    .await
    .is_ok();

    if !ledger_ok {
        let _ = tx.rollback().await;
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal mencatat ledger pemakaian Gems." }),
        );
    }

    let wallet_row = sqlx::query("SELECT neo, gems, updated_at FROM wallets WHERE uid = ?")
        .bind(&uid)
        .fetch_optional(&mut *tx)
        .await
        .ok()
        .flatten();

    if tx.commit().await.is_err() {
        return no_store_json(
            StatusCode::INTERNAL_SERVER_ERROR,
            json!({ "error": "Gagal menyelesaikan transaksi Gems." }),
        );
    }

    let (neo, gems, updated_at) = wallet_row
        .map(|r| (
            r.try_get::<i64, _>("neo").unwrap_or(0),
            r.try_get::<i64, _>("gems").unwrap_or(0),
            r.try_get::<String, _>("updated_at").unwrap_or_else(|_| now_iso.clone()),
        ))
        .unwrap_or((0, 0, now_iso));

    no_store_json(
        StatusCode::OK,
        json!({
            "spentNow": true,
            "alreadySpent": false,
            "spentAmount": body.amount,
            "wallet": { "uid": uid, "neo": neo, "gems": gems, "updatedAt": updated_at }
        }),
    )
}
