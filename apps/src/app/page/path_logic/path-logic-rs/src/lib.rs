use wasm_bindgen::prelude::*;

const EARTH_RADIUS_KM: f64 = 6371.0;

fn route_control_point(
    start_x: f64,
    start_y: f64,
    end_x: f64,
    end_y: f64,
    curvature: f64,
) -> (f64, f64) {
    let dx = end_x - start_x;
    let dy = end_y - start_y;
    let distance = (dx * dx + dy * dy).sqrt().max(1.0);
    let midpoint_x = (start_x + end_x) / 2.0;
    let midpoint_y = (start_y + end_y) / 2.0;
    (
        midpoint_x - (dy / distance) * curvature * distance,
        midpoint_y + (dx / distance) * curvature * distance,
    )
}

#[wasm_bindgen]
pub fn project_map_point(
    latitude: f64,
    longitude: f64,
    rect_left: f64,
    rect_top: f64,
    rect_width: f64,
    rect_height: f64,
    canvas_width: f64,
    canvas_height: f64,
    scale: f64,
    offset_x: f64,
    offset_y: f64,
    world_css_width: f64,
    window_width: f64,
) -> Vec<f64> {
    let canvas_width = canvas_width.max(1.0);
    let canvas_height = canvas_height.max(1.0);
    let x = (longitude + 180.0) / 360.0 * canvas_width;
    let y = (90.0 - latitude) / 180.0 * canvas_height;
    let mut screen_x = rect_left + (x * scale + offset_x) * (rect_width / canvas_width);
    let screen_y = rect_top + (y * scale + offset_y) * (rect_height / canvas_height);

    if world_css_width > 0.0 {
        let shift_copies = ((window_width / 2.0 - screen_x) / world_css_width).round();
        screen_x += shift_copies * world_css_width;
    }
    vec![screen_x, screen_y]
}

#[wasm_bindgen]
pub fn project_route_geometry(
    origin_latitude: f64,
    origin_longitude: f64,
    target_latitude: f64,
    target_longitude: f64,
    rect_left: f64,
    rect_top: f64,
    rect_width: f64,
    rect_height: f64,
    canvas_width: f64,
    canvas_height: f64,
    scale: f64,
    offset_x: f64,
    offset_y: f64,
    world_css_width: f64,
    window_width: f64,
    curvature: f64,
) -> Vec<f64> {
    let canvas_width = canvas_width.max(1.0);
    let canvas_height = canvas_height.max(1.0);
    let project = |latitude: f64, longitude: f64| {
        let x = (longitude + 180.0) / 360.0 * canvas_width;
        let y = (90.0 - latitude) / 180.0 * canvas_height;
        (
            rect_left + (x * scale + offset_x) * (rect_width / canvas_width),
            rect_top + (y * scale + offset_y) * (rect_height / canvas_height),
        )
    };

    let (mut start_x, start_y) = project(origin_latitude, origin_longitude);
    let (mut end_x, end_y) = project(target_latitude, target_longitude);
    if world_css_width > 0.0 {
        let mut difference = end_x - start_x;
        difference = (difference + world_css_width / 2.0).rem_euclid(world_css_width)
            - world_css_width / 2.0;
        end_x = start_x + difference;
        let route_center = (start_x + end_x) / 2.0;
        let shift =
            ((window_width / 2.0 - route_center) / world_css_width).round() * world_css_width;
        start_x += shift;
        end_x += shift;
    }

    let (control_x, control_y) = route_control_point(start_x, start_y, end_x, end_y, curvature);
    vec![start_x, start_y, end_x, end_y, control_x, control_y]
}

