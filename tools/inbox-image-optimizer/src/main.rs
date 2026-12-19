use base64::{engine::general_purpose::STANDARD, Engine as _};
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

fn extract_embedded_raster(svg_content: &str) -> Option<(&str, Vec<u8>)> {
    for prefix in [
        "data:image/png;base64,",
        "data:image/jpeg;base64,",
        "data:image/webp;base64,",
    ] {
        if let Some(start) = svg_content.find(prefix) {
            let data_start = start + prefix.len();
            let rest = &svg_content[data_start..];
            let end = rest.find(['"', '\''])?;
            let b64 = rest[..end].trim();
            if let Ok(bytes) = STANDARD.decode(b64) {
                return Some((prefix, bytes));
            }
        }
    }
    None
}

fn main() {
    let target_dir = std::env::args()
        .nth(1)
        .unwrap_or_else(|| "apps/public/images/game/inbox_assets".to_string());
    let quality: f32 = std::env::args()
        .nth(2)
        .and_then(|s| s.parse().ok())
        .unwrap_or(90.0);

    let root = Path::new(&target_dir);
    if !root.exists() {
        eprintln!("Directory not found: {}", root.display());
        std::process::exit(1);
    }

    let mut converted = 0usize;
    let mut total_before = 0u64;
    let mut total_after = 0u64;

    for entry in WalkDir::new(root).into_iter().filter_map(Result::ok) {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("svg") {
            continue;
        }
        let Ok(svg_text) = fs::read_to_string(path) else {
            continue;
        };
        let Some((_prefix, raw_bytes)) = extract_embedded_raster(&svg_text) else {
            continue;
        };
        let Ok(img) = image::load_from_memory(&raw_bytes) else {
            continue;
        };
        let encoder = match webp::Encoder::from_image(&img) {
            Ok(enc) => enc,
            Err(err) => {
                eprintln!("WebP encoder error for {}: {err}", path.display());
                continue;
            }
        };
        let webp_mem = encoder.encode_lossless();
        let out_path = path.with_extension("webp");
        if let Err(err) = fs::write(&out_path, &*webp_mem) {
            eprintln!("Failed to write {}: {err}", out_path.display());
            continue;
        }

        total_before += svg_text.len() as u64;
        total_after += webp_mem.len() as u64;
        converted += 1;
    }

    println!(
        "Converted {converted} SVG files to HD WebP (q={quality}): {:.2} MB -> {:.2} MB",
        total_before as f64 / (1024.0 * 1024.0),
        total_after as f64 / (1024.0 * 1024.0)
    );
}
