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
export var ETweenTraceKind;
(function (ETweenTraceKind) {
    ETweenTraceKind[ETweenTraceKind["Start"] = 0] = "Start";
    ETweenTraceKind[ETweenTraceKind["Value"] = 1] = "Value";
    ETweenTraceKind[ETweenTraceKind["StepFire"] = 2] = "StepFire";
    ETweenTraceKind[ETweenTraceKind["Cue"] = 3] = "Cue";
    ETweenTraceKind[ETweenTraceKind["Loop"] = 4] = "Loop";
    ETweenTraceKind[ETweenTraceKind["Complete"] = 5] = "Complete";
    ETweenTraceKind[ETweenTraceKind["Kill"] = 6] = "Kill";
    ETweenTraceKind[ETweenTraceKind["Pause"] = 7] = "Pause";
    ETweenTraceKind[ETweenTraceKind["Resume"] = 8] = "Resume";
    ETweenTraceKind[ETweenTraceKind["Seek"] = 9] = "Seek";
})(ETweenTraceKind || (ETweenTraceKind = {}));
/** Decimal places every traced number is rounded to. Changing it changes every golden. */
export const TWEEN_TRACE_PRECISION = 6;
/** The zero row — spread and override, since no field may be omitted. */
export const TWEEN_TRACE_ENTRY_EMPTY = {
    kind: ETweenTraceKind.Value,
    atMs: 0,
    cursorMs: 0,
    loop: 0,
    stepId: '',
    scopeId: '',
    selector: '',
    property: '',
    channels: ETweenValueChannelFlags.None,
    scalar: 0,
    x: 0,
    y: 0,
    z: 0,
    r: 0,
    g: 0,
    b: 0,
    a: 0,
    phase: ETweenCuePhase.LiveForward,
    flags: ETweenPlaybackFlags.None,
    name: '',
};
/** An empty trace — what `trace(handle)` answers for a handle that never recorded. */
export const TWEEN_TRACE_EMPTY = {
    specId: '',
    handle: '',
    seed: 0,
    entries: [],
};
