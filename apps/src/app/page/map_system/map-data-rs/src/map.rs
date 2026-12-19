use geojson::{GeoJson, Value};
use serde::Deserialize;
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use web_sys::{
    CanvasRenderingContext2d, HtmlCanvasElement, HtmlImageElement, MouseEvent, Path2d, WheelEvent,
};

const MAX_MAP_SCALE: f64 = 50.0;
const NON_PHONE_NON_CAPITAL_FLAGS_MIN_SCALE: f64 = 3.0;
const PHONE_NON_CAPITAL_FLAGS_MIN_SCALE: f64 = 4.0;

#[derive(Clone, Copy)]
struct MapViewport {
    left: f64,
    top: f64,
    width: f64,
    height: f64,
}

fn map_viewport(width: f64, height: f64) -> MapViewport {
    let scale = (width / 360.0).max(height / 180.0);
    let map_width = 360.0 * scale;
    let map_height = 180.0 * scale;
    MapViewport {
        left: (width - map_width) * 0.5,
        top: (height - map_height) * 0.5,
        width: map_width,
        height: map_height,
    }
}

fn project_coordinate(width: f64, height: f64, longitude: f64, latitude: f64) -> (f64, f64) {
    let viewport = map_viewport(width, height);
    (
        viewport.left + ((longitude + 180.0) / 360.0) * viewport.width,
        viewport.top + ((90.0 - latitude) / 180.0) * viewport.height,
    )
}

fn is_mobile_device() -> bool {
    let Some(window) = web_sys::window() else {
        return false;
    };
    let is_mobile_user_agent = window
        .navigator()
        .user_agent()
        .map(|user_agent| {
            let user_agent = user_agent.to_ascii_lowercase();
            user_agent.contains("android")
                || user_agent.contains("iphone")
                || user_agent.contains("ipad")
                || user_agent.contains("ipod")
        })
        .unwrap_or(false);
    let is_narrow_viewport = window
        .inner_width()
        .ok()
        .and_then(|width| width.as_f64())
        .map(|width| width <= 1024.0)
        .unwrap_or(false);

    is_mobile_user_agent || is_narrow_viewport
}

fn wheel_zoom_factor(delta_y: f64, is_mobile: bool) -> f64 {
    let zoom_delta = delta_y * 0.001;
    if is_mobile {
        1.0 + zoom_delta
    } else {
        1.0 - zoom_delta
    }
}

fn is_phone_device() -> bool {
    let Some(window) = web_sys::window() else {
        return false;
    };
    let user_agent = window
        .navigator()
        .user_agent()
        .unwrap_or_default()
        .to_ascii_lowercase();
    let is_phone_user_agent = user_agent.contains("iphone")
        || user_agent.contains("ipod")
        || (user_agent.contains("android") && user_agent.contains("mobile"));
    let is_tablet_user_agent = user_agent.contains("ipad") || user_agent.contains("tablet");
    let is_narrow_viewport = window
        .inner_width()
        .ok()
        .and_then(|width| width.as_f64())
        .map(|width| width <= 600.0)
        .unwrap_or(false);

    is_phone_user_agent || (is_narrow_viewport && !is_tablet_user_agent)
}

fn should_show_non_capital_flags(
    is_phone: bool,
    scale: f64,
    is_panning: bool,
    zooming: bool,
) -> bool {
    let min_scale = if is_phone {
        PHONE_NON_CAPITAL_FLAGS_MIN_SCALE
    } else {
        NON_PHONE_NON_CAPITAL_FLAGS_MIN_SCALE
    };
    if scale < min_scale {
        return false;
    }

    if is_phone {
        return !is_panning && !zooming;
    }

    !zooming && (!is_panning || scale >= 3.5)
}

fn should_draw_province_lines(
    is_mobile: bool,
    show_borders: bool,
    scale: f64,
    zooming: bool,
    is_panning: bool,
) -> bool {
    if is_panning {
        return false;
    }
    if is_mobile {
        show_borders && scale >= 1.0
    } else {
        show_borders && !zooming && scale >= 1.15
    }
}

#[derive(Deserialize)]
struct CountryData {
    iso: String,
    latitude: Option<f64>,
    longitude: Option<f64>,
}

#[derive(Deserialize)]
struct CapitalData {
    capital: String,
    #[serde(default)]
    city_id: Option<String>,
    lat: f64,
    lng: f64,
    iso: String,
    #[serde(default)]
    country_iso: Option<String>,
    #[serde(default)]
    owner_country: Option<String>,
    #[serde(default)]
    is_major_city: Option<bool>,
    #[serde(default)]
    is_capital: Option<bool>,
}

/// Cincin poligon yang sudah diproyeksikan + bounding box (koordinat dunia 0..width/height).
struct Ring {
    pts: Vec<(f64, f64)>,
    bbox: [f64; 4], // min_x, min_y, max_x, max_y
}

/// Feature yang di-cache: titik sudah diproyeksi, bbox, iso & warna sudah dihitung sekali.
struct CachedFeature {
    polys: Vec<Vec<Ring>>,
    bbox: [f64; 4],
    paths: RefCell<[Option<Path2d>; 3]>,
    iso: String, // lowercase
    admin: String,
    sovereign: String,
    fill: JsValue,
    override_fill: Option<JsValue>,
}

impl CachedFeature {
    fn get_path(&self, detail_level: usize) -> Option<Path2d> {
        let level = detail_level.min(2);
        let mut paths = self.paths.borrow_mut();
        if paths[level].is_none() {
            let min_distance = match level {
                0 => 0.18,
                1 => 0.02,
                _ => 0.003,
            };
            paths[level] = build_cached_path(&self.polys, min_distance);
        }
        paths[level].clone()
    }

    fn get_path_for_render(&self, detail_level: usize, is_panning: bool) -> Option<Path2d> {
        let level = detail_level.min(2);
        if is_panning {
            let pan_level = level.min(1);
            let paths = self.paths.borrow();
            for cached_level in 0..=pan_level {
                if let Some(path) = &paths[cached_level] {
                    return Some(path.clone());
                }
            }
            drop(paths);
            return self.get_path(pan_level);
        }
        self.get_path(level)
    }
}

/// Satu garis batas provinsi: titik sudah diproyeksi + bbox untuk viewport culling + path cache per LOD.
struct ProvLine {
    pts: Vec<(f64, f64)>,
    bbox: [f64; 4],
    coarse: Option<Path2d>,
    fine: RefCell<Option<Path2d>>,
}

impl ProvLine {
    fn path(&self, coarse: bool) -> Option<Path2d> {
        if coarse {
            return self.coarse.clone();
        }
        let mut fine = self.fine.borrow_mut();
        if fine.is_none() {
            *fine = build_line_path(&self.pts, 0.004);
        }
        fine.clone()
    }
}

struct ProvinceLineBatch {
    bbox: [f64; 4],
    line_indices: Vec<usize>,
    coarse: Option<Path2d>,
    fine: RefCell<Option<Path2d>>,
}

impl ProvinceLineBatch {
    fn path(&self, lines: &[ProvLine], coarse: bool) -> Option<Path2d> {
        if coarse {
            return self.coarse.clone();
        }

        let mut fine = self.fine.borrow_mut();
        if fine.is_none() {
            let path = Path2d::new().ok()?;
            for &line_index in &self.line_indices {
                let line_path = lines.get(line_index)?.path(false)?;
                path.add_path(&line_path);
            }
            *fine = Some(path);
        }
        fine.clone()
    }
}

fn build_line_path(pts: &[(f64, f64)], min_distance: f64) -> Option<Path2d> {
    let path = Path2d::new().ok()?;
    let (fx, fy) = *pts.first()?;
    path.move_to(fx, fy);
    let (mut lx, mut ly) = (fx, fy);
    let last = pts.len() - 1;
    for (i, &(x, y)) in pts.iter().enumerate().skip(1) {
        if i == last || (x - lx).abs() >= min_distance || (y - ly).abs() >= min_distance {
            path.line_to(x, y);
            lx = x;
            ly = y;
        }
    }
    Some(path)
}

struct FillBatch {
    style: JsValue,
    path: Path2d,
}

struct CachedCountry {
    iso: String, // lowercase
    lat: Option<f64>,
    lng: Option<f64>,
    raw: JsValue,
}

