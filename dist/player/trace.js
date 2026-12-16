/**
 * The trace recorder.
 *
 * WRITTEN TO DIRECTLY BY THE PLAYBACK, never via an `onValue` subscription. That is the
 * whole point of the file: if the recorder were a subscriber, the number of subscribers
 * and the order they were added in would change the artifact, and a golden would start
 * failing because some unrelated feature subscribed to values.
 *
 * Every number is quantised on the way in, so a row is already canonical when it lands.
 * Serialised as JSONL — one entry per line — so a diff points at the first divergent
 * moment instead of reformatting the whole file.
 */
import { quantize } from '../math/quantize.js';
import { TWEEN_TRACE_ENTRY_EMPTY } from '../types/trace.js';
export class TweenTrace {
    _entries = [];
    _specId;
    _handle;
    _seed;
    constructor(specId, handle, seed) {
        this._specId = specId;
        this._handle = handle;
        this._seed = seed;
    }
    get entries() {
        return this._entries;
    }
    /** A sequence-level row — start, loop, complete, kill, pause, resume, seek, cue. */
    mark(context) {
        this._entries.push({
            ...TWEEN_TRACE_ENTRY_EMPTY,
            kind: context.kind,
            atMs: quantize(context.atMs),
            cursorMs: quantize(context.cursorMs),
            loop: context.loop,
            stepId: context.stepId,
            phase: context.phase,
            flags: context.flags,
            name: context.name,
        });
    }
    /** A value row. The binding is flattened into three strings and the value into eight
     *  numbers, because nested structs diff badly. */
    value(context, binding, value) {
        this._entries.push({
            kind: context.kind,
            atMs: quantize(context.atMs),
            cursorMs: quantize(context.cursorMs),
            loop: context.loop,
            stepId: context.stepId,
            scopeId: binding.scopeId,
            selector: binding.selector,
            property: binding.property,
            channels: value.channels,
            scalar: quantize(value.scalar),
            x: quantize(value.vector.x),
            y: quantize(value.vector.y),
            z: quantize(value.vector.z),
            r: quantize(value.color.r),
            g: quantize(value.color.g),
            b: quantize(value.color.b),
            a: quantize(value.color.a),
            phase: context.phase,
            flags: context.flags,
            name: context.name,
        });
    }
    snapshot() {
        return { specId: this._specId, handle: this._handle, seed: this._seed, entries: [...this._entries] };
    }
    clear() {
        this._entries.length = 0;
    }
}
/** JSONL — one canonical row per line, so a diff points at the first divergence. */
export function traceToJsonl(trace) {
    return trace.entries.map(entry => JSON.stringify(entry)).join('\n');
}
