/* @ts-self-types="./route_math.d.ts" */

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
 * @param {number} origin_latitude
 * @param {number} origin_longitude
 * @param {number} target_latitude
 * @param {number} target_longitude
 * @param {number} rect_left
 * @param {number} rect_top
 * @param {number} rect_width
 * @param {number} rect_height
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @param {number} scale
 * @param {number} offset_x
 * @param {number} offset_y
 * @param {number} world_css_width
 * @param {number} view_width
 * @param {number} view_height
 * @param {number} curvature
 * @param {number} progress
 * @param {number} now_ms
 * @param {boolean} is_panning
 * @param {Float64Array} out
 */
export function compute_diplomacy_route_frame(origin_latitude, origin_longitude, target_latitude, target_longitude, rect_left, rect_top, rect_width, rect_height, canvas_width, canvas_height, scale, offset_x, offset_y, world_css_width, view_width, view_height, curvature, progress, now_ms, is_panning, out) {
    const val2 = +origin_latitude;
    const val3 = +origin_longitude;
    const val4 = +target_latitude;
    const val5 = +target_longitude;
    const val6 = +rect_left;
    const val7 = +rect_top;
    const val8 = +rect_width;
    const val9 = +rect_height;
    const val10 = +canvas_width;
    const val11 = +canvas_height;
    const val12 = +scale;
    const val13 = +offset_x;
    const val14 = +offset_y;
    const val15 = +world_css_width;
    const val16 = +view_width;
    const val17 = +view_height;
    const val18 = +curvature;
    const val19 = +progress;
    const val20 = +now_ms;
    const val21 = +is_panning;
    var ptr0 = passArrayF64ToWasm0(out, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    wasm.compute_diplomacy_route_frame(val2, val3, val4, val5, val6, val7, val8, val9, val10, val11, val12, val13, val14, val15, val16, val17, val18, val19, val20, val21, ptr0, len0, out);
}

/**
 * @param {number} origin_latitude
 * @param {number} origin_longitude
 * @param {number} target_latitude
 * @param {number} target_longitude
 * @returns {number}
 */
export function great_circle_distance_km(origin_latitude, origin_longitude, target_latitude, target_longitude) {
    const ret = wasm.great_circle_distance_km(origin_latitude, origin_longitude, target_latitude, target_longitude);
    return ret;
}

/**
 * @param {number} latitude
 * @param {number} longitude
 * @param {number} rect_left
 * @param {number} rect_top
 * @param {number} rect_width
 * @param {number} rect_height
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @param {number} scale
 * @param {number} offset_x
 * @param {number} offset_y
 * @param {number} world_css_width
 * @param {number} window_width
 * @returns {Float64Array}
 */
export function project_map_point(latitude, longitude, rect_left, rect_top, rect_width, rect_height, canvas_width, canvas_height, scale, offset_x, offset_y, world_css_width, window_width) {
    const ret = wasm.project_map_point(latitude, longitude, rect_left, rect_top, rect_width, rect_height, canvas_width, canvas_height, scale, offset_x, offset_y, world_css_width, window_width);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * @param {number} origin_latitude
 * @param {number} origin_longitude
 * @param {number} target_latitude
 * @param {number} target_longitude
 * @param {number} rect_left
 * @param {number} rect_top
 * @param {number} rect_width
 * @param {number} rect_height
 * @param {number} canvas_width
 * @param {number} canvas_height
 * @param {number} scale
 * @param {number} offset_x
 * @param {number} offset_y
 * @param {number} world_css_width
 * @param {number} window_width
 * @param {number} curvature
 * @returns {Float64Array}
 */
export function project_route_geometry(origin_latitude, origin_longitude, target_latitude, target_longitude, rect_left, rect_top, rect_width, rect_height, canvas_width, canvas_height, scale, offset_x, offset_y, world_css_width, window_width, curvature) {
    const ret = wasm.project_route_geometry(origin_latitude, origin_longitude, target_latitude, target_longitude, rect_left, rect_top, rect_width, rect_height, canvas_width, canvas_height, scale, offset_x, offset_y, world_css_width, window_width, curvature);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * @param {number} start_x
 * @param {number} start_y
 * @param {number} control_x
 * @param {number} control_y
 * @param {number} end_x
 * @param {number} end_y
 * @param {number} progress
 * @returns {Float64Array}
 */
export function quadratic_motion(start_x, start_y, control_x, control_y, end_x, end_y, progress) {
    const ret = wasm.quadratic_motion(start_x, start_y, control_x, control_y, end_x, end_y, progress);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * Zero-allocation in-place quadratic motion writing directly into a shared Float64Array buffer:
 * out[0] = x
 * out[1] = y
 * out[2] = angle_deg (in degrees, ready for SVG transform)
 * @param {number} start_x
 * @param {number} start_y
 * @param {number} control_x
 * @param {number} control_y
 * @param {number} end_x
 * @param {number} end_y
 * @param {number} progress
 * @param {Float64Array} out
 */
export function quadratic_motion_fast(start_x, start_y, control_x, control_y, end_x, end_y, progress, out) {
    const val2 = +start_x;
    const val3 = +start_y;
    const val4 = +control_x;
    const val5 = +control_y;
    const val6 = +end_x;
    const val7 = +end_y;
    const val8 = +progress;
    var ptr0 = passArrayF64ToWasm0(out, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    wasm.quadratic_motion_fast(val2, val3, val4, val5, val6, val7, val8, ptr0, len0, out);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_680b191e71920dc1: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./route_math_bg.js": import0,
    };
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat64ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('route_math_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