struct CachedCapital {
    name: String,
    city_id: String,
    x: f64,
    y: f64,
    country_iso: String,
    owner_country: Option<String>,
    flag_iso: String,
    flag_idx: Option<usize>,
    is_capital: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CityOwnershipData {
    city_id: String,
    country_iso: String,
    city_name: String,
    owner_country: String,
    lat: f64,
    lng: f64,
    owner_color: String,
    #[serde(default)]
    cell: Vec<[f64; 2]>,
    #[serde(default)]
    cells: Vec<Vec<[f64; 2]>>,
}

struct CachedCityOwnership {
    city_id: String,
    country_iso: String,
    city_name: String,
    owner_country: String,
    x: f64,
    y: f64,
    radius_x: f64,
    radius_y: f64,
    cells: Vec<Vec<(f64, f64)>>,
    color: JsValue,
    is_transparent: bool,
    path: Option<Path2d>,
}

fn point_in_polygon(poly: &[(f64, f64)], px: f64, py: f64) -> bool {
    let mut inside = false;
    let mut j = poly.len() - 1;
    for i in 0..poly.len() {
        let (xi, yi) = poly[i];
        let (xj, yj) = poly[j];
        if (yi > py) != (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi {
            inside = !inside;
        }
        j = i;
    }
    inside
}

fn point_in_polygons(polygons: &[Vec<(f64, f64)>], px: f64, py: f64) -> bool {
    polygons
        .iter()
        .filter(|polygon| point_in_polygon(polygon, px, py))
        .count()
        % 2
        == 1
}

fn normalize_feature_iso(iso: &str, iso_eh: &str) -> String {
    let normalize_iso2 = |value: &str| {
        let suffix = value.rsplit('-').next().unwrap_or(value);
        (suffix.len() == 2 && suffix.bytes().all(|byte| byte.is_ascii_alphabetic()))
            .then(|| suffix.to_ascii_lowercase())
    };

    normalize_iso2(iso)
        .or_else(|| normalize_iso2(iso_eh))
        .unwrap_or_else(|| iso.to_ascii_lowercase())
}

fn is_small_feature(bbox: &[f64; 4], scale: f64, threshold: f64) -> bool {
    bbox[2] >= bbox[0]
        && bbox[3] >= bbox[1]
        && (bbox[2] - bbox[0]) * scale <= threshold
        && (bbox[3] - bbox[1]) * scale <= threshold
}

fn map_detail_level(scale: f64) -> usize {
    if scale <= 1.0 {
        0
    } else if scale < 19.0 {
        1
    } else {
        2
    }
}

fn render_detail_level(scale: f64, zooming: bool) -> usize {
    let detail_level = map_detail_level(scale);
    if zooming && scale > 1.0 {
        detail_level.min(1)
    } else {
        detail_level
    }
}

fn province_lines_use_coarse_detail(scale: f64, is_panning: bool) -> bool {
    is_panning || scale < 19.0
}

fn is_zoom_interaction_active(now_ms: f64, preview_until_ms: f64) -> bool {
    preview_until_ms > 0.0 && now_ms < preview_until_ms
}

fn province_line_batch_index(
    bbox: &[f64; 4],
    width: f64,
    height: f64,
    columns: usize,
    rows: usize,
) -> usize {
    let center_x = ((bbox[0] + bbox[2]) * 0.5 / width * columns as f64)
        .floor()
        .clamp(0.0, columns as f64 - 1.0) as usize;
    let center_y = ((bbox[1] + bbox[3]) * 0.5 / height * rows as f64)
        .floor()
        .clamp(0.0, rows as f64 - 1.0) as usize;
    center_y * columns + center_x
}

fn screen_distance_to_bbox(
    bbox: &[f64; 4],
    scale: f64,
    offset_x: f64,
    offset_y: f64,
    mouse_x: f64,
    mouse_y: f64,
    horizontal_wrap: bool,
    world_width: f64,
) -> f64 {
    let center_x = (bbox[0] + bbox[2]) * 0.5 * scale + offset_x;
    let center_y = (bbox[1] + bbox[3]) * 0.5 * scale + offset_y;
    let mut dx = mouse_x - center_x;
    if horizontal_wrap && world_width > 0.0 {
        dx = (dx + world_width * 0.5).rem_euclid(world_width) - world_width * 0.5;
    }
    let half_width = (bbox[2] - bbox[0]) * 0.5 * scale;
    let half_height = (bbox[3] - bbox[1]) * 0.5 * scale;
    let outside_x = (dx.abs() - half_width).max(0.0);
    let outside_y = ((mouse_y - center_y).abs() - half_height).max(0.0);
    (outside_x * outside_x + outside_y * outside_y).sqrt()
}

struct Styles {
    bg: JsValue,
    sel_fill: JsValue,
    sel_stroke: JsValue,
    stroke: JsValue,
    province_stroke: JsValue,
    white: JsValue,
    capital_text: JsValue,
    city_text: JsValue,
    flag_bg: JsValue,
    flag_text: JsValue,
    label_outline: JsValue,
    owned_city_text: JsValue,
}

fn continent_color(continent: &str) -> &'static str {
    match continent {
        // Palet benua diselaraskan dengan estetika geopolitik nyata:
        "Asia" => "#2e7d32",          // Hijau zamrud teritorial Asia
        "Africa" => "#d97706",        // Amber / terracotta khas benua Afrika
        "Europe" => "#2563eb",        // Biru kobalt diplomatik Eropa
        "North America" => "#0d9488", // Teal / Cyan kehijauan Amerika Utara
        "South America" => "#ea580c", // Oranye hangat Amerika Selatan
        "Oceania" => "#0284c7",       // Sky cyan maritim Oceania
        "Antarctica" => "#e2e8f0",    // Putih es / glacier Antartika
        _ => "#475569",
    }
}

fn bbox_empty() -> [f64; 4] {
    [f64::MAX, f64::MAX, f64::MIN, f64::MIN]
}

fn bbox_hits(b: &[f64; 4], x0: f64, y0: f64, x1: f64, y1: f64) -> bool {
    !(b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1)
}

fn build_cached_path(polys: &[Vec<Ring>], min_distance: f64) -> Option<Path2d> {
    let path = match Path2d::new() {
        Ok(path) => path,
        Err(_) => return None,
    };

    for polygon in polys {
        for ring in polygon {
            let Some(&(first_x, first_y)) = ring.pts.first() else {
                continue;
            };
            path.move_to(first_x, first_y);
            let (mut last_x, mut last_y) = (first_x, first_y);
            for &(x, y) in ring.pts.iter().skip(1) {
                if min_distance == 0.0
                    || (x - last_x).abs() >= min_distance
                    || (y - last_y).abs() >= min_distance
                {
                    path.line_to(x, y);
                    last_x = x;
                    last_y = y;
                }
            }
            path.close_path();
        }
    }
    Some(path)
}

fn point_in_ring(ring: &[(f64, f64)], x: f64, y: f64) -> bool {
    if ring.len() < 3 {
        return false;
    }
    let mut inside = false;
    let mut j = ring.len() - 1;
    for i in 0..ring.len() {
        let (xi, yi) = ring[i];
        let (xj, yj) = ring[j];
        if ((yi > y) != (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi) {
            inside = !inside;
        }
        j = i;
    }
    inside
}

#[wasm_bindgen]
pub struct MapEngine {
    ctx: CanvasRenderingContext2d,
    width: f64,
    height: f64,
    is_mobile: bool,
    scale: f64,
    offset_x: f64,
    offset_y: f64,
    features: Vec<CachedFeature>,
    feature_click_order: Vec<usize>,
    cached_fill_batches: Vec<FillBatch>,
    cached_outline_path: Option<Path2d>,
    cached_selected_path: Option<Path2d>,
    cached_selected_fill: Option<JsValue>,
    show_province_borders: bool,
    cached_map_canvas: Option<HtmlCanvasElement>,
    cached_border_canvas: Option<HtmlCanvasElement>,
    cached_capitals_canvas: Option<HtmlCanvasElement>,
    cached_batches_ready: bool,
    cached_capital_labels: Vec<(usize, f64, f64)>,
    cached_capital_labels_scale: f64,
    visible_features: Vec<usize>,
    unselected_visible_paths: Vec<Path2d>,
    visible_capitals: Vec<usize>,
    cached_label_font_scale: f64,
    cached_capital_font: String,
    cached_city_font: String,
    feature_grid: Vec<Vec<usize>>,
    feature_query_marks: Vec<u32>,
    feature_query_generation: u32,
    countries: Vec<CachedCountry>,
    capitals: Vec<CachedCapital>,
    city_ownership: Vec<CachedCityOwnership>,
    city_ownership_by_iso: HashMap<String, Vec<usize>>,
    capital_flags: Vec<(String, HtmlImageElement)>,
    province_lines: Vec<ProvLine>,
    province_line_batches: Vec<ProvinceLineBatch>,
    styles: Styles,
    selected_country_iso: Option<String>,
    selected_lower: Option<String>,
    horizontal_wrap: bool,
    is_panning: bool,
    active_pointer_id: Option<i32>,
    touch_points: HashMap<i32, (f64, f64)>,
    pinch_distance: Option<f64>,
    last_mouse_x: f64,
    last_mouse_y: f64,
    target_offset_x: f64,
    target_offset_y: f64,
    target_scale: f64,
    // --- Optimasi render ---
    dirty: bool,
    last_frame_ms: Option<f64>,
    zoom_preview_until_ms: f64,
    frame_counter: u32,
    flags_ready: usize,
    override_beats_selected: bool,
    // MAPPERF-TEMP
    perf_labels_drawn: u32,
    perf_polys_drawn: u32,
    perf_render_time_ms: f64,
}

#[wasm_bindgen]
impl MapEngine {
    pub fn new(ctx: CanvasRenderingContext2d, width: f64, height: f64) -> MapEngine {
        MapEngine {
            ctx,
            width,
            height,
            is_mobile: is_mobile_device(),
            scale: 1.0,
            offset_x: 0.0,
            offset_y: 0.0,
            features: Vec::new(),
            feature_click_order: Vec::new(),
            cached_fill_batches: Vec::new(),
            cached_outline_path: Path2d::new().ok(),
            cached_selected_path: Path2d::new().ok(),
            cached_selected_fill: None,
            show_province_borders: true,
            cached_map_canvas: None,
            cached_border_canvas: None,
            cached_capitals_canvas: None,
            cached_batches_ready: false,
            cached_capital_labels: Vec::new(),
            cached_capital_labels_scale: f64::NAN,
            visible_features: Vec::with_capacity(256),
            unselected_visible_paths: Vec::with_capacity(64),
            visible_capitals: Vec::with_capacity(128),
            cached_label_font_scale: f64::NAN,
            cached_capital_font: String::new(),
            cached_city_font: String::new(),
            feature_grid: vec![Vec::new(); 36 * 18],
            feature_query_marks: Vec::new(),
            feature_query_generation: 0,
            countries: Vec::new(),
            capitals: Vec::new(),
            city_ownership: Vec::new(),
            city_ownership_by_iso: HashMap::new(),
            capital_flags: Vec::new(),
            province_lines: Vec::new(),
            province_line_batches: Vec::new(),
            styles: Styles {
                bg: JsValue::from_str("#0f244a"),
                sel_fill: JsValue::from_str("#00FFAA"),
                sel_stroke: JsValue::from_str("#34d399"),
                stroke: JsValue::from_str("rgba(255, 255, 255, 0.75)"),
                province_stroke: JsValue::from_str("rgba(255, 255, 255, 0.55)"),
                white: JsValue::from_str("white"),
                capital_text: JsValue::from_str("#FFE600"),
                city_text: JsValue::from_str("#CBD5E1"),
                flag_bg: JsValue::from_str("#0f172a"),
                flag_text: JsValue::from_str("#fbbf24"),
                label_outline: JsValue::from_str("rgba(0, 0, 0, 0.90)"),
                owned_city_text: JsValue::from_str("#00C853"),
            },
            selected_country_iso: None,
            selected_lower: None,
            horizontal_wrap: false,
            is_panning: false,
            active_pointer_id: None,
            touch_points: HashMap::new(),
            pinch_distance: None,
            last_mouse_x: 0.0,
            last_mouse_y: 0.0,
            target_offset_x: 0.0,
            target_offset_y: 0.0,
            target_scale: 1.0,
            dirty: true,
            last_frame_ms: None,
            zoom_preview_until_ms: 0.0,
            frame_counter: 0,
            flags_ready: 0,
            override_beats_selected: false,
            // MAPPERF-TEMP
            perf_labels_drawn: 0,
            perf_polys_drawn: 0,
            perf_render_time_ms: 0.0,
        }
    }

    /// Parse GeoJSON, proyeksikan titik, dan bangun indeks batas provinsi.
    pub fn set_provinces_data(&mut self, geojson_str: &str) {
        self.province_lines.clear();
        self.append_provinces_data_chunk(geojson_str);
        self.finish_provinces_data();
    }

    pub fn append_provinces_data_chunk(&mut self, geojson_str: &str) {
        let Ok(GeoJson::FeatureCollection(fc)) = geojson_str.parse::<GeoJson>() else {
            web_sys::console::error_1(&"Could not parse a province-boundary data chunk.".into());
            return;
        };
        let (w, h) = (self.width, self.height);
        let proj = |c: &[f64]| -> (f64, f64) { project_coordinate(w, h, c[0], c[1]) };
        let mut push_line = |raw: &[Vec<f64>]| {
            let pts: Vec<(f64, f64)> = raw
                .iter()
                .filter(|p| p.len() >= 2)
                .map(|p| proj(p))
                .collect();
            if pts.len() < 2 {
                return;
            }
            let mut bbox = bbox_empty();
            for &(x, y) in &pts {
                bbox[0] = bbox[0].min(x);
                bbox[1] = bbox[1].min(y);
                bbox[2] = bbox[2].max(x);
                bbox[3] = bbox[3].max(y);
            }
            let coarse = build_line_path(&pts, 0.25);
            self.province_lines.push(ProvLine {
                pts,
                bbox,
                coarse,
                fine: RefCell::new(None),
            });
        };
        for feat in fc.features {
            let Some(geom) = feat.geometry else {
                continue;
            };
            match geom.value {
                Value::LineString(line) => push_line(&line),
                Value::MultiLineString(ls) => {
                    for line in ls {
                        push_line(&line);
                    }
                }
                _ => {}
            }
        }
    }

    pub fn finish_provinces_data(&mut self) {
        self.rebuild_province_line_batches();
        self.dirty = true;
    }

    pub fn clear_provinces_data(&mut self) {
        self.province_lines.clear();
        self.province_line_batches.clear();
        self.dirty = true;
    }

    fn rebuild_province_line_batches(&mut self) {
        const GRID_COLUMNS: usize = 72;
        const GRID_ROWS: usize = 36;
        let mut batches: Vec<Vec<usize>> = vec![Vec::new(); GRID_COLUMNS * GRID_ROWS];
        let mut batch_bounds = vec![bbox_empty(); GRID_COLUMNS * GRID_ROWS];

        for (line_index, line) in self.province_lines.iter().enumerate() {
            let batch_index = province_line_batch_index(
                &line.bbox,
                self.width,
                self.height,
                GRID_COLUMNS,
                GRID_ROWS,
            );
            batches[batch_index].push(line_index);
            let bounds = &mut batch_bounds[batch_index];
            bounds[0] = bounds[0].min(line.bbox[0]);
            bounds[1] = bounds[1].min(line.bbox[1]);
            bounds[2] = bounds[2].max(line.bbox[2]);
            bounds[3] = bounds[3].max(line.bbox[3]);
        }

        self.province_line_batches = batches
            .into_iter()
            .zip(batch_bounds)
            .filter_map(|(line_indices, bbox)| {
                if line_indices.is_empty() {
                    return None;
                }

                let coarse = Path2d::new().ok();
                if let Some(path) = coarse.as_ref() {
                    for &line_index in &line_indices {
                        if let Some(line_path) = self.province_lines[line_index].path(true) {
                            path.add_path(&line_path);
                        }
                    }
                } else {
                    web_sys::console::error_1(
                        &"Could not create cached province-boundary path; using individual paths."
                            .into(),
                    );
                }

                Some(ProvinceLineBatch {
                    bbox,
                    line_indices,
                    coarse,
                    fine: RefCell::new(None),
                })
            })
            .collect();
    }

    pub fn set_data(&mut self, geojson_str: &str) {
        let Ok(GeoJson::FeatureCollection(fc)) = geojson_str.parse::<GeoJson>() else {
            return;
        };
        let (w, h) = (self.width, self.height);
        let proj = |c: &Vec<f64>| -> (f64, f64) { project_coordinate(w, h, c[0], c[1]) };
        let build_poly = |poly: &Vec<Vec<Vec<f64>>>, fbox: &mut [f64; 4]| -> Vec<Ring> {
            let mut rings = Vec::new();
            for ring in poly {
                if ring.len() < 2 {
                    continue;
                }
                let mut bbox = bbox_empty();
                let pts: Vec<(f64, f64)> = ring
                    .iter()
                    .filter(|c| c.len() >= 2)
                    .map(|c| {
                        let p = proj(c);
                        bbox[0] = bbox[0].min(p.0);
                        bbox[1] = bbox[1].min(p.1);
                        bbox[2] = bbox[2].max(p.0);
                        bbox[3] = bbox[3].max(p.1);
                        p
                    })
                    .collect();
                if pts.len() < 2 {
                    continue;
                }
                fbox[0] = fbox[0].min(bbox[0]);
                fbox[1] = fbox[1].min(bbox[1]);
                fbox[2] = fbox[2].max(bbox[2]);
                fbox[3] = fbox[3].max(bbox[3]);
                rings.push(Ring { pts, bbox });
            }
            rings
        };

        let mut out = Vec::with_capacity(fc.features.len());
        let mut path_cache_failed = false;
        for feature in &fc.features {
            let props = feature.properties.as_ref();
            let continent = props
                .and_then(|p| p.get("CONTINENT"))
                .and_then(|v| v.as_str())
                .unwrap_or("Unknown");
            let iso = normalize_feature_iso(
                props
                    .and_then(|p| p.get("ISO_A2"))
                    .and_then(|v| v.as_str())
                    .unwrap_or(""),
                props
                    .and_then(|p| p.get("ISO_A2_EH"))
                    .and_then(|v| v.as_str())
                    .unwrap_or(""),
            );
            let admin = props
                .and_then(|p| p.get("ADMIN"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase();
            let sovereign = props
                .and_then(|p| p.get("SOVEREIGNT"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_lowercase();
            let mut fbox = bbox_empty();
            let mut polys = Vec::new();
            if let Some(ref g) = feature.geometry {
                match &g.value {
                    Value::Polygon(p) => polys.push(build_poly(p, &mut fbox)),
                    Value::MultiPolygon(m) => {
                        for p in m {
                            polys.push(build_poly(p, &mut fbox));
                        }
                    }
                    _ => {}
                }
            }
            // Bangun geometri overview yang ringan; detail lebih tinggi dibuat saat peta diperbesar.
            let overview_path = build_cached_path(&polys, 0.18);
            path_cache_failed |= overview_path.is_none();
            let paths = RefCell::new([overview_path, None, None]);
            out.push(CachedFeature {
                polys,
                bbox: fbox,
                paths,
                iso,
                admin,
                sovereign,
                fill: JsValue::from_str(continent_color(continent)),
                override_fill: None,
            });
        }
        if path_cache_failed {
            web_sys::console::error_1(
                &"Some map paths could not be cached; using geometry fallback for those features."
                    .into(),
            );
        }
        // Buat urutan prioritas klik berdasarkan luas bbox (terkecil dulu).
        // Hal ini sangat penting untuk enclave & microstates (seperti Vatikan & San Marino di dalam Italia,
        // Lesotho di dalam Afrika Selatan, Monako di Prancis) agar saat diklik, negara kecil yang ada di dalam
        // selalu terdeteksi lebih dulu sebelum poligon negara besar di luarnya!
        // PENTING: self.features HARUS TETAP dalam urutan GeoJSON asli agar sinkron dengan set_feature_colors di JS!
        let mut click_order: Vec<usize> = (0..out.len()).collect();
        click_order.sort_by(|&i, &j| {
            let a = &out[i];
            let b = &out[j];
            let area_a = (a.bbox[2] - a.bbox[0]) * (a.bbox[3] - a.bbox[1]);
            let area_b = (b.bbox[2] - b.bbox[0]) * (b.bbox[3] - b.bbox[1]);
            area_a
                .partial_cmp(&area_b)
                .unwrap_or(std::cmp::Ordering::Equal)
        });
        self.feature_click_order = click_order;
        self.features = out;
        self.rebuild_feature_grid();
        self.rebuild_draw_batches();
        self.dirty = true;
    }

    fn rebuild_draw_batches(&mut self) {
        let mut fill_batches: Vec<FillBatch> = Vec::new();
        let outline_path = Path2d::new().ok();
        let mut cache_complete = outline_path.is_some();

        for feature in &self.features {
            let style = feature.override_fill.as_ref().unwrap_or(&feature.fill);
            let Some(path) = feature.get_path(0) else {
                cache_complete = false;
                continue;
            };
            if let Some(style_key) = style.as_string() {
                if let Some(batch) = fill_batches
                    .iter_mut()
                    .find(|batch| batch.style.as_string().as_deref() == Some(style_key.as_str()))
                {
                    batch.path.add_path(&path);
                } else {
                    match Path2d::new() {
                        Ok(batch_path) => {
                            batch_path.add_path(&path);
                            fill_batches.push(FillBatch {
                                style: style.clone(),
                                path: batch_path,
                            });
                        }
                        Err(_) => cache_complete = false,
                    }
                }
            } else {
                cache_complete = false;
            }
            if let Some(outline_path) = &outline_path {
                outline_path.add_path(&path);
            }
        }
        self.cached_fill_batches = fill_batches;
        self.cached_outline_path = outline_path;
        self.rebuild_selected_overlay();
        self.cached_batches_ready = cache_complete;
        self.cached_map_canvas = None;
        self.cached_border_canvas = None;
        if !cache_complete {
            web_sys::console::error_1(
                &"Map draw-batch cache could not be completed; using per-feature rendering.".into(),
            );
            return;
        }

        let cached_canvas = web_sys::window()
            .and_then(|window| window.document())
            .and_then(|document| document.create_element("canvas").ok())
            .and_then(|element| element.dyn_into::<HtmlCanvasElement>().ok());
        let Some(canvas) = cached_canvas else {
            web_sys::console::error_1(
                &"Could not create map raster cache; using vector rendering.".into(),
            );
            return;
        };
        let raster_scale = if self.is_mobile { 1.0 } else { 2.0 };
        canvas.set_width((self.width * raster_scale) as u32);
        canvas.set_height((self.height * raster_scale) as u32);
        let cached_context = canvas
            .get_context("2d")
            .ok()
            .flatten()
            .and_then(|context| context.dyn_into::<CanvasRenderingContext2d>().ok());
        let Some(context) = cached_context else {
            web_sys::console::error_1(
                &"Could not create map raster context; using vector rendering.".into(),
            );
            return;
        };
        let _ = context.set_transform(raster_scale, 0.0, 0.0, raster_scale, 0.0, 0.0);

        for batch in &self.cached_fill_batches {
            context.set_fill_style(&batch.style);
            context.fill_with_path_2d(&batch.path);
        }
        self.cached_map_canvas = Some(canvas);
        self.cached_fill_batches.clear();
        self.cached_batches_ready = false;

        let Some(outline_path) = self.cached_outline_path.as_ref() else {
            return;
        };
        let border_canvas = web_sys::window()
            .and_then(|window| window.document())
            .and_then(|document| document.create_element("canvas").ok())
            .and_then(|element| element.dyn_into::<HtmlCanvasElement>().ok());
        let Some(border_canvas) = border_canvas else {
            web_sys::console::error_1(
                &"Could not create cached country-border canvas; using vector borders.".into(),
            );
            return;
        };
        border_canvas.set_width(self.width as u32);
        border_canvas.set_height(self.height as u32);
        let border_context = border_canvas
            .get_context("2d")
            .ok()
            .flatten()
            .and_then(|context| context.dyn_into::<CanvasRenderingContext2d>().ok());
        let Some(border_context) = border_context else {
            web_sys::console::error_1(
                &"Could not create cached country-border context; using vector borders.".into(),
            );
            return;
        };
        border_context.set_line_join("round");
        border_context.set_line_cap("round");
        border_context.set_stroke_style(&self.styles.stroke);
        border_context.set_line_width(0.85);
        border_context.stroke_with_path(outline_path);
        self.cached_border_canvas = Some(border_canvas);
    }

    fn rebuild_selected_overlay(&mut self) {
        let selected_path = Path2d::new().ok();
        let mut selected_fill = None;
        if let (Some(iso), Some(path)) = (self.selected_lower.as_deref(), selected_path.as_ref()) {
            if let Some(feature) = self.features.iter().find(|feature| feature.iso == iso) {
                if let Some(feature_path) = feature.get_path(1) {
                    path.add_path(&feature_path);
                    selected_fill = Some(
                        if self.override_beats_selected {
                            feature
                                .override_fill
                                .as_ref()
                                .unwrap_or(&self.styles.sel_fill)
                        } else {
                            &self.styles.sel_fill
                        }
                        .clone(),
                    );
                }
            }
        }
        self.cached_selected_path = selected_path;
        self.cached_selected_fill = selected_fill;
    }

    fn rebuild_feature_grid(&mut self) {
        const GRID_COLUMNS: usize = 36;
        const GRID_ROWS: usize = 18;
        self.feature_grid = vec![Vec::new(); GRID_COLUMNS * GRID_ROWS];
        self.feature_query_marks = vec![0; self.features.len()];

        for (feature_index, feature) in self.features.iter().enumerate() {
            let bbox = feature.bbox;
            if bbox[0] > bbox[2] || bbox[1] > bbox[3] {
                continue;
            }
            let min_x = ((bbox[0] / self.width * GRID_COLUMNS as f64).floor() as isize)
                .clamp(0, GRID_COLUMNS as isize - 1) as usize;
            let max_x = (((bbox[2].min(self.width - f64::EPSILON)) / self.width
                * GRID_COLUMNS as f64)
                .floor() as isize)
                .clamp(0, GRID_COLUMNS as isize - 1) as usize;
            let min_y = ((bbox[1] / self.height * GRID_ROWS as f64).floor() as isize)
                .clamp(0, GRID_ROWS as isize - 1) as usize;
            let max_y = (((bbox[3].min(self.height - f64::EPSILON)) / self.height
                * GRID_ROWS as f64)
                .floor() as isize)
                .clamp(0, GRID_ROWS as isize - 1) as usize;

            for y in min_y..=max_y {
                for x in min_x..=max_x {
                    self.feature_grid[y * GRID_COLUMNS + x].push(feature_index);
                }
            }
        }
    }

    fn query_visible_features(
        &mut self,
        x0: f64,
        y0: f64,
        x1: f64,
        y1: f64,
        visible: &mut Vec<usize>,
    ) {
        const GRID_COLUMNS: usize = 36;
        const GRID_ROWS: usize = 18;
        let min_x = ((x0.max(0.0) / self.width * GRID_COLUMNS as f64).floor() as isize)
            .clamp(0, GRID_COLUMNS as isize - 1) as usize;
        let max_x = (((x1.min(self.width - f64::EPSILON)) / self.width * GRID_COLUMNS as f64)
            .floor() as isize)
            .clamp(0, GRID_COLUMNS as isize - 1) as usize;
        let min_y = ((y0.max(0.0) / self.height * GRID_ROWS as f64).floor() as isize)
            .clamp(0, GRID_ROWS as isize - 1) as usize;
        let max_y = (((y1.min(self.height - f64::EPSILON)) / self.height * GRID_ROWS as f64).floor()
            as isize)
            .clamp(0, GRID_ROWS as isize - 1) as usize;

        if x0 > self.width
            || x1 < 0.0
            || y0 > self.height
            || y1 < 0.0
            || min_x > max_x
            || min_y > max_y
        {
            return;
        }

        self.feature_query_generation = self.feature_query_generation.wrapping_add(1);
        if self.feature_query_generation == 0 {
            self.feature_query_marks.fill(0);
            self.feature_query_generation = 1;
        }
        let generation = self.feature_query_generation;
        let (feature_grid, features, marks) = (
            &self.feature_grid,
            &self.features,
            &mut self.feature_query_marks,
        );
        for y in min_y..=max_y {
            for x in min_x..=max_x {
                for &index in &feature_grid[y * GRID_COLUMNS + x] {
                    if marks[index] == generation {
                        continue;
                    }
                    marks[index] = generation;
                    if bbox_hits(&features[index].bbox, x0, y0, x1, y1) {
                        visible.push(index);
                    }
                }
            }
        }
    }

    /// Warna override per feature (indeks sama dengan urutan GeoJSON). null/undefined = tanpa override.
    pub fn set_feature_colors(&mut self, colors: Vec<JsValue>, beat_selected: bool) {
        let mut changed = self.override_beats_selected != beat_selected;
        for (f, c) in self.features.iter_mut().zip(colors.into_iter()) {
            let next_fill = if c.as_string().is_some() {
                Some(c)
            } else {
                None
            };
            let current_color = f.override_fill.as_ref().and_then(JsValue::as_string);
            let next_color = next_fill.as_ref().and_then(JsValue::as_string);
            if current_color != next_color {
                f.override_fill = next_fill;
                changed = true;
            }
        }
        if !changed {
            return;
        }
        self.override_beats_selected = beat_selected;
        self.rebuild_draw_batches();
        self.dirty = true;
    }

    pub fn set_countries(&mut self, countries: Vec<JsValue>) {
        self.countries = countries
            .into_iter()
            .filter_map(|js| {
                let c = serde_wasm_bindgen::from_value::<CountryData>(js.clone()).ok()?;
                Some(CachedCountry {
                    iso: c.iso.to_lowercase(),
                    lat: c.latitude,
                    lng: c.longitude,
                    raw: js,
                })
            })
            .collect();
    }

    pub fn set_capitals(&mut self, capitals: Vec<JsValue>) {
        let mut parsed: Vec<CapitalData> = Vec::new();
        for js in &capitals {
            if let Ok(c) = serde_wasm_bindgen::from_value::<CapitalData>(js.clone()) {
                parsed.push(c);
            }
        }

        if let Some(document) = web_sys::window().and_then(|window| window.document()) {
            for capital in &parsed {
                let flag_isos = [capital.iso.rsplit('-').next().unwrap_or(&capital.iso)];
                for iso in flag_isos {
                    let iso = iso.to_lowercase();
                    if iso.len() != 2
                        || self
                            .capital_flags
                            .iter()
                            .any(|(loaded_iso, _)| loaded_iso == &iso)
                    {
                        continue;
                    }
                    if let Ok(element) = document.create_element("img") {
                        if let Ok(image) = element.dyn_into::<HtmlImageElement>() {
                            image.set_cross_origin(Some("anonymous"));
                            image.set_src(&format!("https://flagcdn.com/w20/{iso}.png"));
                            self.capital_flags.push((iso, image));
                        }
                    }
                }
            }
        }

        self.capitals = parsed
            .into_iter()
            .map(|c| {
                let (x, y) = project_coordinate(self.width, self.height, c.lng, c.lat);
                let flag_iso = c.iso.rsplit('-').next().unwrap_or(&c.iso).to_string();
                let flag_idx = self
                    .capital_flags
                    .iter()
                    .position(|(i, _)| i == &flag_iso.to_lowercase());
                let is_capital = c
                    .is_capital
                    .unwrap_or_else(|| !c.is_major_city.unwrap_or(false));
                let country_iso = c
                    .country_iso
                    .as_deref()
                    .unwrap_or(&c.iso)
                    .rsplit('-')
                    .next()
                    .unwrap_or(&c.iso)
                    .to_lowercase();
                CachedCapital {
                    name: c.capital,
                    city_id: c.city_id.unwrap_or_default(),
                    x,
                    y,
                    country_iso,
                    owner_country: c.owner_country,
                    flag_iso,
                    flag_idx,
                    is_capital,
                }
            })
            .collect();
        self.cached_capital_labels.clear();
        self.cached_capital_labels_scale = f64::NAN;
        self.flags_ready = self
            .capital_flags
            .iter()
            .filter(|(_, image)| image.complete() && image.natural_width() > 0)
            .count();
        self.rebuild_capitals_canvas();
        self.dirty = true;
    }

    pub fn set_city_ownership(&mut self, cities: Vec<JsValue>) {
        let mut ownership = Vec::with_capacity(cities.len());
        for value in cities {
            let city = match serde_wasm_bindgen::from_value::<CityOwnershipData>(value) {
                Ok(city) => city,
                Err(error) => {
                    web_sys::console::error_2(
                        &"Invalid city ownership data; map ownership was not updated.".into(),
                        &JsValue::from_str(&error.to_string()),
                    );
                    return;
                }
            };
            if city.city_id.is_empty()
                || city.country_iso.is_empty()
                || city.city_name.is_empty()
                || city.owner_country.is_empty()
                || city.owner_color.is_empty()
                || !city.lat.is_finite()
                || !city.lng.is_finite()
            {
                web_sys::console::error_1(
                    &"Invalid city ownership coordinates or identifiers; map ownership was not updated.".into(),
                );
                return;
            }

            const CITY_REGION_RADIUS_DEGREES: f64 = 0.65;
            let latitude = city.lat.clamp(-90.0, 90.0);
            let longitude = city.lng.clamp(-180.0, 180.0);
            let longitude_scale = latitude.to_radians().cos().abs().max(0.25);
            let projection = map_viewport(self.width, self.height);
            let source_cells = if city.cells.iter().any(|ring| ring.len() >= 3) {
                city.cells
            } else if city.cell.len() >= 3 {
                vec![city.cell]
            } else {
                Vec::new()
            };
            let cells: Vec<Vec<(f64, f64)>> = source_cells
                .into_iter()
                .filter(|ring| ring.len() >= 3)
                .map(|ring| {
                    ring.iter()
                        .map(|p| {
                            project_coordinate(
                                self.width,
                                self.height,
                                p[0].clamp(-180.0, 180.0),
                                p[1].clamp(-90.0, 90.0),
                            )
                        })
                        .collect()
                })
                .collect();
            let (city_x, city_y) = project_coordinate(self.width, self.height, longitude, latitude);
            let (extent_x, extent_y) = if cells.is_empty() {
                (
                    projection.width * CITY_REGION_RADIUS_DEGREES / longitude_scale / 360.0,
                    projection.height * CITY_REGION_RADIUS_DEGREES / 180.0,
                )
            } else {
                cells
                    .iter()
                    .flatten()
                    .fold((1.0_f64, 1.0_f64), |extent, p| {
                        (
                            extent.0.max((p.0 - city_x).abs()),
                            extent.1.max((p.1 - city_y).abs()),
                        )
                    })
            };
            let is_transparent = matches!(
                city.owner_color.as_str(),
                "transparent" | "rgba(0, 0, 0, 0)" | "none"
            );
            let path = if !is_transparent && !cells.is_empty() {
                Path2d::new().ok().map(|p| {
                    for ring in &cells {
                        p.move_to(ring[0].0, ring[0].1);
                        for pt in &ring[1..] {
                            p.line_to(pt.0, pt.1);
                        }
                        p.close_path();
                    }
                    p
                })
            } else {
                None
            };
            ownership.push(CachedCityOwnership {
                cells,
                city_id: city.city_id,
                country_iso: city.country_iso.to_lowercase(),
                city_name: city.city_name,
                owner_country: city.owner_country,
                x: city_x,
                y: city_y,
                radius_x: extent_x,
                radius_y: extent_y,
                color: JsValue::from_str(&city.owner_color),
                is_transparent,
                path,
            });
        }

        let mut ownership_by_iso: HashMap<String, Vec<usize>> = HashMap::new();
        for (index, city) in ownership.iter().enumerate() {
            ownership_by_iso
                .entry(city.country_iso.clone())
                .or_default()
                .push(index);
        }
        self.city_ownership = ownership;
        self.city_ownership_by_iso = ownership_by_iso;
        self.dirty = true;
    }

    fn rebuild_capitals_canvas(&mut self) {
        const BLEED: f64 = 8.0;
        let cached_canvas = web_sys::window()
            .and_then(|window| window.document())
            .and_then(|document| document.create_element("canvas").ok())
            .and_then(|element| element.dyn_into::<HtmlCanvasElement>().ok());
        let Some(canvas) = cached_canvas else {
            web_sys::console::error_1(
                &"Could not create capital-flags raster cache; using per-flag rendering.".into(),
            );
            self.cached_capitals_canvas = None;
            return;
        };
        canvas.set_width((self.width + BLEED * 2.0) as u32);
        canvas.set_height((self.height + BLEED * 2.0) as u32);
        let cached_context = canvas
            .get_context("2d")
            .ok()
            .flatten()
            .and_then(|context| context.dyn_into::<CanvasRenderingContext2d>().ok());
        let Some(context) = cached_context else {
            web_sys::console::error_1(
                &"Could not create capital-flags raster context; using per-flag rendering.".into(),
            );
            self.cached_capitals_canvas = None;
            return;
        };
        let _ = context.set_transform(1.0, 0.0, 0.0, 1.0, BLEED, BLEED);
        for capital in &self.capitals {
            if !capital.is_capital {
                continue;
            }
            let image = capital
                .flag_idx
                .and_then(|index| self.capital_flags.get(index))
                .map(|(_, image)| image);
            Self::draw_capital_flag_on_context(
                &context,
                &self.styles,
                image,
                &capital.flag_iso,
                capital.x,
                capital.y,
                1.0,
                false,
            );
        }
        self.cached_capitals_canvas = Some(canvas);
    }

    pub fn handle_wheel(&mut self, delta_y: f64, mouse_x: f64, mouse_y: f64) {
        let factor = wheel_zoom_factor(delta_y, self.is_mobile);
        self.zoom_at(factor, mouse_x, mouse_y);
    }

    fn zoom_at(&mut self, factor: f64, mouse_x: f64, mouse_y: f64) {
        if !factor.is_finite() || factor <= 0.0 {
            return;
        }
        let new_scale = (self.scale * factor).clamp(1.0, MAX_MAP_SCALE);
        let actual_factor = new_scale / self.scale;
        self.offset_x = mouse_x - (mouse_x - self.offset_x) * actual_factor;
        self.offset_y = mouse_y - (mouse_y - self.offset_y) * actual_factor;
        self.scale = new_scale;
        self.target_scale = new_scale;
        self.target_offset_x = self.offset_x;
        self.target_offset_y = self.offset_y;
        self.apply_clamping();
        let now_ms = web_sys::window()
            .and_then(|window| window.performance())
            .map(|performance| performance.now())
            .unwrap_or(0.0);
        self.zoom_preview_until_ms = now_ms + 150.0;
        self.dirty = true;
    }

    pub fn pan_by(&mut self, delta_x: f64, delta_y: f64) {
        if !delta_x.is_finite() || !delta_y.is_finite() {
            return;
        }
        self.is_panning = true;
        self.offset_x += delta_x;
        self.offset_y += delta_y;
        self.target_offset_x = self.offset_x;
        self.target_offset_y = self.offset_y;
        self.target_scale = self.scale;
        self.apply_clamping();
        self.dirty = true;
    }

    pub fn handle_touch_down(&mut self, pointer_id: i32, x: f64, y: f64) {
        self.touch_points.insert(pointer_id, (x, y));
        if self.touch_points.len() == 1 {
            self.handle_mouse_down(x, y, pointer_id);
        } else if self.touch_points.len() == 2 {
            self.is_panning = false;
            self.active_pointer_id = None;
            self.pinch_distance = Self::touch_distance(&self.touch_points);
        }
    }

    pub fn handle_touch_move(&mut self, pointer_id: i32, x: f64, y: f64) {
        if !self.touch_points.contains_key(&pointer_id) {
            return;
        }
        self.touch_points.insert(pointer_id, (x, y));
        if self.touch_points.len() == 1 {
            self.handle_mouse_move(x, y, 1, pointer_id);
            return;
        }
        let Some(distance) = Self::touch_distance(&self.touch_points) else {
            return;
        };
        if let Some(previous) = self.pinch_distance.replace(distance) {
            let center = Self::touch_center(&self.touch_points);
            self.zoom_at(distance / previous, center.0, center.1);
        }
    }

    pub fn handle_touch_up(&mut self, pointer_id: i32) {
        self.touch_points.remove(&pointer_id);
        self.pinch_distance = Self::touch_distance(&self.touch_points);
        if self.touch_points.is_empty() {
            self.handle_mouse_up();
        } else if self.touch_points.len() == 1 {
            let (&remaining_id, &(x, y)) = self.touch_points.iter().next().unwrap();
            self.handle_mouse_down(x, y, remaining_id);
        }
    }

    fn touch_distance(points: &HashMap<i32, (f64, f64)>) -> Option<f64> {
        let mut points = points.values();
        let first = points.next()?;
        let second = points.next()?;
        Some(
            ((first.0 - second.0).powi(2) + (first.1 - second.1).powi(2))
                .sqrt()
                .max(1.0),
        )
    }

    fn touch_center(points: &HashMap<i32, (f64, f64)>) -> (f64, f64) {
        let mut points = points.values();
        let first = points.next().unwrap();
        let second = points.next().unwrap();
        ((first.0 + second.0) * 0.5, (first.1 + second.1) * 0.5)
    }

    pub fn handle_mouse_down(&mut self, x: f64, y: f64, pointer_id: i32) {
        self.is_panning = true;
        self.active_pointer_id = Some(pointer_id);
        self.last_mouse_x = x;
        self.last_mouse_y = y;
    }

    pub fn handle_mouse_move(&mut self, x: f64, y: f64, buttons: u16, pointer_id: i32) {
        if self.active_pointer_id != Some(pointer_id) {
            return;
        }

        if buttons == 0 {
            self.handle_mouse_up();
            return;
        }

        if self.is_panning {
            self.offset_x += x - self.last_mouse_x;
            self.offset_y += y - self.last_mouse_y;
            self.last_mouse_x = x;
            self.last_mouse_y = y;

            // Sync targets immediately to stop any active lerping
            self.target_offset_x = self.offset_x;
            self.target_offset_y = self.offset_y;
            self.target_scale = self.scale;

            self.apply_clamping();
            self.dirty = true;
        }
    }

    pub fn handle_mouse_up(&mut self) {
        if self.is_panning {
            self.dirty = true;
        }
        self.is_panning = false;
        self.active_pointer_id = None;
    }

    pub fn set_selected_country(&mut self, iso: Option<String>, should_center: bool) {
        self.selected_lower = iso.as_ref().map(|s| s.to_lowercase());
        self.selected_country_iso = iso;
        self.rebuild_selected_overlay();
        self.dirty = true;

        if let Some(iso_val) = self.selected_lower.clone() {
            if should_center {
                let found = self
                    .countries
                    .iter()
                    .find(|c| c.iso == iso_val)
                    .and_then(|c| c.lat.zip(c.lng));
                if let Some((lat, lng)) = found {
                    let (px, py) = self.project(lng, lat);

                    let new_scale = 4.0f64.max(self.scale);
                    self.target_scale = new_scale;

                    let map_width = map_viewport(self.width, self.height).width;
                    let world_width = map_width * new_scale;
                    let world_copy = if self.horizontal_wrap {
                        ((self.width / 2.0 - self.offset_x - px * new_scale) / world_width).round()
                    } else {
                        0.0
                    };
                    self.target_offset_x =
                        (self.width / 2.0) - ((px + world_copy * map_width) * new_scale);
                    self.target_offset_y = (self.height / 2.0) - (py * new_scale);
                }
            }
        }
    }

    // MAPPERF-TEMP
    pub fn get_perf_stats(&self) -> JsValue {
        let stats = serde_json::json!({
            "labelsDrawn": self.perf_labels_drawn,
            "polysDrawn": self.perf_polys_drawn,
            "renderTimeMs": self.perf_render_time_ms,
            "scale": self.scale,
            "offsetX": self.offset_x,
            "offsetY": self.offset_y,
            "dirty": self.dirty,
            "isPanning": self.is_panning
        });
        serde_wasm_bindgen::to_value(&stats).unwrap_or(JsValue::NULL)
    }

    pub fn get_menu_options(&self) -> JsValue {
        let options = vec!["Mulai Simulasi", "Lanjutkan", "Pengaturan", "Keluar"];
        serde_wasm_bindgen::to_value(&options).unwrap()
    }

    pub fn set_show_province_borders(&mut self, show: bool) {
        if self.show_province_borders != show {
            self.show_province_borders = show;
            self.dirty = true;
        }
    }

    pub fn set_horizontal_wrap(&mut self, enabled: bool) {
        self.horizontal_wrap = enabled;
        self.apply_clamping();
        self.dirty = true;
    }

    fn apply_clamping(&mut self) {
        let map = map_viewport(self.width, self.height);
        if self.scale <= 1.0 {
            if !self.horizontal_wrap {
                self.offset_x = 0.0;
            }
            self.offset_y = 0.0;
        } else {
            if !self.horizontal_wrap {
                let min_x = self.width - (map.left + map.width) * self.scale;
                let max_x = -map.left * self.scale;
                self.offset_x = self.offset_x.clamp(min_x, max_x);
            }
            let min_y = self.height - (map.top + map.height) * self.scale;
            let max_y = -map.top * self.scale;
            self.offset_y = self.offset_y.clamp(min_y, max_y);
        }
    }

    /// Mengembalikan true jika kamera bergerak (butuh render ulang).
    fn update_camera(&mut self, frame_delta_ms: f64) -> bool {
        let ds = self.target_scale - self.scale;
        let dx = self.target_offset_x - self.offset_x;
        let dy = self.target_offset_y - self.offset_y;
        if ds == 0.0 && dx == 0.0 && dy == 0.0 {
            return false;
        }

        if ds.abs() < 0.001 && dx.abs() < 0.2 && dy.abs() < 0.2 {
            // Snap: hentikan lerp agar loop bisa idle
            self.scale = self.target_scale;
            self.offset_x = self.target_offset_x;
            self.offset_y = self.target_offset_y;
            self.apply_clamping();
            self.target_offset_x = self.offset_x;
            self.target_offset_y = self.offset_y;
            return true;
        }

        let lerp_factor = 1.0 - 0.9_f64.powf(frame_delta_ms / (1000.0 / 60.0));
        self.scale += ds * lerp_factor;
        self.offset_x += dx * lerp_factor;
        self.offset_y += dy * lerp_factor;
        self.apply_clamping();
        true
    }

    pub fn tick(&mut self, now_ms: f64) {
        let frame_delta_ms = self
            .last_frame_ms
            .replace(now_ms)
            .map(|previous_frame_ms| (now_ms - previous_frame_ms).max(0.0))
            .unwrap_or(1000.0 / 60.0);
        let zooming = is_zoom_interaction_active(now_ms, self.zoom_preview_until_ms);
        if self.zoom_preview_until_ms > 0.0 && !zooming {
            self.zoom_preview_until_ms = 0.0;
            self.dirty = true;
        }
        self.render_at(frame_delta_ms, zooming);
    }

    pub fn render(&mut self) {
        self.render_at(1000.0 / 60.0, false);
    }

    fn render_at(&mut self, frame_delta_ms: f64, zooming: bool) {
        // MAPPERF-TEMP
        let t0 = web_sys::window()
            .and_then(|w| w.performance())
            .map(|p| p.now())
            .unwrap_or(0.0);
        self.perf_labels_drawn = 0;
        self.perf_polys_drawn = 0;
        let animating = self.update_camera(frame_delta_ms);
        // Pertahankan geometri menengah selama zoom agar wilayah kompleks tidak
        // hilang pada path overview; detail penuh tetap ditunda sampai zoom selesai.
        let detail_level = render_detail_level(self.scale, zooming);

        // Rebuild cache bendera sekali setelah semua image selesai, bukan untuk
        // setiap batch image yang selesai dimuat.
        self.frame_counter = self.frame_counter.wrapping_add(1);
        if self.frame_counter % 20 == 0 {
            let all_flags_settled = self.capital_flags.iter().all(|(_, image)| image.complete());
            if all_flags_settled {
                let ready = self
                    .capital_flags
                    .iter()
                    .filter(|(_, image)| image.natural_width() > 0)
                    .count();
                if ready != self.flags_ready && !self.is_panning {
                    self.flags_ready = ready;
                    self.rebuild_capitals_canvas();
                    self.dirty = true;
                }
            }
        }

        if !self.dirty && !animating {
            return; // Idle: tidak ada yang digambar
        }
        self.dirty = false;

        let _ = self.ctx.set_transform(1.0, 0.0, 0.0, 1.0, 0.0, 0.0);
        self.ctx.set_line_join("bevel");
        self.ctx.set_line_cap("butt");
        self.ctx.set_fill_style(&self.styles.bg);
        self.ctx.fill_rect(0.0, 0.0, self.width, self.height);

        let map = map_viewport(self.width, self.height);
        let world_w = map.width * self.scale;
        let first_copy = if self.horizontal_wrap {
            ((-self.offset_x - map.left * self.scale) / world_w).floor() as i32
        } else {
            0
        };
        let last_copy = if self.horizontal_wrap {
            ((self.width - self.offset_x - map.left * self.scale) / world_w).ceil() as i32 - 1
        } else {
            0
        };

        let mut visible = std::mem::take(&mut self.visible_features);
        for world_copy in first_copy..=last_copy {
            let copy_offset_x = self.offset_x + world_copy as f64 * world_w;
            let _ = self.ctx.set_transform(
                self.scale,
                0.0,
                0.0,
                self.scale,
                copy_offset_x,
                self.offset_y,
            );

            // Viewport dalam koordinat dunia (viewport culling)
            let vx0 = -copy_offset_x / self.scale;
            let vx1 = (self.width - copy_offset_x) / self.scale;
            let vy0 = -self.offset_y / self.scale;
            let vy1 = (self.height - self.offset_y) / self.scale;

            visible.clear();
            self.query_visible_features(vx0, vy0, vx1, vy1, &mut visible);

            let sel = self.selected_lower.as_deref();
            let is_sel = |f: &CachedFeature| sel.map_or(false, |s| !f.iso.is_empty() && f.iso == s);
            // Raster cache hanya untuk overview zoom-out penuh (scale <= 1.25).
            // Di atas 1.25 selalu gunakan vector rendering agar peta tetap tajam (HD) tanpa burik.
            let use_raster_cache = self.scale <= 1.25;
            let use_global_batches =
                detail_level == 0 && visible.len() * 4 >= self.features.len() * 3;
            let mut drew_cached_map = false;
            let mut used_raster_cache = false;
            if use_raster_cache {
                if let Some(cached_canvas) = &self.cached_map_canvas {
                    match self.ctx.draw_image_with_html_canvas_element_and_dw_and_dh(
                        cached_canvas,
                        0.0,
                        0.0,
                        self.width,
                        self.height,
                    ) {
                        Ok(()) => {
                            self.perf_polys_drawn += self.features.len() as u32;
                            if let (Some(selected), Some(fill)) =
                                (&self.cached_selected_path, &self.cached_selected_fill)
                            {
                                self.ctx.set_fill_style(fill);
                                self.ctx.fill_with_path_2d(selected);
                            }
                            drew_cached_map = true;
                            used_raster_cache = true;
                        }
                        Err(error) => {
                            web_sys::console::error_2(
                                &"Could not draw map raster cache; using vector rendering.".into(),
                                &error,
                            );
                        }
                    }
                }
            }
            if use_global_batches && !drew_cached_map && self.cached_batches_ready {
                for batch in &self.cached_fill_batches {
                    self.ctx.set_fill_style(&batch.style);
                    self.ctx.fill_with_path_2d(&batch.path);
                }
                if let (Some(selected), Some(fill)) =
                    (&self.cached_selected_path, &self.cached_selected_fill)
                {
                    self.ctx.set_fill_style(fill);
                    self.ctx.fill_with_path_2d(selected);
                }
                self.ctx.set_stroke_style(&self.styles.stroke);
                self.ctx.set_line_width((0.85 / self.scale).clamp(0.2, 1.2));
                if let Some(outline) = &self.cached_outline_path {
                    self.ctx.stroke_with_path(outline);
                }
                if let Some(selected) = &self.cached_selected_path {
                    self.ctx.set_stroke_style(&self.styles.sel_stroke);
                    self.ctx.set_line_width((1.4 / self.scale).clamp(0.4, 2.0));
                    self.ctx.stroke_with_path(selected);
                }
                for &i in &visible {
                    let feature = &self.features[i];
                    if feature
                        .get_path_for_render(detail_level, self.is_panning)
                        .is_some()
                    {
                        continue;
                    }
                    let selected_feature = is_sel(feature);
                    let style = match (selected_feature, feature.override_fill.as_ref()) {
                        (true, Some(override_fill)) if self.override_beats_selected => {
                            override_fill
                        }
                        (true, _) => &self.styles.sel_fill,
                        (false, Some(override_fill)) => override_fill,
                        _ => &feature.fill,
                    };
                    self.ctx.set_fill_style(style);
                    self.ctx.begin_path();
                    self.trace_feature(feature, vx0, vy0, vx1, vy1);
                    self.ctx.fill();
                    self.ctx.set_stroke_style(if selected_feature {
                        &self.styles.sel_stroke
                    } else {
                        &self.styles.stroke
                    });
                    self.ctx.set_line_width(if selected_feature {
                        1.0 / self.scale
                    } else {
                        0.7 / self.scale
                    });
                    self.ctx.begin_path();
                    self.trace_feature(feature, vx0, vy0, vx1, vy1);
                    self.ctx.stroke();
                }
                drew_cached_map = true;
            }
            if !drew_cached_map {
                // Pass 1: Fill visible features
                let mut unselected_visible_paths = std::mem::take(&mut self.unselected_visible_paths);
                unselected_visible_paths.clear();
                let mut selected_path_to_draw = None;

                for &i in &visible {
                    let feature = &self.features[i];
                    let selected_feature = is_sel(feature);
                    let style = match (selected_feature, feature.override_fill.as_ref()) {
                        (true, Some(override_fill)) if self.override_beats_selected => {
                            override_fill
                        }
                        (true, _) => &self.styles.sel_fill,
                        (false, Some(override_fill)) => override_fill,
                        _ => &feature.fill,
                    };
                    if let Some(path) = feature.get_path_for_render(detail_level, self.is_panning) {
                        self.ctx.set_fill_style(style);
                        self.perf_polys_drawn += 1;
                        self.ctx.fill_with_path_2d(&path);
                        if selected_feature {
                            selected_path_to_draw = Some(path);
                        } else {
                            unselected_visible_paths.push(path);
                        }
                    } else {
                        self.ctx.set_fill_style(style);
                        self.ctx.begin_path();
                        self.trace_feature(feature, vx0, vy0, vx1, vy1);
                        self.ctx.fill();
                        self.ctx.set_stroke_style(if selected_feature {
                            &self.styles.sel_stroke
                        } else {
                            &self.styles.stroke
                        });
                        self.ctx.set_line_width(if selected_feature {
                            1.0 / self.scale
                        } else {
                            0.7 / self.scale
                        });
                        self.ctx.begin_path();
                        self.trace_feature(feature, vx0, vy0, vx1, vy1);
                        self.ctx.stroke();
                    }
                }

                // Pass 2: Stroke unselected visible features sekali set stroke style
                if !unselected_visible_paths.is_empty() {
                    self.ctx.set_stroke_style(&self.styles.stroke);
                    self.ctx.set_line_width((0.85 / self.scale).clamp(0.2, 1.2));
                    for path in &unselected_visible_paths {
                        self.ctx.stroke_with_path(path);
                    }
                }

                // Pass 3: Stroke selected feature
                if let Some(sel_path) = selected_path_to_draw {
                    self.ctx.set_stroke_style(&self.styles.sel_stroke);
                    self.ctx.set_line_width((1.4 / self.scale).clamp(0.4, 2.0));
                    self.ctx.stroke_with_path(&sel_path);
                }
                self.unselected_visible_paths = unselected_visible_paths;
            }

            for &feature_index in &visible {
                let feature = &self.features[feature_index];
                let Some(city_indices) = self.city_ownership_by_iso.get(&feature.iso) else {
                    continue;
                };
                let mut clipped = false;
                for &city_index in city_indices {
                    let city = &self.city_ownership[city_index];
                    if city.is_transparent
                        || city.cells.is_empty()
                        || city.x + city.radius_x < vx0
                        || city.x - city.radius_x > vx1
                        || city.y + city.radius_y < vy0
                        || city.y - city.radius_y > vy1
                    {
                        continue;
                    }
                    let Some(city_path) = &city.path else {
                        continue;
                    };
                    if !clipped {
                        let Some(country_path) = feature.get_path(detail_level) else {
                            break;
                        };
                        self.ctx.save();
                        self.ctx.clip_with_path_2d(&country_path);
                        clipped = true;
                    }
                    self.ctx.set_fill_style(&city.color);
                    self.ctx.fill_with_path_2d(city_path);
                }
                if clipped {
                    self.ctx.restore();
                }
            }

            if used_raster_cache {
                if self.scale <= 1.0 {
                    if let Some(border_canvas) = &self.cached_border_canvas {
                        if let Err(error) =
                            self.ctx.draw_image_with_html_canvas_element_and_dw_and_dh(
                                border_canvas,
                                0.0,
                                0.0,
                                self.width,
                                self.height,
                            )
                        {
                            web_sys::console::error_2(
                                &"Could not draw cached country borders; using vector borders."
                                    .into(),
                                &error,
                            );
                            if let Some(outline) = &self.cached_outline_path {
                                self.ctx.set_stroke_style(&self.styles.stroke);
                                self.ctx.set_line_width((0.85 / self.scale).clamp(0.2, 1.2));
                                self.ctx.stroke_with_path(outline);
                            }
                        }
                    } else if let Some(outline) = &self.cached_outline_path {
                        self.ctx.set_stroke_style(&self.styles.stroke);
                        self.ctx.set_line_width((0.85 / self.scale).clamp(0.2, 1.2));
                        self.ctx.stroke_with_path(outline);
                    }
                } else if let Some(outline) = &self.cached_outline_path {
                    self.ctx.set_stroke_style(&self.styles.stroke);
                    self.ctx.set_line_width((0.85 / self.scale).clamp(0.2, 1.2));
                    self.ctx.stroke_with_path(outline);
                }
                if let Some(selected) = &self.cached_selected_path {
                    self.ctx.set_stroke_style(&self.styles.sel_stroke);
                    self.ctx.set_line_width((1.4 / self.scale).clamp(0.4, 2.0));
                    self.ctx.stroke_with_path(selected);
                }
            }

            // Garis batas provinsi solid (tidak putus-putus) langsung tersambung mulus
            if should_draw_province_lines(
                self.is_mobile,
                self.show_province_borders,
                self.scale,
                zooming,
                self.is_panning,
            ) && !self.province_lines.is_empty()
            {
                let coarse = province_lines_use_coarse_detail(self.scale, self.is_panning);
                let min_screen = 1.0 / self.scale;
                self.ctx.set_stroke_style(&self.styles.province_stroke);
                self.ctx
                    .set_line_width((0.65 / self.scale).clamp(0.25, 0.9));
                for batch in &self.province_line_batches {
                    if !bbox_hits(&batch.bbox, vx0, vy0, vx1, vy1) {
                        continue;
                    }
                    if (batch.bbox[2] - batch.bbox[0]).max(batch.bbox[3] - batch.bbox[1])
                        < min_screen
                    {
                        continue;
                    }
                    if let Some(p) = batch.path(&self.province_lines, coarse) {
                        self.ctx.stroke_with_path(&p);
                    } else {
                        for &line_index in &batch.line_indices {
                            let line = &self.province_lines[line_index];
                            if bbox_hits(&line.bbox, vx0, vy0, vx1, vy1) {
                                if let Some(path) = line.path(coarse) {
                                    self.ctx.stroke_with_path(&path);
                                }
                            }
                        }
                    }
                }
            }
            self.draw_capitals(vx0, vy0, vx1, vy1, !zooming, animating, zooming);
        }
        self.visible_features = visible;
        // MAPPERF-TEMP
        let t1 = web_sys::window()
            .and_then(|w| w.performance())
            .map(|p| p.now())
            .unwrap_or(0.0);
        self.perf_render_time_ms = t1 - t0;
    }

    /// Bangun path dengan culling per-ring + LOD (lewati titik < ~0.6px di layar).
    fn trace_feature(&self, f: &CachedFeature, vx0: f64, vy0: f64, vx1: f64, vy1: f64) {
        let min_d = 0.06 / self.scale;
        for poly in &f.polys {
            for ring in poly {
                let b = &ring.bbox;
                if !bbox_hits(b, vx0, vy0, vx1, vy1) {
                    continue;
                }
                let (mut lx, mut ly) = (0.0, 0.0);
                for (i, &(x, y)) in ring.pts.iter().enumerate() {
                    if i == 0 {
                        self.ctx.move_to(x, y);
                        lx = x;
                        ly = y;
                    } else if min_d == 0.0 || (x - lx).abs() >= min_d || (y - ly).abs() >= min_d {
                        self.ctx.line_to(x, y);
                        lx = x;
                        ly = y;
                    }
                }
                self.ctx.close_path();
            }
        }
    }

    fn draw_capitals(
        &mut self,
        vx0: f64,
        vy0: f64,
        vx1: f64,
        vy1: f64,
        draw_labels: bool,
        animating: bool,
        zooming: bool,
    ) {
        if self.scale <= 1.0 {
            if let Some(cached_canvas) = &self.cached_capitals_canvas {
                match self
                    .ctx
                    .draw_image_with_html_canvas_element(cached_canvas, -8.0, -8.0)
                {
                    Ok(()) => {
                        self.perf_labels_drawn += self.capitals.len() as u32;
                        return;
                    }
                    Err(error) => web_sys::console::error_2(
                        &"Could not draw capital-flags raster cache; using per-flag rendering."
                            .into(),
                        &error,
                    ),
                }
            }
        }
        let margin = 40.0 / self.scale;
        let is_panning = self.is_panning;
        let is_phone = is_phone_device();
        let mut visible_capitals = std::mem::take(&mut self.visible_capitals);
        visible_capitals.clear();
        for (idx, c) in self.capitals.iter().enumerate() {
            if !c.is_capital
                && !should_show_non_capital_flags(is_phone, self.scale, is_panning, zooming)
            {
                continue;
            }
            if c.x >= vx0 - margin
                && c.x <= vx1 + margin
                && c.y >= vy0 - margin
                && c.y <= vy1 + margin
            {
                visible_capitals.push(idx);
            }
        }

        for &idx in &visible_capitals {
            let cap = &self.capitals[idx];
            let image = cap
                .flag_idx
                .and_then(|i| self.capital_flags.get(i))
                .map(|(_, img)| img);
            self.draw_capital_flag(image, &cap.flag_iso, cap.x, cap.y, animating);
        }
        self.visible_capitals = visible_capitals;

        // Label hanya saat zoom cukup; jangan gambar label jika kamera sedang berinterpolasi cepat atau sedang di-pan
        if !draw_labels || self.scale <= 1.2 || animating || zooming || is_panning {
            return;
        }

        // Jangan hitung ulang layout jika perbedaan skala kecil (< 30%)
        let scale_diff_ratio = if self.cached_capital_labels_scale.is_nan()
            || self.cached_capital_labels_scale <= 0.0
        {
            1.0
        } else {
            (self.scale - self.cached_capital_labels_scale).abs() / self.cached_capital_labels_scale
        };

        if self.cached_capital_labels.is_empty() || scale_diff_ratio > 0.3 {
            self.rebuild_capital_label_layout();
        }

        if self.cached_label_font_scale.is_nan()
            || (self.scale - self.cached_label_font_scale).abs() > f64::EPSILON
        {
            let font_size = (8.0 + (self.scale - 1.0) * 0.5) / self.scale;
            let capital_font_size = (8.8 + (self.scale - 1.0) * 0.5) / self.scale;
            self.cached_capital_font = format!("bold {}px sans-serif", capital_font_size);
            self.cached_city_font = format!("500 {}px sans-serif", font_size);
            self.cached_label_font_scale = self.scale;
        }
        self.ctx.set_line_width(2.5 / self.scale);
        self.ctx.set_stroke_style(&self.styles.label_outline);

        // Maksimal label per frame: 80 saat diam, 30 saat aktif pan untuk mempertahankan 60 FPS
        let max_labels = if is_panning { 30 } else { 80 };
        let mut labels_drawn_count = 0;

        // Level-of-Detail (LOD):
        // scale < 1.8: hanya ibukota negara (is_capital = true)
        // scale >= 1.8: ibukota negara dan kota besar
        let allow_non_capital = self.scale >= 1.8 && (!is_panning || self.scale >= 4.0);

        // Prioritas render: Ibukota negara diproses pertama (pass_capital = true), kemudian kota biasa
        for pass_capital in [true, false] {
            if !pass_capital && !allow_non_capital {
                continue;
            }
            if labels_drawn_count >= max_labels {
                break;
            }

            if pass_capital {
                self.ctx.set_font(&self.cached_capital_font);
                self.ctx.set_fill_style(&self.styles.capital_text);
            } else {
                self.ctx.set_font(&self.cached_city_font);
                self.ctx.set_fill_style(&self.styles.city_text);
            }

            for &(capital_index, x, y) in &self.cached_capital_labels {
                if labels_drawn_count >= max_labels {
                    break;
                }
                let Some(capital) = self.capitals.get(capital_index) else {
                    continue;
                };
                if capital.is_capital != pass_capital {
                    continue;
                }
                if capital.x < vx0 - margin
                    || capital.x > vx1 + margin
                    || capital.y < vy0 - margin
                    || capital.y > vy1 + margin
                {
                    continue;
                }
                let label = &capital.name;
                if capital.owner_country.is_some() {
                    self.ctx.set_fill_style(&self.styles.owned_city_text);
                } else if pass_capital {
                    self.ctx.set_fill_style(&self.styles.capital_text);
                } else {
                    self.ctx.set_fill_style(&self.styles.city_text);
                }
                let _ = self.ctx.stroke_text(&label, x, y);
                self.perf_labels_drawn += 1;
                let _ = self.ctx.fill_text(&label, x, y);
                labels_drawn_count += 1;
            }
        }
    }

    fn rebuild_capital_label_layout(&mut self) {
        let scale = self.scale;
        let font_size = (8.0 + (scale - 1.0) * 0.5) / scale;
        let text_height = font_size;
        let mut accepted_boxes: Vec<[f64; 4]> = Vec::with_capacity(self.capitals.len());
        let mut labels = Vec::with_capacity(self.capitals.len());

        let mut indices: Vec<usize> = (0..self.capitals.len()).collect();
        indices.sort_by_key(|&idx| if self.capitals[idx].is_capital { 0 } else { 1 });

        for capital_index in indices {
            let capital = &self.capitals[capital_index];
            let label = &capital.name;
            let text_width = font_size * label.len() as f64 * 0.5;
            let positions = [
                (capital.x + 9.0 / scale, capital.y + 3.0 / scale),
                (capital.x - text_width / 2.0, capital.y - 7.0 / scale),
                (
                    capital.x - text_width / 2.0,
                    capital.y + text_height + 7.0 / scale,
                ),
                (
                    capital.x - text_width - 9.0 / scale,
                    capital.y + 3.0 / scale,
                ),
            ];

            for (x, y) in positions {
                let box_bounds = [
                    x * scale - 1.0,
                    (y - text_height) * scale - 1.0,
                    (x + text_width) * scale + 1.0,
                    y * scale + 1.0,
                ];
                let collides = accepted_boxes.iter().any(|existing| {
                    !(box_bounds[2] < existing[0]
                        || box_bounds[0] > existing[2]
                        || box_bounds[3] < existing[1]
                        || box_bounds[1] > existing[3])
                });
                if collides {
                    continue;
                }

                accepted_boxes.push(box_bounds);
                labels.push((capital_index, x, y));
                break;
            }
        }

        self.cached_capital_labels = labels;
        self.cached_capital_labels_scale = scale;
    }

    fn draw_capital_flag(
        &self,
        image: Option<&HtmlImageElement>,
        iso: &str,
        x: f64,
        y: f64,
        animating: bool,
    ) {
        Self::draw_capital_flag_on_context(
            &self.ctx,
            &self.styles,
            image,
            iso,
            x,
            y,
            self.scale,
            animating,
        );
    }

    fn draw_capital_flag_on_context(
        context: &CanvasRenderingContext2d,
        styles: &Styles,
        image: Option<&HtmlImageElement>,
        iso: &str,
        x: f64,
        y: f64,
        scale: f64,
        animating: bool,
    ) {
        let width = 14.0 / scale;
        let height = 9.0 / scale;
        let left = x - width / 2.0;
        let top = y - height / 2.0;

        context.set_fill_style(&styles.flag_bg);
        context.fill_rect(
            left - 1.0 / scale,
            top - 1.0 / scale,
            width + 2.0 / scale,
            height + 2.0 / scale,
        );

        if let Some(image) = image.filter(|flag| flag.complete() && flag.natural_width() > 0) {
            let _ = context
                .draw_image_with_html_image_element_and_dw_and_dh(image, left, top, width, height);
        } else {
            context.set_fill_style(&styles.flag_text);
            context.set_font(&format!("bold {}px sans-serif", 6.0 / scale));
            context.set_text_align("center");
            context.set_text_baseline("middle");
            let _ = context.fill_text(&iso.to_uppercase(), x, y);
            context.set_text_align("start");
            context.set_text_baseline("alphabetic");
        }

        context.set_stroke_style(&styles.flag_bg);
        context.set_line_width(0.75 / scale);
        context.stroke_rect(left, top, width, height);
    }

    fn project(&self, lng: f64, lat: f64) -> (f64, f64) {
        project_coordinate(self.width, self.height, lng, lat)
    }

    fn country_for_iso(&self, iso: &str) -> Option<&CachedCountry> {
        if let Some(country) = self.countries.iter().find(|country| country.iso == iso) {
            return Some(country);
        }

        let sovereign = self
            .features
            .iter()
            .find(|feature| feature.iso == iso)
            .map(|feature| feature.sovereign.as_str())?;
        if sovereign.is_empty() {
            return None;
        }

        let sovereign_iso = self
            .features
            .iter()
            .find(|feature| feature.admin == sovereign)
            .map(|feature| feature.iso.as_str())?;
        self.countries
            .iter()
            .find(|country| country.iso == sovereign_iso)
    }

    fn build_capital_result(&self, cap: &CachedCapital, wx: f64, wy: f64) -> JsValue {
        let Some(country) = self.country_for_iso(&cap.country_iso) else {
            return JsValue::NULL;
        };
        let result = self.build_country_result(country, wx, wy);
        if let Some(target) = result.dyn_ref::<js_sys::Object>() {
            let _ = js_sys::Reflect::set(
                target,
                &JsValue::from_str("selected_city"),
                &JsValue::from_str(&cap.name),
            );
            if !cap.city_id.is_empty() {
                let _ = js_sys::Reflect::set(
                    target,
                    &JsValue::from_str("selected_city_id"),
                    &JsValue::from_str(&cap.city_id),
                );
            }
            let _ = js_sys::Reflect::set(
                target,
                &JsValue::from_str("is_capital"),
                &JsValue::from_bool(cap.is_capital),
            );
            if let Some(owner_country) = cap.owner_country.as_deref() {
                let _ = js_sys::Reflect::set(
                    target,
                    &JsValue::from_str("selected_city_owner"),
                    &JsValue::from_str(owner_country),
                );
            }
        }
        result
    }

    fn build_country_result(&self, c: &CachedCountry, wx: f64, wy: f64) -> JsValue {
        let raw_val = &c.raw;
        let mut nearest_city: Option<(&CachedCapital, f64)> = None;
        let c_iso = &c.iso;
        for cap in &self.capitals {
            if cap.country_iso == *c_iso {
                let dx = cap.x - wx;
                let dy = cap.y - wy;
                let dist_sq = dx * dx + dy * dy;
                if nearest_city.is_none() || dist_sq < nearest_city.unwrap().1 {
                    nearest_city = Some((cap, dist_sq));
                }
            }
        }

        if let Some(source_obj) = raw_val.dyn_ref::<js_sys::Object>() {
            let target = js_sys::Object::new();
            let _ = js_sys::Object::assign(&target, source_obj);
            let mut nearest_captured_city: Option<(&CachedCityOwnership, f64)> = None;
            for city in &self.city_ownership {
                if city.country_iso != *c_iso {
                    continue;
                }
                let normalized_distance = if city.cells.is_empty() {
                    (city.x - wx).powi(2) / city.radius_x.powi(2)
                        + (city.y - wy).powi(2) / city.radius_y.powi(2)
                } else if point_in_polygons(&city.cells, wx, wy) {
                    ((city.x - wx).powi(2) + (city.y - wy).powi(2)).sqrt() / 1.0e6
                } else {
                    f64::INFINITY
                };
                if normalized_distance <= 1.0
                    && nearest_captured_city
                        .as_ref()
                        .map_or(true, |(_, nearest_distance)| {
                            normalized_distance < *nearest_distance
                        })
                {
                    nearest_captured_city = Some((city, normalized_distance));
                }
            }
            let captured_city = nearest_captured_city.map(|(city, _)| city);
            if let Some(city) = captured_city {
                let _ = js_sys::Reflect::set(
                    &target,
                    &JsValue::from_str("selected_city"),
                    &JsValue::from_str(&city.city_name),
                );
                let _ = js_sys::Reflect::set(
                    &target,
                    &JsValue::from_str("selected_city_id"),
                    &JsValue::from_str(&city.city_id),
                );
                let _ = js_sys::Reflect::set(
                    &target,
                    &JsValue::from_str("selected_city_owner"),
                    &JsValue::from_str(&city.owner_country),
                );
            }
            if captured_city.is_none() {
                if let Some((cap, distance_sq)) = nearest_city {
                    let _ = js_sys::Reflect::set(
                        &target,
                        &JsValue::from_str("selected_city"),
                        &JsValue::from_str(&cap.name),
                    );
                    if !cap.city_id.is_empty() {
                        let _ = js_sys::Reflect::set(
                            &target,
                            &JsValue::from_str("selected_city_id"),
                            &JsValue::from_str(&cap.city_id),
                        );
                    }
                    let _ = js_sys::Reflect::set(
                        &target,
                        &JsValue::from_str("is_capital"),
                        &JsValue::from_bool(cap.is_capital),
                    );
                    if let Some(owner_country) = cap.owner_country.as_deref() {
                        let map = map_viewport(self.width, self.height);
                        let latitude = 90.0 - ((cap.y - map.top) / map.height) * 180.0;
                        let longitude_scale = latitude.to_radians().cos().abs().max(0.25);
                        let radius_x = map.width * 0.65 / longitude_scale / 360.0;
                        let radius_y = map.height * 0.65 / 180.0;
                        let normalized_distance = (cap.x - wx).powi(2) / radius_x.powi(2)
                            + (cap.y - wy).powi(2) / radius_y.powi(2);
                        if normalized_distance <= 1.0 && distance_sq.is_finite() {
                            let _ = js_sys::Reflect::set(
                                &target,
                                &JsValue::from_str("selected_city_owner"),
                                &JsValue::from_str(owner_country),
                            );
                        }
                    }
                }
            }
            target.into()
        } else {
            raw_val.clone()
        }
    }

    pub fn get_country_at(&self, mouse_x: f64, mouse_y: f64) -> JsValue {
        // Titik klik dalam koordinat dunia (sama dengan koordinat cache)
        let map = map_viewport(self.width, self.height);
        let mut wx = (mouse_x - self.offset_x) / self.scale;
        if self.horizontal_wrap {
            wx = map.left + (wx - map.left).rem_euclid(map.width);
        }
        let wy = (mouse_y - self.offset_y) / self.scale;

        // City flag markers are drawn above the map; resolve them before the underlying country.
        let marker_hit_radius = 12.0;
        let world_width = map.width * self.scale;
        let mut nearest_marker: Option<(&CachedCapital, f64)> = None;
        for capital in &self.capitals {
            let screen_x = capital.x * self.scale + self.offset_x;
            let screen_y = capital.y * self.scale + self.offset_y;
            let mut dx = mouse_x - screen_x;
            if self.horizontal_wrap && world_width > 0.0 {
                dx = (dx + world_width * 0.5).rem_euclid(world_width) - world_width * 0.5;
            }
            let dy = mouse_y - screen_y;
            let distance = (dx * dx + dy * dy).sqrt();
            if distance <= marker_hit_radius
                && nearest_marker.map_or(true, |(_, nearest_distance)| distance < nearest_distance)
            {
                nearest_marker = Some((capital, distance));
            }
        }
        if let Some((capital, _)) = nearest_marker {
            let result = self.build_capital_result(capital, wx, wy);
            if !result.is_null() {
                return result;
            }
        }

        // 1. Polygon-based detection (sudah diurutkan dari area poligon terkecil ke terbesar):
        // Lengkap dengan pengecekan Hole (interior ring): jika klik berada di dalam lubang poligon
        // (contohnya lubang Vatikan & San Marino di daratan Italia), maka Italia TIDAK akan mengklaim klik tersebut!
        for &f_idx in &self.feature_click_order {
            let f = &self.features[f_idx];
            if f.bbox[0] > wx || f.bbox[2] < wx || f.bbox[1] > wy || f.bbox[3] < wy {
                continue;
            }
            let hit = f.polys.iter().any(|poly| {
                let Some(outer) = poly.first() else {
                    return false;
                };
                if !bbox_hits(&outer.bbox, wx, wy, wx, wy) || !point_in_ring(&outer.pts, wx, wy) {
                    return false;
                }
                // Jika titik berada di dalam salah satu interior hole (cincin ke-2 dst),
                // maka titik tersebut adalah lubang dan BUKAN bagian dari negara ini!
                for hole in poly.iter().skip(1) {
                    if bbox_hits(&hole.bbox, wx, wy, wx, wy) && point_in_ring(&hole.pts, wx, wy) {
                        return false;
                    }
                }
                true
            });
            if hit {
                if let Some(c) = self.countries.iter().find(|c| c.iso == f.iso) {
                    return self.build_country_result(c, wx, wy);
                }
            }
        }

        // 2. Small-island tolerance: inspect each polygon component rather than the country's
        // combined bounds, which can span a large archipelago.
        let micro_threshold = 22.0;
        let world_width = map.width * self.scale;
        let mut best_small_feature: Option<(&CachedCountry, f64)> = None;
        for feature in &self.features {
            let Some(country) = self
                .countries
                .iter()
                .find(|country| country.iso == feature.iso)
            else {
                continue;
            };
            for polygon in &feature.polys {
                let Some(outer) = polygon.first() else {
                    continue;
                };
                if !is_small_feature(&outer.bbox, self.scale, micro_threshold) {
                    continue;
                }
                let distance = screen_distance_to_bbox(
                    &outer.bbox,
                    self.scale,
                    self.offset_x,
                    self.offset_y,
                    mouse_x,
                    mouse_y,
                    self.horizontal_wrap,
                    world_width,
                );
                if distance <= micro_threshold
                    && best_small_feature
                        .map_or(true, |(_, best_distance)| distance < best_distance)
                {
                    best_small_feature = Some((country, distance));
                }
            }
        }
        if let Some((country, _)) = best_small_feature {
            return self.build_country_result(country, wx, wy);
        }

        // 3. Fallback to dot-based detection (for tiny islands & uncaptured coords)
        let hit_threshold = 15.0;
        for c in &self.countries {
            if let (Some(lat), Some(lng)) = (c.lat, c.lng) {
                let (x, y) = self.project(lng, lat);
                let screen_x = x * self.scale + self.offset_x;
                let screen_y = y * self.scale + self.offset_y;
                let dx = if self.horizontal_wrap {
                    let world_width = map.width * self.scale;
                    (mouse_x - screen_x + world_width / 2.0).rem_euclid(world_width)
                        - world_width / 2.0
                } else {
                    mouse_x - screen_x
                };
                let dy = mouse_y - screen_y;
                if (dx * dx + dy * dy).sqrt() <= hit_threshold {
                    return self.build_country_result(c, wx, wy);
                }
            }
        }
        JsValue::NULL
    }
}

thread_local! {
    static ACTIVE_ENGINE: RefCell<Option<Rc<RefCell<MapEngine>>>> = RefCell::new(None);
}

// MAPPERF-TEMP
#[wasm_bindgen]
pub fn get_perf_stats_on_map() -> JsValue {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow().get_perf_stats()
        } else {
            JsValue::NULL
        }
    })
}

#[wasm_bindgen]
pub fn set_selected_country_on_map(iso: String, should_center: bool) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine
                .borrow_mut()
                .set_selected_country(Some(iso), should_center);
        }
    });
}

