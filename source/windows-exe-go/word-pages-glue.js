let wasm_bindgen = (function(exports) {
    let script_src;
    if (typeof document !== 'undefined' && document.currentScript !== null) {
        script_src = new URL(document.currentScript.src, location.href).toString();
    }

    class Drawn {
        static __wrap(ptr) {
            const obj = Object.create(Drawn.prototype);
            obj.__wbg_ptr = ptr;
            DrawnFinalization.register(obj, obj.__wbg_ptr, obj);
            return obj;
        }
        __destroy_into_raw() {
            const ptr = this.__wbg_ptr;
            this.__wbg_ptr = 0;
            DrawnFinalization.unregister(this);
            return ptr;
        }
        free() {
            const ptr = this.__destroy_into_raw();
            wasm.__wbg_drawn_free(ptr, 0);
        }
        /**
         * Once: the pixels are handed over, not copied.
         * @returns {Uint8Array}
         */
        take() {
            const ret = wasm.drawn_take(this.__wbg_ptr);
            var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            return v1;
        }
        /**
         * @returns {number}
         */
        get height() {
            const ret = wasm.__wbg_get_drawn_height(this.__wbg_ptr);
            return ret >>> 0;
        }
        /**
         * @returns {number}
         */
        get width() {
            const ret = wasm.__wbg_get_drawn_width(this.__wbg_ptr);
            return ret >>> 0;
        }
        /**
         * @param {number} arg0
         */
        set height(arg0) {
            wasm.__wbg_set_drawn_height(this.__wbg_ptr, arg0);
        }
        /**
         * @param {number} arg0
         */
        set width(arg0) {
            wasm.__wbg_set_drawn_width(this.__wbg_ptr, arg0);
        }
    }
    if (Symbol.dispose) Drawn.prototype[Symbol.dispose] = Drawn.prototype.free;
    exports.Drawn = Drawn;

    class Engine {
        __destroy_into_raw() {
            const ptr = this.__wbg_ptr;
            this.__wbg_ptr = 0;
            EngineFinalization.unregister(this);
            return ptr;
        }
        free() {
            const ptr = this.__destroy_into_raw();
            wasm.__wbg_engine_free(ptr, 0);
        }
        /**
         * The first pages of a long document, before the whole is laid out: of its first `blocks`
         * only. [`Engine::layout`] then uses what was measured here.
         * @param {number} blocks
         * @returns {Float32Array}
         */
        begin(blocks) {
            const ret = wasm.engine_begin(this.__wbg_ptr, blocks);
            var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            return v1;
        }
        /**
         * Page, x, top and height of the caret. `near` is the page to prefer, for a repeated heading.
         * @param {Uint32Array} path
         * @param {number} off
         * @param {number} near
         * @returns {Float32Array | undefined}
         */
        caret(path, off, near) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_caret(this.__wbg_ptr, ptr0, len0, off, near);
            let v2;
            if (ret[0] !== 0) {
                v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
                wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            }
            return v2;
        }
        /**
         * The pages that are not as they were at the last call, or nothing when all may have changed.
         * @returns {Uint32Array | undefined}
         */
        changed() {
            const ret = wasm.engine_changed(this.__wbg_ptr);
            let v1;
            if (ret[0] !== 0) {
                v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
                wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            }
            return v1;
        }
        /**
         * A page as RGBA, row by row. The paper covers it, so nothing in it is transparent.
         * @param {number} page
         * @param {number} scale
         * @returns {Drawn | undefined}
         */
        draw(page, scale) {
            const ret = wasm.engine_draw(this.__wbg_ptr, page, scale);
            return ret === 0 ? undefined : Drawn.__wrap(ret);
        }
        /**
         * The same in the note at place `nth` in the text, whose text is `had`. Offsets count from
         * the note's first letter, and one for the end of each of its paragraphs. False also when the
         * note here has another text.
         * @param {number} nth
         * @param {string} had
         * @param {number} off
         * @param {number} del
         * @param {string} text
         * @param {number} like
         * @returns {boolean}
         */
        editNote(nth, had, off, del, text, like) {
            const ptr0 = passStringToWasm0(had, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            const ret = wasm.engine_editNote(this.__wbg_ptr, nth, ptr0, len0, off, del, ptr1, len1, like);
            return ret !== 0;
        }
        /**
         * Put `text` in place of the `del` units at `off`, in the look of the letter that ends at
         * `like_off` of the paragraph `like`. False when it cannot be done here: an object stands in
         * what is deleted.
         * @param {Uint32Array} path
         * @param {number} off
         * @param {number} del
         * @param {string} text
         * @param {Uint32Array} like
         * @param {number} like_off
         * @returns {boolean}
         */
        edit(path, off, del, text, like, like_off) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            const ptr2 = passArray32ToWasm0(like, wasm.__wbindgen_malloc);
            const len2 = WASM_VECTOR_LEN;
            const ret = wasm.engine_edit(this.__wbg_ptr, ptr0, len0, off, del, ptr1, len1, ptr2, len2, like_off);
            return ret !== 0;
        }
        /**
         * After new fonts: nothing measured with the old ones stays.
         */
        forget() {
            wasm.engine_forget(this.__wbg_ptr);
        }
        /**
         * The place in the text nearest to a point of a page: `{path, off, note}`. `note` is the place
         * of a note in the text, counted from 0, when the point is in the note and not in the body.
         * @param {number} page
         * @param {number} x
         * @param {number} y
         * @returns {string | undefined}
         */
        hit(page, x, y) {
            const ret = wasm.engine_hit(this.__wbg_ptr, page, x, y);
            let v1;
            if (ret[0] !== 0) {
                v1 = getStringFromWasm0(ret[0], ret[1]);
                wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            }
            return v1;
        }
        /**
         * The paragraph after this one continues it, in the look of this one. False when it cannot be
         * done here.
         * @param {Uint32Array} path
         * @returns {boolean}
         */
        join(path) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_join(this.__wbg_ptr, ptr0, len0);
            return ret !== 0;
        }
        /**
         * Lay out, and return the width, height and shown number of every page.
         * @returns {Float32Array}
         */
        layout() {
            const ret = wasm.engine_layout(this.__wbg_ptr);
            var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            return v1;
        }
        /**
         * The offsets where the line of a place begins and ends.
         * @param {Uint32Array} path
         * @param {number} off
         * @param {number} near
         * @returns {Uint32Array | undefined}
         */
        lineEnds(path, off, near) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_lineEnds(this.__wbg_ptr, ptr0, len0, off, near);
            let v2;
            if (ret[0] !== 0) {
                v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
                wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            }
            return v2;
        }
        /**
         * The place one line up or down, at `x` of the page when one is given: `{path, off, x, page}`.
         * @param {Uint32Array} path
         * @param {number} off
         * @param {number | null | undefined} x
         * @param {boolean} down
         * @param {number} near
         * @returns {string | undefined}
         */
        line(path, off, x, down, near) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_line(this.__wbg_ptr, ptr0, len0, off, isLikeNone(x) ? Number.MAX_SAFE_INTEGER : Math.fround(x), down, near);
            let v2;
            if (ret[0] !== 0) {
                v2 = getStringFromWasm0(ret[0], ret[1]);
                wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            }
            return v2;
        }
        /**
         * The marked text: page, x, y, width and height of each piece.
         * @param {Uint32Array} from
         * @param {number} a
         * @param {Uint32Array} to
         * @param {number} b
         * @returns {Float32Array}
         */
        marked(from, a, to, b) {
            const ptr0 = passArray32ToWasm0(from, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ptr1 = passArray32ToWasm0(to, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            const ret = wasm.engine_marked(this.__wbg_ptr, ptr0, len0, a, ptr1, len1, b);
            var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            return v3;
        }
        /**
         * The fonts the text asks for and did not get.
         * @returns {string[]}
         */
        missingFonts() {
            const ret = wasm.engine_missingFonts(this.__wbg_ptr);
            var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
            return v1;
        }
        constructor() {
            const ret = wasm.engine_new();
            this.__wbg_ptr = ret;
            EngineFinalization.register(this, this.__wbg_ptr, this);
            return this;
        }
        /**
         * The same of the object at a place in the text, or nothing when no object stands there.
         * @param {Uint32Array} path
         * @param {number} off
         * @param {number} near
         * @returns {string | undefined}
         */
        objectAt(path, off, near) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_objectAt(this.__wbg_ptr, ptr0, len0, off, near);
            let v2;
            if (ret[0] !== 0) {
                v2 = getStringFromWasm0(ret[0], ret[1]);
                wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            }
            return v2;
        }
        /**
         * The picture, shape or text box of the body that a press grabs. `inside` tells that the press
         * is on the text of a text box, which grabs it only at its border. `origin` is the place that
         * offsets from the column and the paragraph are counted from.
         * @param {number} page
         * @param {number} x
         * @param {number} y
         * @returns {string | undefined}
         */
        object(page, x, y) {
            const ret = wasm.engine_object(this.__wbg_ptr, page, x, y);
            let v1;
            if (ret[0] !== 0) {
                v1 = getStringFromWasm0(ret[0], ret[1]);
                wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            }
            return v1;
        }
        /**
         * Take a new state of the document. A paragraph that did not change keeps its layout.
         * @param {Uint8Array} docx
         */
        open(docx) {
            const ptr0 = passArray8ToWasm0(docx, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_open(this.__wbg_ptr, ptr0, len0);
            if (ret[1]) {
                throw takeFromExternrefTable0(ret[0]);
            }
        }
        /**
         * The paragraphs of the body in reading order: `[[path, text, objects], …]`. Every object in
         * the text is U+FFFC, and `objects` tells what each of them shows: a picture or a note mark
         * U+FFFC again, a field its result, and a bookmark nothing.
         * @returns {string}
         */
        paragraphs() {
            let deferred1_0;
            let deferred1_1;
            try {
                const ret = wasm.engine_paragraphs(this.__wbg_ptr);
                deferred1_0 = ret[0];
                deferred1_1 = ret[1];
                return getStringFromWasm0(ret[0], ret[1]);
            } finally {
                wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
            }
        }
        /**
         * The pages as a PDF for printing, with real text and vector drawings, as `draw` shows them.
         * @param {string} title
         * @returns {Uint8Array}
         */
        pdf(title) {
            const ptr0 = passStringToWasm0(title, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_pdf(this.__wbg_ptr, ptr0, len0);
            if (ret[3]) {
                throw takeFromExternrefTable0(ret[2]);
            }
            var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
            return v2;
        }
        /**
         * Enter: the paragraph ends at `off`, and the rest of it is a new one after it. False when it
         * cannot be done here.
         * @param {Uint32Array} path
         * @param {number} off
         * @returns {boolean}
         */
        split(path, off) {
            const ptr0 = passArray32ToWasm0(path, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.engine_split(this.__wbg_ptr, ptr0, len0, off);
            return ret !== 0;
        }
    }
    if (Symbol.dispose) Engine.prototype[Symbol.dispose] = Engine.prototype.free;
    exports.Engine = Engine;

    /**
     * @param {Uint8Array} bytes
     * @returns {number}
     */
    function addFont(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.addFont(ptr0, len0);
        return ret >>> 0;
    }
    exports.addFont = addFont;

    /**
     * @param {string} family
     * @returns {boolean}
     */
    function hasFont(family) {
        const ptr0 = passStringToWasm0(family, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hasFont(ptr0, len0);
        return ret !== 0;
    }
    exports.hasFont = hasFont;
    function __wbg_get_imports() {
        const import0 = {
            __proto__: null,
            __wbg_Error_30c8987f7c2ed4e2: function(arg0, arg1) {
                const ret = Error(getStringFromWasm0(arg0, arg1));
                return ret;
            },
            __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
                throw new Error(getStringFromWasm0(arg0, arg1));
            },
            __wbg_getRandomValues_436a51d0629d84e1: function() { return handleError(function (arg0, arg1) {
                globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
            }, arguments); },
            __wbg_now_aa4ccb83129e9e55: function() {
                const ret = Date.now();
                return ret;
            },
            __wbindgen_generic_0000000000000001: function(arg0, arg1) {
                // Cast intrinsic for `Ref(String) -> Externref`.
                const ret = getStringFromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_init_externref_table: function() {
                const table = wasm.__wbindgen_externrefs;
                const offset = table.grow(4);
                table.set(0, undefined);
                table.set(offset + 0, undefined);
                table.set(offset + 1, null);
                table.set(offset + 2, true);
                table.set(offset + 3, false);
            },
        };
        return {
            __proto__: null,
            "./glue_bg.js": import0,
        };
    }

    const DrawnFinalization = (typeof FinalizationRegistry === 'undefined')
        ? { register: () => {}, unregister: () => {} }
        : new FinalizationRegistry(ptr => wasm.__wbg_drawn_free(ptr, 1));
    const EngineFinalization = (typeof FinalizationRegistry === 'undefined')
        ? { register: () => {}, unregister: () => {} }
        : new FinalizationRegistry(ptr => wasm.__wbg_engine_free(ptr, 1));

    function addToExternrefTable0(obj) {
        const idx = wasm.__externref_table_alloc();
        wasm.__wbindgen_externrefs.set(idx, obj);
        return idx;
    }

    function getArrayF32FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
    }

    function getArrayJsValueFromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        const mem = getDataViewMemory0();
        const result = [];
        for (let i = ptr; i < ptr + 4 * len; i += 4) {
            result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
        }
        wasm.__externref_drop_slice(ptr, len);
        return result;
    }

    function getArrayU32FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
    }

    function getArrayU8FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
    }

    let cachedDataViewMemory0 = null;
    function getDataViewMemory0() {
        if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
            cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
        }
        return cachedDataViewMemory0;
    }

    let cachedFloat32ArrayMemory0 = null;
    function getFloat32ArrayMemory0() {
        if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
            cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
        }
        return cachedFloat32ArrayMemory0;
    }

    function getStringFromWasm0(ptr, len) {
        return decodeText(ptr >>> 0, len);
    }

    let cachedUint32ArrayMemory0 = null;
    function getUint32ArrayMemory0() {
        if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
            cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
        }
        return cachedUint32ArrayMemory0;
    }

    let cachedUint8ArrayMemory0 = null;
    function getUint8ArrayMemory0() {
        if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
            cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
        }
        return cachedUint8ArrayMemory0;
    }

    function handleError(f, args) {
        try {
            return f.apply(this, args);
        } catch (e) {
            const idx = addToExternrefTable0(e);
            wasm.__wbindgen_exn_store(idx);
        }
    }

    function isLikeNone(x) {
        return x === undefined || x === null;
    }

    function passArray32ToWasm0(arg, malloc) {
        const ptr = malloc(arg.length * 4, 4) >>> 0;
        getUint32ArrayMemory0().set(arg, ptr / 4);
        WASM_VECTOR_LEN = arg.length;
        return ptr;
    }

    function passArray8ToWasm0(arg, malloc) {
        const ptr = malloc(arg.length * 1, 1) >>> 0;
        getUint8ArrayMemory0().set(arg, ptr / 1);
        WASM_VECTOR_LEN = arg.length;
        return ptr;
    }

    function passStringToWasm0(arg, malloc, realloc) {
        if (realloc === undefined) {
            const buf = cachedTextEncoder.encode(arg);
            const ptr = malloc(buf.length, 1) >>> 0;
            getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
            WASM_VECTOR_LEN = buf.length;
            return ptr;
        }

        let len = arg.length;
        let ptr = malloc(len, 1) >>> 0;

        const mem = getUint8ArrayMemory0();

        let offset = 0;

        for (; offset < len; offset++) {
            const code = arg.charCodeAt(offset);
            if (code > 0x7F) break;
            mem[ptr + offset] = code;
        }
        if (offset !== len) {
            if (offset !== 0) {
                arg = arg.slice(offset);
            }
            ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
            const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
            const ret = cachedTextEncoder.encodeInto(arg, view);

            offset += ret.written;
            ptr = realloc(ptr, len, offset, 1) >>> 0;
        }

        WASM_VECTOR_LEN = offset;
        return ptr;
    }

    function takeFromExternrefTable0(idx) {
        const value = wasm.__wbindgen_externrefs.get(idx);
        wasm.__externref_table_dealloc(idx);
        return value;
    }

    let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
    cachedTextDecoder.decode();
    function decodeText(ptr, len) {
        return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
    }

    const cachedTextEncoder = new TextEncoder();

    if (!('encodeInto' in cachedTextEncoder)) {
        cachedTextEncoder.encodeInto = function (arg, view) {
            const buf = cachedTextEncoder.encode(arg);
            view.set(buf);
            return {
                read: arg.length,
                written: buf.length
            };
        };
    }

    let WASM_VECTOR_LEN = 0;

    let wasmModule, wasmInstance, wasm;
    function __wbg_finalize_init(instance, module) {
        wasmInstance = instance;
        wasm = instance.exports;
        wasmModule = module;
        cachedDataViewMemory0 = null;
        cachedFloat32ArrayMemory0 = null;
        cachedUint32ArrayMemory0 = null;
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

    async function __wbg_init(module_or_path) {
        if (wasm !== undefined) return wasm;


        if (module_or_path !== undefined) {
            if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
                ({module_or_path} = module_or_path)
            } else {
                console.warn('using deprecated parameters for the initialization function; pass a single object instead')
            }
        }

        if (module_or_path === undefined && script_src !== undefined) {
            module_or_path = script_src.replace(/\.js$/, "_bg.wasm");
        }
        const imports = __wbg_get_imports();

        if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
            module_or_path = fetch(module_or_path);
        }

        const { instance, module } = await __wbg_load(await module_or_path, imports);

        return __wbg_finalize_init(instance, module);
    }

    return Object.assign(__wbg_init, { initSync }, exports);
})({ __proto__: null });
