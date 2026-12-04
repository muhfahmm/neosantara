use axum::{
    Router, middleware,
    routing::{get, post},
};

use crate::{AppState, cors};

#[path = "routes/country_data.rs"]
mod country_data;
#[path = "routes/master_data.rs"]
mod master_data;
#[path = "routes/save.rs"]
mod save;
#[path = "routes/shop.rs"]
mod shop;

pub fn build_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route(
            "/api/game-save",
            get(save::get_saves)
                .post(save::save_game)
                .delete(save::delete_save),
        )
        .route(
            "/api/country-data",
            get(country_data::get_country_data).patch(country_data::patch_country_data),
        )
        .route("/api/game-bootstrap", get(master_data::game_bootstrap))
        .route("/api/war-simulation", post(master_data::war_simulation))
        .route("/api/client-error", post(master_data::client_error))
        .route(
            "/api/simulation-date-timing",
            post(master_data::simulation_date_timing),
        )
        .route(
            "/api/country-data-version",
            get(master_data::country_data_version),
        )
        .route(
            "/api/building-metadata",
            get(master_data::building_metadata),
        )
        .route(
            "/api/production-requirements",
            get(master_data::production_requirements),
        )
        .route("/api/embassy-data", get(master_data::embassy_data))
        .route("/api/travel-fuel-data", get(master_data::travel_fuel_data))
        .route(
            "/api/doktrin-keterbukaan",
            get(master_data::doktrin_keterbukaan),
        )
        .route(
            "/api/alokasi-subsidi",
            get(master_data::retired_subsidy).post(master_data::retired_subsidy),
        )
        .route(
            "/api/trade-agreement-data",
            get(master_data::trade_agreement_data),
        )
        .route("/api/tourism-data", get(master_data::tourism_data))
        .route("/api/price-data", get(master_data::price_data))
        .route(
            "/api/sistem-ekonomi",
            get(master_data::retired_economy).post(master_data::retired_economy),
        )
        .route("/api/pajak-negara", get(master_data::pajak_negara))
        .route(
            "/api/kebijakan-subsidi",
            get(master_data::kebijakan_subsidi),
        )
        .route("/api/sda-data", get(master_data::sda_data))
        .route("/api/icbm-data", get(master_data::icbm_data))
        .route("/api/relations-data", get(master_data::relations_data))
        .route("/api/shop/checkout", post(shop::checkout))
        .route("/api/shop/midtrans-notification", post(shop::midtrans_notification))
        .route("/api/shop/order/{order_id}", get(shop::get_order))
        .route("/api/shop/wallet", get(shop::get_wallet))
        .route("/api/shop/wallet/claim-neo", post(shop::claim_neo))
        .route("/api/shop/wallet/spend-gems", post(shop::spend_gems))
        .layer(middleware::from_fn(cors::cors_middleware))
        .with_state(state)
}

async fn health() -> &'static str {
    "ok"
}
