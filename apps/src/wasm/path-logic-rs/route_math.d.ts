/* tslint:disable */
/* eslint-disable */

/**
 * Zero-allocation all-in-one Rust frame kernel for Diplomacy / Aid-Delivery Canvas2D rendering.
 * Writes 22 f64 values directly into `out`:
 *   out[0]  = any_visible (1.0 if route/markers/vehicle visible, else 0.0)
 *   out[1]  = curve_visible (1.0 if clipped curve intersects viewport, else 0.0)
 *   out[2]  = clip_sx
 *   out[3]  = clip_sy
 *   out[4]  = clip_cx
 *   out[5]  = clip_cy
 *   out[6]  = clip_ex
 *   out[7]  = clip_ey
 *   out[8]  = start_x
 *   out[9]  = start_y
 *   out[10] = start_visible (1.0 or 0.0)
 *   out[11] = end_x
 *   out[12] = end_y
 *   out[13] = end_visible (1.0 or 0.0)
 *   out[14] = veh_x
 *   out[15] = veh_y
 *   out[16] = veh_cos
 *   out[17] = veh_sin
 *   out[18] = veh_visible (1.0 or 0.0)
 *   out[19] = dash_offset (world-anchored phase + 900ms animation)
 *   out[20] = glow_alpha (2600ms smooth pulse 0.12..0.28)
 *   out[21] = dirty_packed_margin_flag (reserved)
 *   out[22] = dirty_min_x
 *   out[23] = dirty_min_y
 *   out[24] = dirty_max_x
 *   out[25] = dirty_max_y
 */
export function compute_diplomacy_route_frame(origin_latitude: number, origin_longitude: number, target_latitude: number, target_longitude: number, rect_left: number, rect_top: number, rect_width: number, rect_height: number, canvas_width: number, canvas_height: number, scale: number, offset_x: number, offset_y: number, world_css_width: number, view_width: number, view_height: number, curvature: number, progress: number, now_ms: number, is_panning: boolean, out: Float64Array): void;

export function great_circle_distance_km(origin_latitude: number, origin_longitude: number, target_latitude: number, target_longitude: number): number;

export function project_map_point(latitude: number, longitude: number, rect_left: number, rect_top: number, rect_width: number, rect_height: number, canvas_width: number, canvas_height: number, scale: number, offset_x: number, offset_y: number, world_css_width: number, window_width: number): Float64Array;

export function project_route_geometry(origin_latitude: number, origin_longitude: number, target_latitude: number, target_longitude: number, rect_left: number, rect_top: number, rect_width: number, rect_height: number, canvas_width: number, canvas_height: number, scale: number, offset_x: number, offset_y: number, world_css_width: number, window_width: number, curvature: number): Float64Array;

export function quadratic_motion(start_x: number, start_y: number, control_x: number, control_y: number, end_x: number, end_y: number, progress: number): Float64Array;

/**
 * Zero-allocation in-place quadratic motion writing directly into a shared Float64Array buffer:
 * out[0] = x
 * out[1] = y
 * out[2] = angle_deg (in degrees, ready for SVG transform)
 */
export function quadratic_motion_fast(start_x: number, start_y: number, control_x: number, control_y: number, end_x: number, end_y: number, progress: number, out: Float64Array): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly compute_diplomacy_route_frame: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: any) => void;
    readonly great_circle_distance_km: (a: number, b: number, c: number, d: number) => number;
    readonly project_map_point: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number];
    readonly project_route_geometry: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number];
    readonly quadratic_motion: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly quadratic_motion_fast: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: any) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
