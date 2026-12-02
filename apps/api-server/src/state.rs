use std::{
    collections::{HashMap, VecDeque},
    env,
    path::PathBuf,
    sync::Arc,
    time::{Duration, Instant},
};

use reqwest::Client;
use serde_json::Value;
use sqlx::{
    SqlitePool,
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
};
use tokio::sync::Mutex;

type FirebaseCertificateCache = Arc<Mutex<Option<(HashMap<String, String>, Instant)>>>;

#[derive(Clone)]
pub struct AppState {
    pub db: SqlitePool,
    pub repo_root: PathBuf,
    pub app_root: PathBuf,
    pub firebase_project_id: String,
    pub http: Client,
    pub firebase_certs: FirebaseCertificateCache,
    pub memory_rates: Arc<Mutex<HashMap<String, VecDeque<Instant>>>>,
    pub response_cache: Arc<Mutex<HashMap<String, CachedValue>>>,
    pub upstash_url: Option<String>,
    pub upstash_token: Option<String>,
}

#[derive(Clone)]
pub struct CachedValue {
    pub value: Value,
    pub etag: String,
    pub expires_at: Instant,
}

impl AppState {
    pub async fn new() -> Result<Self, Box<dyn std::error::Error>> {
        let repo_root = env::var_os("NEOSANTARA_ROOT")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."))
            .canonicalize()?;
        let app_root = repo_root.join("apps");
        let database_path = env::var_os("SQLITE_DB_PATH")
            .map(PathBuf::from)
            .unwrap_or_else(|| app_root.join("data").join("neosantara_master.db"));
        let database_path = if database_path.is_absolute() {
            database_path
        } else {
            repo_root.join(database_path)
        };
        if !database_path.is_file() {
            return Err(format!(
                "SQLite database not found at {}. Set SQLITE_DB_PATH to the application database.",
                database_path.display()
            )
            .into());
        }

        let options = SqliteConnectOptions::new()
            .filename(&database_path)
            .create_if_missing(false)
            .journal_mode(SqliteJournalMode::Wal)
            .synchronous(SqliteSynchronous::Normal)
            .foreign_keys(true)
            .busy_timeout(Duration::from_secs(5));
        let db = SqlitePoolOptions::new()
            .max_connections(8)
            .min_connections(1)
            .acquire_timeout(Duration::from_secs(10))
            .connect_with(options)
            .await?;

        Ok(Self {
            db,
            repo_root,
            app_root,
            firebase_project_id: env::var("FIREBASE_PROJECT_ID")
                .or_else(|_| env::var("NEXT_PUBLIC_FIREBASE_PROJECT_ID"))
                .unwrap_or_default(),
            http: Client::builder().timeout(Duration::from_secs(10)).build()?,
            firebase_certs: Arc::new(Mutex::new(None)),
            memory_rates: Arc::new(Mutex::new(HashMap::new())),
            response_cache: Arc::new(Mutex::new(HashMap::new())),
            upstash_url: env::var("UPSTASH_REDIS_REST_URL").ok(),
            upstash_token: env::var("UPSTASH_REDIS_REST_TOKEN").ok(),
        })
    }
}