#[wasm_bindgen]
pub fn quadratic_motion(
    start_x: f64,
    start_y: f64,
    control_x: f64,
    control_y: f64,
    end_x: f64,
    end_y: f64,
    progress: f64,
) -> Vec<f64> {
    let progress = progress.clamp(0.0, 1.0);
    let inverse = 1.0 - progress;
    let x = inverse * inverse * start_x
        + 2.0 * inverse * progress * control_x
        + progress * progress * end_x;
    let y = inverse * inverse * start_y
        + 2.0 * inverse * progress * control_y
        + progress * progress * end_y;
    let tangent_x = 2.0 * inverse * (control_x - start_x) + 2.0 * progress * (end_x - control_x);
    let tangent_y = 2.0 * inverse * (control_y - start_y) + 2.0 * progress * (end_y - control_y);
    vec![x, y, tangent_y.atan2(tangent_x)]
}

/// Zero-allocation in-place quadratic motion writing directly into a shared Float64Array buffer:
/// out[0] = x
/// out[1] = y
/// out[2] = angle_deg (in degrees, ready for SVG transform)
#[wasm_bindgen]
pub fn quadratic_motion_fast(
    start_x: f64,
    start_y: f64,
    control_x: f64,
    control_y: f64,
    end_x: f64,
    end_y: f64,
    progress: f64,
    out: &mut [f64],
) {
    if out.len() < 3 {
        return;
    }
    let progress = progress.clamp(0.0, 1.0);
    let inverse = 1.0 - progress;
    let x = inverse * inverse * start_x
        + 2.0 * inverse * progress * control_x
        + progress * progress * end_x;
    let y = inverse * inverse * start_y
        + 2.0 * inverse * progress * control_y
        + progress * progress * end_y;
    let tangent_x = 2.0 * inverse * (control_x - start_x) + 2.0 * progress * (end_x - control_x);
    let tangent_y = 2.0 * inverse * (control_y - start_y) + 2.0 * progress * (end_y - control_y);
    out[0] = x;
    out[1] = y;
    out[2] = tangent_y.atan2(tangent_x) * 180.0 / std::f64::consts::PI;
}

#[inline]
fn eval_quad(p0: f64, p1: f64, p2: f64, t: f64) -> f64 {
    let inv = 1.0 - t;
    inv * inv * p0 + 2.0 * inv * t * p1 + t * t * p2
}

/// Exact De Casteljau extraction of quadratic Bezier sub-curve on [t0, t1]
#[inline]
fn sub_quad_curve(
    sx: f64,
    sy: f64,
    cx: f64,
    cy: f64,
    ex: f64,
    ey: f64,
    t0: f64,
    t1: f64,
) -> (f64, f64, f64, f64, f64, f64) {
    // First split at t0 -> right portion [t0, 1]: (q0, r1, p2)
    let q0x = eval_quad(sx, cx, ex, t0);
    let q0y = eval_quad(sy, cy, ey, t0);
    let r1x = (1.0 - t0) * cx + t0 * ex;
    let r1y = (1.0 - t0) * cy + t0 * ey;

    if (1.0 - t0).abs() < 1e-9 {
        return (q0x, q0y, q0x, q0y, ex, ey);
    }
    // Re-parameterize t1 within [t0, 1] -> u = (t1 - t0) / (1 - t0)
    let u = ((t1 - t0) / (1.0 - t0)).clamp(0.0, 1.0);
    let sub_cx = (1.0 - u) * q0x + u * r1x;
    let sub_cy = (1.0 - u) * q0y + u * r1y;
    let sub_ex = eval_quad(sx, cx, ex, t1);
    let sub_ey = eval_quad(sy, cy, ey, t1);
    (q0x, q0y, sub_cx, sub_cy, sub_ex, sub_ey)
}

/// Fast 12-segment chord integration of quadratic Bezier arc length on [0, t_end]
/// so dashed lines remain world-anchored even when clipped to the viewport!
#[inline]
fn quad_arc_length_prefix(sx: f64, sy: f64, cx: f64, cy: f64, ex: f64, ey: f64, t_end: f64) -> f64 {
    if t_end <= 1e-6 {
        return 0.0;
    }
    const STEPS: usize = 12;
    let dt = t_end / (STEPS as f64);
    let mut prev_x = sx;
    let mut prev_y = sy;
    let mut length = 0.0;
    for i in 1..=STEPS {
        let t = (i as f64) * dt;
        let px = eval_quad(sx, cx, ex, t);
        let py = eval_quad(sy, cy, ey, t);
        let dx = px - prev_x;
        let dy = py - prev_y;
        length += (dx * dx + dy * dy).sqrt();
        prev_x = px;
        prev_y = py;
    }
    length
}

