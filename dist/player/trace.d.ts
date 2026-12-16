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
import type { ETweenCuePhase, ETweenPlaybackFlags, ITweenBinding, ITweenValue } from '../types/index.js';
import type { ETweenTraceKind, ITweenTrace, ITweenTraceEntry } from '../types/trace.js';
/** Everything a row needs that is not the value itself. */
export interface ITweenTraceContext {
    kind: ETweenTraceKind;
    atMs: number;
    cursorMs: number;
    loop: number;
    stepId: string;
    phase: ETweenCuePhase;
    flags: ETweenPlaybackFlags;
    name: string;
}
export declare class TweenTrace {
    private readonly _entries;
    private readonly _specId;
    private readonly _handle;
    private readonly _seed;
    constructor(specId: string, handle: string, seed: number);
    get entries(): readonly ITweenTraceEntry[];
    /** A sequence-level row — start, loop, complete, kill, pause, resume, seek, cue. */
    mark(context: ITweenTraceContext): void;
    /** A value row. The binding is flattened into three strings and the value into eight
     *  numbers, because nested structs diff badly. */
    value(context: ITweenTraceContext, binding: ITweenBinding, value: ITweenValue): void;
    snapshot(): ITweenTrace;
    clear(): void;
}
/** JSONL — one canonical row per line, so a diff points at the first divergence. */
export declare function traceToJsonl(trace: ITweenTrace): string;
