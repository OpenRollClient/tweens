/**
 * The pure sampler — where "seek == play" actually lives.
 *
 * THE VALUE TRACE IS A PURE FUNCTION OF (TIMELINE, CURSOR). Playing is repeated seeking:
 * `advance(delta)` is `seekTo(cursor + delta*direction)`, so there is exactly one
 * traversal routine and live playback differs from scrubbing only in the phase argument.
 * The guarantee is structural rather than tested-into-existence — there is no second code
 * path that could drift.
 *
 * A traversal produces three ordered sets, and the ORDER IS CONTRACT:
 *
 *   1. TERMINAL CATCH-UP. Every occurrence whose window was passed inside the traversed
 *      interval, applied at exactly progress 1 forward (0 backward). Without this, a
 *      step's last emitted value is wherever the 16.7 ms grid happened to land, and two
 *      runs at different deltas diverge on the final value. This is the classic
 *      trace-mismatch bug and it is why the set exists at all.
 *   2. ACTIVE occurrences at the target cursor, ascending `(startMs, compiledIndex)`.
 *   3. EDGE fires in trigger order — ascending forward, descending backward.
 *
 * Values before edges, so a `veil.opaque` subscriber sees the world already at the cued
 * state. Ordering is by COMPILED index, never spec index (prepend and insert reorder that)
 * and never Map iteration order.
 *
 * INTERVALS ARE HALF-OPEN AND ASYMMETRIC BY ONE END: forward crosses `(from, to]`,
 * backward crosses `[to, from)`. The cursor is seeded one millisecond outside the pass on
 * entry, so an instant at exactly 0 (or exactly `durationMs`) is crossed exactly once,
 * with no special case anywhere. Playing forward at 60 Hz crosses each instant once; a
 * single seek from 0 to t crosses all of them in one interval — the same set, in the same
 * order.
 */
import type { ITweenTimeline, ITweenTimelineStep } from '../compile/types.js';
import { ETweenDirectionCondition, ETweenPlayDirection } from '../types/index.js';
/**
 * Hard cap on occurrences reported for one step in one traversal.
 *
 * A seek across a long pass containing a 1 ms-period repeat could otherwise materialise
 * millions of entries. The cap is deterministic (it truncates the same way on every peer)
 * and far above anything an authored sequence reaches.
 */
export declare const TWEEN_MAX_CROSSINGS: number;
/** One addressed occurrence, with the raw progress before the play-direction transform. */
export interface ITweenOccurrenceRef {
    compiledIndex: number;
    occurrence: number;
    /** The instant this reference belongs to, pass-local. */
    atMs: number;
    /** Raw progress 0..1, before `ETweenPlayDirection` is applied. */
    progress: number;
}
export interface ITweenTraversalPlan {
    terminals: ITweenOccurrenceRef[];
    actives: ITweenOccurrenceRef[];
    triggers: ITweenOccurrenceRef[];
}
/** Distance from one occurrence's start to the next. 0 means the step has one slot. */
export declare function periodOf(step: ITweenTimelineStep): number;
export declare function occurrenceStart(step: ITweenTimelineStep, occurrence: number): number;
export declare function occurrenceEnd(step: ITweenTimelineStep, occurrence: number): number;
/**
 * The occurrence live at `cursorMs`, or -1.
 *
 * A zero-length window is never "active" — it is reported by the terminal set instead, at
 * progress 1. That is what makes an Instant step fire exactly once and emit exactly one
 * value, rather than being both active and terminal on the same tick.
 */
export declare function activeOccurrenceAt(step: ITweenTimelineStep, cursorMs: number): number;
/** Raw progress of an occurrence at a cursor, clamped to 0..1. */
export declare function progressAt(step: ITweenTimelineStep, occurrence: number, cursorMs: number): number;
/**
 * Whether a step's own progress runs forward, composing `ETweenPlayDirection` with the
 * cursor direction rather than fighting it.
 *
 * THE INPUT IS ALREADY DIRECTION-AWARE, which is the trap this function existed to fall
 * into: `progressAt` is POSITIONAL, so it already decreases as the playhead comes back
 * down. `FollowSequence` — the step runs the way the sequence runs — is therefore the
 * IDENTITY, and inverting it on a backward traversal made a rewind play the step forward in
 * wall time while its sequence ran backward. It also broke seek-equals-play for every step
 * nobody configured: `seek(80)` reached from above answered `1 - p` where playing to 80
 * answered `p`.
 *
 * The direction-sensitive pair is the OTHER one. `AlwaysNormal` promises the step is always
 * seen reading 0 → 1 in wall time, so while the cursor descends it must mirror; likewise
 * `AlwaysRewind` in the other direction.
 */
export declare function runsForward(playDirection: ETweenPlayDirection, direction: number): number;
/**
 * 1 when the cursor is moving a way this step is allowed to play.
 *
 * A PROPERTY OF THE TRAVERSAL, NOT OF THE OCCURRENCE, and that is why it is resolved here
 * rather than inside `admit`. Admission is memoised per occurrence — the mechanism that
 * makes cooldown and `maxPlays` seekable — so folding the direction condition into that
 * memo answered "yes, it played" to a backward crossing of an occurrence already admitted
 * going forward, and a `ForwardOnly` step fired while rewinding.
 *
 * A refused step drops out of the plan ENTIRELY: no value, no edge, and no admission
 * consumed, so its `maxPlays` budget is untouched by the passes it sat out.
 */
export declare function directionAllows(condition: ETweenDirectionCondition, direction: number): number;
/** Apply the play-direction transform to a raw progress. */
export declare function orientProgress(step: ITweenTimelineStep, progress: number, direction: number): number;
/**
 * Plan one traversal from `fromMs` to `toMs`.
 *
 * Pure: it reads the timeline and nothing else. Admission (chance, cooldown, `maxPlays`,
 * the intensity gate) is NOT decided here — that is history, and it lives in
 * `player/edges.ts` where it can be memoised per occurrence.
 *
 * The DIRECTION CONDITION is decided here, though, because it is a property of this
 * traversal rather than of the occurrence: a step the cursor is not allowed to play in this
 * direction is simply not in the plan.
 */
export declare function planTraversal(timeline: ITweenTimeline, fromMs: number, toMs: number, direction: number): ITweenTraversalPlan;