/// Zero-allocation all-in-one Rust frame kernel for Diplomacy / Aid-Delivery Canvas2D rendering.
/// Writes 22 f64 values directly into `out`:
///   out[0]  = any_visible (1.0 if route/markers/vehicle visible, else 0.0)
///   out[1]  = curve_visible (1.0 if clipped curve intersects viewport, else 0.0)
///   out[2]  = clip_sx
///   out[3]  = clip_sy
///   out[4]  = clip_cx
///   out[5]  = clip_cy
///   out[6]  = clip_ex
///   out[7]  = clip_ey
///   out[8]  = start_x
///   out[9]  = start_y
///   out[10] = start_visible (1.0 or 0.0)
///   out[11] = end_x
///   out[12] = end_y
///   out[13] = end_visible (1.0 or 0.0)
///   out[14] = veh_x
///   out[15] = veh_y
///   out[16] = veh_cos
///   out[17] = veh_sin
///   out[18] = veh_visible (1.0 or 0.0)
///   out[19] = dash_offset (world-anchored phase + 900ms animation)
///   out[20] = glow_alpha (2600ms smooth pulse 0.12..0.28)
///   out[21] = dirty_packed_margin_flag (reserved)
///   out[22] = dirty_min_x
///   out[23] = dirty_min_y
///   out[24] = dirty_max_x
///   out[25] = dirty_max_y
#[wasm_bindgen]
pub fn compute_diplomacy_route_frame(
    origin_latitude: f64,
    origin_longitude: f64,
    target_latitude: f64,
    target_longitude: f64,
    rect_left: f64,
    rect_top: f64,
    rect_width: f64,
    rect_height: f64,
    canvas_width: f64,
    canvas_height: f64,
    scale: f64,
    offset_x: f64,
    offset_y: f64,
    world_css_width: f64,
    view_width: f64,
    view_height: f64,
    curvature: f64,
    progress: f64,
    now_ms: f64,
    is_panning: bool,
    out: &mut [f64],
) {
    if out.len() < 26 {
        return;
    }

    let cw = canvas_width.max(1.0);
    let ch = canvas_height.max(1.0);
    let sx_ratio = rect_width / cw;
    let sy_ratio = rect_height / ch;

    let project = |lat: f64, lng: f64| -> (f64, f64) {
        let px = (lng + 180.0) / 360.0 * cw;
        let py = (90.0 - lat) / 180.0 * ch;
        (
            rect_left + (px * scale + offset_x) * sx_ratio,
            rect_top + (py * scale + offset_y) * sy_ratio,
        )
    };

    let (mut start_x, start_y) = project(origin_latitude, origin_longitude);
    let (mut end_x, end_y) = project(target_latitude, target_longitude);
    if world_css_width > 0.0 {
        let mut diff = end_x - start_x;
        diff = (diff + world_css_width * 0.5).rem_euclid(world_css_width) - world_css_width * 0.5;
        end_x = start_x + diff;
        let center_x = (start_x + end_x) * 0.5;
        let shift = ((view_width * 0.5 - center_x) / world_css_width).round() * world_css_width;
        start_x += shift;
        end_x += shift;
    }

    let (control_x, control_y) = route_control_point(start_x, start_y, end_x, end_y, curvature);

    // Fast coarse AABB cull against expanded viewport
    let pad = 80.0;
    let min_vx = -pad;
    let max_vx = view_width + pad;
    let min_vy = -pad;
    let max_vy = view_height + pad;

    let hull_min_x = start_x.min(control_x).min(end_x);
    let hull_max_x = start_x.max(control_x).max(end_x);
    let hull_min_y = start_y.min(control_y).min(end_y);
    let hull_max_y = start_y.max(control_y).max(end_y);

    out[8] = start_x;
    out[9] = start_y;
    out[11] = end_x;
    out[12] = end_y;
    if out.len() >= 28 {
        out[26] = control_x;
        out[27] = control_y;
    }

    if hull_max_x < min_vx || hull_min_x > max_vx || hull_max_y < min_vy || hull_min_y > max_vy {
        out[0] = 0.0;
        out[1] = 0.0;
        out[10] = 0.0;
        out[13] = 0.0;
        out[18] = 0.0;
        out[24] = 0.0;
        out[25] = 0.0;
        return;
    }

    // Vehicle position & orientation
    let p = progress.clamp(0.0, 1.0);
    let inv = 1.0 - p;
    let veh_x = inv * inv * start_x + 2.0 * inv * p * control_x + p * p * end_x;
    let veh_y = inv * inv * start_y + 2.0 * inv * p * control_y + p * p * end_y;
    let tx = 2.0 * inv * (control_x - start_x) + 2.0 * p * (end_x - control_x);
    let ty = 2.0 * inv * (control_y - start_y) + 2.0 * p * (end_y - control_y);
    let angle = ty.atan2(tx);
    let (veh_sin, veh_cos) = angle.sin_cos();

    let veh_visible = veh_x >= -64.0 && veh_x <= view_width + 64.0 && veh_y >= -64.0 && veh_y <= view_height + 64.0;
    let start_visible = start_x >= -20.0 && start_x <= view_width + 20.0 && start_y >= -20.0 && start_y <= view_height + 20.0;
    let end_visible = end_x >= -20.0 && end_x <= view_width + 20.0 && end_y >= -20.0 && end_y <= view_height + 20.0;

    // Viewport-clip the quadratic Bezier curve via 40-sample interval search + De Casteljau subdivision
    // when the curve extends outside the screen (prevents 10,000px offscreen dash tessellation at high zoom!)
    let fully_inside = hull_min_x >= min_vx && hull_max_x <= max_vx && hull_min_y >= min_vy && hull_max_y <= max_vy;
    let (curve_visible, t0, t1) = if fully_inside {
        (true, 0.0, 1.0)
    } else {
        const SAMPLES: usize = 40;
        let mut first_in: Option<usize> = None;
        let mut last_in: Option<usize> = None;
        for i in 0..=SAMPLES {
            let t = (i as f64) / (SAMPLES as f64);
            let qx = eval_quad(start_x, control_x, end_x, t);
            let qy = eval_quad(start_y, control_y, end_y, t);
            if qx >= min_vx && qx <= max_vx && qy >= min_vy && qy <= max_vy {
                if first_in.is_none() {
                    first_in = Some(i);
                }
                last_in = Some(i);
            }
        }
        match (first_in, last_in) {
            (Some(f), Some(l)) => {
                let low = (f.saturating_sub(1) as f64) / (SAMPLES as f64);
                let high = ((l + 1).min(SAMPLES) as f64) / (SAMPLES as f64);
                (true, low, high)
            }
            _ => (false, 0.0, 0.0),
        }
    };

    if !curve_visible && !veh_visible && !start_visible && !end_visible {
        out[0] = 0.0;
        out[1] = 0.0;
        out[10] = 0.0;
        out[13] = 0.0;
        out[18] = 0.0;
        out[24] = 0.0;
        out[25] = 0.0;
        return;
    }

    let (clip_sx, clip_sy, clip_cx, clip_cy, clip_ex, clip_ey) = if curve_visible {
        if t0 <= 0.0 && t1 >= 1.0 {
            (start_x, start_y, control_x, control_y, end_x, end_y)
        } else {
            sub_quad_curve(start_x, start_y, control_x, control_y, end_x, end_y, t0, t1)
        }
    } else {
        (0.0, 0.0, 0.0, 0.0, 0.0, 0.0)
    };

    // Animated dash offset (24px period = 14 dash + 10 gap, 900ms cycle); paused during pan to save paint churn
    let anim_phase = if is_panning {
        0.0
    } else {
        -((now_ms.rem_euclid(900.0)) / 900.0) * 24.0
    };
    let prefix_arc = if curve_visible && t0 > 0.0 {
        quad_arc_length_prefix(start_x, start_y, control_x, control_y, end_x, end_y, t0).rem_euclid(24.0)
    } else {
        0.0
    };
    let dash_offset = prefix_arc + anim_phase;

    // Smooth pulsing vehicle glow (0.12 .. 0.28 over 2600ms)
    let glow_alpha = if is_panning {
        0.18
    } else {
        let phase = (now_ms.rem_euclid(2600.0)) / 2600.0;
        let wave = 0.5 - 0.5 * (phase * std::f64::consts::TAU).cos();
        0.12 + 0.16 * wave
    };

    // Compute tight ROUTE-ONLY bounding box (independent of vehicle progress!)
    // so the static route canvas NEVER redraws while the vehicle moves unless the camera pans/zooms!
    let mut d_min_x = view_width;
    let mut d_min_y = view_height;
    let mut d_max_x = 0.0_f64;
    let mut d_max_y = 0.0_f64;

    if curve_visible {
        let c_min_x = clip_sx.min(clip_cx).min(clip_ex) - 16.0;
        let c_max_x = clip_sx.max(clip_cx).max(clip_ex) + 16.0;
        let c_min_y = clip_sy.min(clip_cy).min(clip_ey) - 16.0;
        let c_max_y = clip_sy.max(clip_cy).max(clip_ey) + 16.0;
        d_min_x = d_min_x.min(c_min_x);
        d_min_y = d_min_y.min(c_min_y);
        d_max_x = d_max_x.max(c_max_x);
        d_max_y = d_max_y.max(c_max_y);
    }
    if start_visible {
        d_min_x = d_min_x.min(start_x - 16.0);
        d_min_y = d_min_y.min(start_y - 16.0);
        d_max_x = d_max_x.max(start_x + 16.0);
        d_max_y = d_max_y.max(start_y + 16.0);
    }
    if end_visible {
        d_min_x = d_min_x.min(end_x - 16.0);
        d_min_y = d_min_y.min(end_y - 16.0);
        d_max_x = d_max_x.max(end_x + 16.0);
        d_max_y = d_max_y.max(end_y + 16.0);
    }

    let route_has_box = d_max_x > d_min_x && d_max_y > d_min_y;
    if route_has_box {
        d_min_x = d_min_x.max(0.0).floor();
        d_min_y = d_min_y.max(0.0).floor();
        d_max_x = d_max_x.min(view_width).ceil();
        d_max_y = d_max_y.min(view_height).ceil();
    } else {
        d_min_x = 0.0;
        d_min_y = 0.0;
        d_max_x = 0.0;
        d_max_y = 0.0;
    }

    let angle_deg = angle * 180.0 / std::f64::consts::PI;

    out[0] = 1.0;
    out[1] = if curve_visible { 1.0 } else { 0.0 };
    out[2] = clip_sx;
    out[3] = clip_sy;
    out[4] = clip_cx;
    out[5] = clip_cy;
    out[6] = clip_ex;
    out[7] = clip_ey;
    out[8] = start_x;
    out[9] = start_y;
    out[10] = if start_visible { 1.0 } else { 0.0 };
    out[11] = end_x;
    out[12] = end_y;
    out[13] = if end_visible { 1.0 } else { 0.0 };
    out[14] = veh_x;
    out[15] = veh_y;
    out[16] = veh_cos;
    out[17] = veh_sin;
    out[18] = if veh_visible { 1.0 } else { 0.0 };
    out[19] = dash_offset;
    out[20] = glow_alpha;
    out[21] = angle_deg;
    out[22] = d_min_x;
    out[23] = d_min_y;
    out[24] = (d_max_x - d_min_x).max(0.0);
    out[25] = (d_max_y - d_min_y).max(0.0);
    // Also expose full unclipped (start, control, end) via out[26..28] if len >= 28 so quadratic_motion_fast needs 0 re-projection!
    if out.len() >= 28 {
        out[26] = control_x;
        out[27] = control_y;
    }
}