#[wasm_bindgen]
pub fn set_show_province_borders_on_map(show: bool) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().set_show_province_borders(show);
        }
    });
}

#[wasm_bindgen]
pub fn set_map_horizontal_wrap(enabled: bool) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().set_horizontal_wrap(enabled);
        }
    });
}

#[wasm_bindgen]
pub fn zoom_map_at_on_map(factor: f64, x: f64, y: f64) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().zoom_at(factor, x, y);
        }
    });
}

#[wasm_bindgen]
pub fn pan_map_by_on_map(delta_x: f64, delta_y: f64) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().pan_by(delta_x, delta_y);
        }
    });
}

#[wasm_bindgen]
pub fn end_map_pan_on_map() {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().handle_mouse_up();
        }
    });
}

#[wasm_bindgen]
pub fn set_feature_colors_on_map(colors: Vec<JsValue>, beat_selected: bool) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine
                .borrow_mut()
                .set_feature_colors(colors, beat_selected);
        }
    });
}

#[wasm_bindgen]
pub fn set_provinces_on_map(provinces_geojson: String) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().set_provinces_data(&provinces_geojson);
        }
    });
}

#[wasm_bindgen]
pub fn append_provinces_chunk_on_map(provinces_geojson: String) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine
                .borrow_mut()
                .append_provinces_data_chunk(&provinces_geojson);
        }
    });
}

