/**
 * The value trace — the artifact a golden test compares, not a log.
 *
 * A sibling of `types/index.ts` rather than part of it, so the shipped T0 contract file
 * stays byte-stable while tests and future replay tooling still import a public shape
 * (precedent: `scenarios/types/user.ts`).
 *
 * Three properties make it an artifact:
 *
 * - FLAT. No nesting and no optional fields, so `JSON.stringify` is canonical and a
 *   line-by-line diff points at the first divergence rather than at a reordered object.
 * - PLAY-RELATIVE. `atMs` counts from the moment this play began, never `orc.time.now()`,
 *   so a trace does not depend on when the process started.
 * - QUANTISED. Every number passes through `math/quantize.ts` at `TWEEN_TRACE_PRECISION`
 *   decimals. `Math.sin`/`pow`/`exp` are implementation-defined in ECMAScript, so the
 *   transcendental easings (Sinusoidal, Exponential, Elastic) are NOT bit-stable across
 *   engines; rounding is what buys the cross-platform comparison the plan promises.
 *
 * The recorder is written to DIRECTLY by the playback, never through an `onValue`
 * subscription — subscriber count and subscriber order must not reach the artifact.
 */
import { ETweenCuePhase, ETweenPlaybackFlags, ETweenValueChannelFlags } from './index.js';
/** What produced a row. Ordered by when it can first appear in a play. */
export declare enum ETweenTraceKind {
    Start = 0,
    Value = 1,
    StepFire = 2,
    Cue = 3,
    Loop = 4,
    Complete = 5,
    Kill = 6,
    Pause = 7,
    Resume = 8,
    Seek = 9
}
/**
 * One canonical row. The binding is FLATTENED into three strings and the value into
 * eight numbers, because nested structs diff badly and a missing field would make two
 * rows incomparable.
 */
export interface ITweenTraceEntry {
    kind: ETweenTraceKind;
    /** Ms since this play began, quantised. Never session time. */
    atMs: number;
    /** Pass-local cursor at the moment the row was written. */
    cursorMs: number;
    /** Loop pass index; 0 = the first pass. */
    loop: number;
    /** '' for sequence-level rows. */
    stepId: string;
    scopeId: string;
    selector: string;
    property: string;
    channels: ETweenValueChannelFlags;
    scalar: number;
    x: number;
    y: number;
    z: number;
    r: number;
    g: number;
    b: number;
    a: number;
    phase: ETweenCuePhase;
    flags: ETweenPlaybackFlags;
    /** Cue name for `Cue` rows, '' otherwise. */
    name: string;
}
export interface ITweenTrace {
    specId: string;
    handle: string;
    /** The play stream's seed — two traces with different seeds are not comparable. */
    seed: number;
    entries: ITweenTraceEntry[];
}
/** Decimal places every traced number is rounded to. Changing it changes every golden. */
export declare const TWEEN_TRACE_PRECISION: number;
/** The zero row — spread and override, since no field may be omitted. */
export declare const TWEEN_TRACE_ENTRY_EMPTY: ITweenTraceEntry;
/** An empty trace — what `trace(handle)` answers for a handle that never recorded. */
export declare const TWEEN_TRACE_EMPTY: ITweenTrace;