#[wasm_bindgen]
pub fn great_circle_distance_km(
    origin_latitude: f64,
    origin_longitude: f64,
    target_latitude: f64,
    target_longitude: f64,
) -> f64 {
    let radians = std::f64::consts::PI / 180.0;
    let latitude_difference = (target_latitude - origin_latitude) * radians;
    let longitude_difference = (target_longitude - origin_longitude) * radians;
    let origin_latitude = origin_latitude * radians;
    let target_latitude = target_latitude * radians;
    let haversine = (latitude_difference / 2.0).sin().powi(2)
        + origin_latitude.cos()
            * target_latitude.cos()
            * (longitude_difference / 2.0).sin().powi(2);
    EARTH_RADIUS_KM * 2.0 * haversine.sqrt().atan2((1.0 - haversine).max(0.0).sqrt())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn projects_map_point_and_wraps_it_to_nearest_world_copy() {
        let point = project_map_point(
            0.0, 0.0, 10.0, 20.0, 360.0, 180.0, 360.0, 180.0, 1.0, 0.0, 0.0, 360.0, 720.0,
        );
        assert_eq!(point, vec![190.0, 110.0]);
    }

    #[test]
    fn chooses_short_route_across_antimeridian() {
        let route = project_route_geometry(
            0.0, 170.0, 0.0, -170.0, 0.0, 0.0, 360.0, 180.0, 360.0, 180.0, 1.0, 0.0, 0.0, 360.0,
            180.0, 0.18,
        );
        assert!(route[2] - route[0] > 0.0);
        assert!((route[2] - route[0]).abs() < 30.0);
    }

    #[test]
    fn quadratic_motion_returns_point_and_direction() {
        let motion = quadratic_motion(0.0, 0.0, 50.0, 100.0, 100.0, 0.0, 0.5);
        assert_eq!(motion[0], 50.0);
        assert_eq!(motion[1], 50.0);
        assert!(motion[2].abs() < 1e-12);
    }

    #[test]
    fn great_circle_distance_is_zero_for_identical_points() {
        assert_eq!(great_circle_distance_km(12.0, 34.0, 12.0, 34.0), 0.0);
    }

    #[test]
    fn clips_zoomed_bezier_route_and_preserves_midpoint() {
        let (sx, sy, cx, cy, ex, ey) = sub_quad_curve(0.0, 0.0, 500.0, 1000.0, 1000.0, 0.0, 0.25, 0.75);
        // At t=0.5 of sub-curve (which corresponds to t=0.5 of original curve), point must match (500, 500)
        let mid_x = eval_quad(sx, cx, ex, 0.5);
        let mid_y = eval_quad(sy, cy, ey, 0.5);
        assert!((mid_x - 500.0).abs() < 1e-9);
        assert!((mid_y - 500.0).abs() < 1e-9);

        let mut out = [0.0_f64; 26];
        // Offscreen camera -> cleanly culled in O(1)
        compute_diplomacy_route_frame(
            24.7, 46.7, 34.5, 69.1,
            0.0, 0.0, 1920.0, 1080.0,
            1920.0, 1080.0,
            6.5, -2500.0, -800.0,
            1920.0 * 6.5,
            1920.0, 1080.0,
            -0.14, 0.5, 450.0, false,
            &mut out,
        );
        assert_eq!(out[0], 0.0);

        // Visible camera centered on route at 6.5x zoom -> clipped & visible
        compute_diplomacy_route_frame(
            24.7, 46.7, 34.5, 69.1,
            0.0, 0.0, 1920.0, 1080.0,
            1920.0, 1080.0,
            6.5, -7500.0, -1800.0,
            1920.0 * 6.5,
            1920.0, 1080.0,
            -0.14, 0.5, 450.0, false,
            &mut out,
        );
        assert_eq!(out[0], 1.0);
        assert_eq!(out[1], 1.0);
        assert!(out[20] >= 0.12 && out[20] <= 0.28);
    }
}