#[wasm_bindgen]
pub fn finish_provinces_on_map() {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().finish_provinces_data();
        }
    });
}

#[wasm_bindgen]
pub fn clear_provinces_on_map() {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().clear_provinces_data();
        }
    });
}

#[wasm_bindgen]
pub fn set_capitals_on_map(capitals: Vec<JsValue>) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().set_capitals(capitals);
        }
    });
}

#[wasm_bindgen]
pub fn set_city_ownership_on_map(cities: Vec<JsValue>) {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow_mut().set_city_ownership(cities);
        }
    });
}

#[wasm_bindgen]
pub fn get_country_at_on_map(mouse_x: f64, mouse_y: f64) -> JsValue {
    ACTIVE_ENGINE.with(|global_engine| {
        if let Some(engine) = global_engine.borrow().as_ref() {
            engine.borrow().get_country_at(mouse_x, mouse_y)
        } else {
            JsValue::NULL
        }
    })
}

#[wasm_bindgen]
pub fn start_map_engine(
    canvas_id: String,
    world_text: String,
    countries_json: JsValue,
    capitals_json: JsValue,
) -> Result<(), JsValue> {
    console_error_panic_hook::set_once();

    let window = web_sys::window().ok_or("no global window")?;
    let document = window.document().ok_or("no document on window")?;
    let canvas = document
        .get_element_by_id(&canvas_id)
        .ok_or("canvas not found")?;
    let canvas: HtmlCanvasElement = canvas.dyn_into::<HtmlCanvasElement>()?;

    let width = canvas.offset_width() as f64;
    let height = canvas.offset_height() as f64;
    canvas.set_width(width as u32);
    canvas.set_height(height as u32);

    let ctx = canvas
        .get_context("2d")?
        .ok_or("no context")?
        .dyn_into::<CanvasRenderingContext2d>()?;

    let engine = Rc::new(RefCell::new(MapEngine::new(ctx, width, height)));

    // Store in global thread local for external access
    ACTIVE_ENGINE.with(|global_engine| {
        *global_engine.borrow_mut() = Some(engine.clone());
    });

    // Inisialisasi Data Langsung
    {
        let mut engine_mut = engine.borrow_mut();
        engine_mut.set_data(&world_text);
        engine_mut.set_countries(countries_json.dyn_into::<js_sys::Array>().unwrap().to_vec());
        engine_mut.set_capitals(capitals_json.dyn_into::<js_sys::Array>().unwrap().to_vec());
    }

    // Event Listeners
    {
        let engine = engine.clone();
        let closure = Closure::wrap(Box::new(move |e: WheelEvent| {
            e.prevent_default();
            engine
                .borrow_mut()
                .handle_wheel(e.delta_y(), e.offset_x() as f64, e.offset_y() as f64);
        }) as Box<dyn FnMut(_)>);
        canvas.add_event_listener_with_callback("wheel", closure.as_ref().unchecked_ref())?;
        closure.forget();
    }

    {
        let closure = Closure::wrap(Box::new(move |e: MouseEvent| {
            e.prevent_default();
        }) as Box<dyn FnMut(_)>);
        canvas.add_event_listener_with_callback("contextmenu", closure.as_ref().unchecked_ref())?;
        closure.forget();
    }

    // Animation Loop (render hanya jika dirty/animasi; requestAnimationFrame mengatur frame pacing)
    let f = Rc::new(RefCell::new(None::<Closure<dyn FnMut(f64)>>));
    let g = f.clone();
    let engine_render = engine.clone();
    *g.borrow_mut() = Some(Closure::wrap(Box::new(move |now: f64| {
        engine_render.borrow_mut().tick(now);
        let window = web_sys::window().unwrap();
        window
            .request_animation_frame(f.borrow().as_ref().unwrap().as_ref().unchecked_ref())
            .unwrap();
    }) as Box<dyn FnMut(f64)>));

    window.request_animation_frame(g.borrow().as_ref().unwrap().as_ref().unchecked_ref())?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{
        is_small_feature, is_zoom_interaction_active, map_detail_level, map_viewport,
        normalize_feature_iso, project_coordinate, province_lines_use_coarse_detail,
        render_detail_level, screen_distance_to_bbox, should_draw_province_lines,
        should_show_non_capital_flags, wheel_zoom_factor,
    };

    #[test]
    fn preserves_map_aspect_ratio_in_wide_and_tall_viewports() {
        for (width, height) in [(2000.0, 420.0), (420.0, 2000.0)] {
            let top_left = project_coordinate(width, height, -180.0, 90.0);
            let bottom_right = project_coordinate(width, height, 180.0, -90.0);
            let map = map_viewport(width, height);

            assert!((map.width / map.height - 2.0).abs() < 1e-10);
            assert!((top_left.0 - map.left).abs() < 1e-10);
            assert!((top_left.1 - map.top).abs() < 1e-10);
            assert!((bottom_right.0 - (map.left + map.width)).abs() < 1e-10);
            assert!((bottom_right.1 - (map.top + map.height)).abs() < 1e-10);
        }
    }

    #[test]
    fn shows_non_capital_flags_only_at_zoom_four_or_higher_on_mobile() {
        assert!(!should_show_non_capital_flags(true, 1.0, false, false));
        assert!(!should_show_non_capital_flags(true, 3.9, false, false));
        assert!(should_show_non_capital_flags(true, 4.0, false, false));
        assert!(!should_show_non_capital_flags(true, 1.5, true, true));
        assert!(!should_show_non_capital_flags(true, 1.5, true, false));
        assert!(!should_show_non_capital_flags(true, 4.0, false, true));
    }

    #[test]
    fn wheel_down_zooms_in_on_mobile_without_changing_desktop_direction() {
        assert!(wheel_zoom_factor(100.0, true) > 1.0);
        assert!(wheel_zoom_factor(-100.0, true) < 1.0);
        assert!(wheel_zoom_factor(100.0, false) < 1.0);
        assert!(wheel_zoom_factor(-100.0, false) > 1.0);
    }

    #[test]
    fn shows_non_capital_flags_at_zoom_three_on_desktop_and_tablet() {
        assert!(!should_show_non_capital_flags(false, 2.9, false, false));
        assert!(should_show_non_capital_flags(false, 3.0, false, false));
        assert!(!should_show_non_capital_flags(false, 3.0, false, true));
        assert!(!should_show_non_capital_flags(false, 3.0, true, false));
        assert!(should_show_non_capital_flags(false, 4.0, true, false));
    }

    #[test]
    fn draws_coarse_mobile_province_lines_from_overview_scale_during_zoom() {
        assert!(should_draw_province_lines(true, true, 1.0, true));
        assert!(should_draw_province_lines(true, true, 1.5, true));
        assert!(!should_draw_province_lines(true, false, 1.5, false));
        assert!(!should_draw_province_lines(true, true, 0.99, false));
        assert!(!should_draw_province_lines(false, true, 1.5, true));
        assert!(should_draw_province_lines(false, true, 1.5, false));
    }

    #[test]
    fn normalizes_prefixed_taiwan_iso_code() {
        assert_eq!(normalize_feature_iso("CN-TW", "TW"), "tw");
    }

    #[test]
    fn uses_valid_iso_alternate_when_primary_is_a_placeholder() {
        assert_eq!(normalize_feature_iso("-99", "AU"), "au");
    }

    #[test]
    fn preserves_non_country_iso_placeholders() {
        assert_eq!(normalize_feature_iso("-99", "-99"), "-99");
    }

    #[test]
    fn identifies_small_features_using_screen_scale() {
        assert!(is_small_feature(&[0.0, 0.0, 4.0, 5.0], 2.0, 10.0));
        assert!(!is_small_feature(&[0.0, 0.0, 6.0, 5.0], 2.0, 10.0));
        assert!(!is_small_feature(&[4.0, 0.0, 3.0, 5.0], 1.0, 10.0));
    }

    #[test]
    fn reduces_map_detail_at_the_observed_frame_drop_zoom() {
        assert_eq!(map_detail_level(50.0), 2);
        assert_eq!(map_detail_level(19.1), 2);
        assert_eq!(map_detail_level(18.6), 1);
        assert_eq!(map_detail_level(1.0), 0);
    }

    #[test]
    fn keeps_territory_geometry_visible_during_zoom_without_full_detail_cost() {
        assert_eq!(render_detail_level(1.0, true), 0);
        assert_eq!(render_detail_level(4.0, true), 1);
        assert_eq!(render_detail_level(50.0, true), 1);
        assert_eq!(render_detail_level(50.0, false), 2);
    }

    #[test]
    fn keeps_province_boundaries_visible_and_coarse_during_zoom_and_pan() {
        assert!(province_lines_use_coarse_detail(1.15, false));
        assert!(province_lines_use_coarse_detail(4.0, false));
        assert!(province_lines_use_coarse_detail(18.6, false));
        assert!(province_lines_use_coarse_detail(50.0, true));
        assert!(!province_lines_use_coarse_detail(19.0, false));
    }

    #[test]
    fn defers_expensive_label_layout_until_zoom_input_stops() {
        assert!(is_zoom_interaction_active(100.0, 250.0));
        assert!(!is_zoom_interaction_active(250.0, 250.0));
        assert!(!is_zoom_interaction_active(250.0, 0.0));
    }

    #[test]
    fn measures_distance_to_small_polygon_bounds() {
        let bbox = [10.0, 20.0, 14.0, 24.0];
        assert_eq!(
            screen_distance_to_bbox(&bbox, 2.0, 0.0, 0.0, 24.0, 44.0, false, 0.0),
            0.0
        );
        assert_eq!(
            screen_distance_to_bbox(&bbox, 2.0, 0.0, 0.0, 40.0, 44.0, false, 0.0),
            12.0
        );
        assert_eq!(
            screen_distance_to_bbox(&bbox, 2.0, 0.0, 0.0, 1018.0, 44.0, true, 1000.0),
            2.0
        );
    }
}
