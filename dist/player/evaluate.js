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
import { TWEEN_NONE } from '../compile/types.js';
import { ETweenDirectionCondition, ETweenPlayDirection } from '../types/index.js';
/**
 * Hard cap on occurrences reported for one step in one traversal.
 *
 * A seek across a long pass containing a 1 ms-period repeat could otherwise materialise
 * millions of entries. The cap is deterministic (it truncates the same way on every peer)
 * and far above anything an authored sequence reaches.
 */
export const TWEEN_MAX_CROSSINGS = 4096;
/** Distance from one occurrence's start to the next. 0 means the step has one slot. */
export function periodOf(step) {
    return step.resolvedDurationMs + step.gapMs;
}
export function occurrenceStart(step, occurrence) {
    return step.startMs + occurrence * periodOf(step);
}
export function occurrenceEnd(step, occurrence) {
    return occurrenceStart(step, occurrence) + step.resolvedDurationMs;
}
function lastOccurrence(step) {
    return step.occurrences === TWEEN_NONE ? Number.MAX_SAFE_INTEGER : step.occurrences - 1;
}
/**
 * Occurrence indices whose instant `base + k*period` lies in the traversed interval.
 *
 * Closed-form rather than iterated: this is the arithmetic that keeps an unbounded step
 * (`repeats: -1`) addressable without ever expanding it.
 */
function crossedInstants(base, period, lastIndex, fromMs, toMs, direction) {
    const out = [];
    if (period <= 0) {
        const hit = direction >= 0 ? base > fromMs && base <= toMs : base >= toMs && base < fromMs;
        if (hit)
            out.push(0);
        return out;
    }
    if (direction >= 0) {
        const first = Math.max(0, Math.floor((fromMs - base) / period) + 1);
        const last = Math.min(lastIndex, Math.floor((toMs - base) / period));
        for (let k = first; k <= last && out.length < TWEEN_MAX_CROSSINGS; k += 1)
            out.push(k);
        return out;
    }
    const low = Math.max(0, Math.ceil((toMs - base) / period));
    const high = Math.min(lastIndex, Math.ceil((fromMs - base) / period) - 1);
    for (let k = high; k >= low && out.length < TWEEN_MAX_CROSSINGS; k -= 1)
        out.push(k);
    return out;
}
/**
 * The occurrence live at `cursorMs`, or -1.
 *
 * A zero-length window is never "active" — it is reported by the terminal set instead, at
 * progress 1. That is what makes an Instant step fire exactly once and emit exactly one
 * value, rather than being both active and terminal on the same tick.
 */
export function activeOccurrenceAt(step, cursorMs) {
    if (cursorMs < step.startMs)
        return TWEEN_NONE;
    if (step.resolvedDurationMs <= 0)
        return TWEEN_NONE;
    const period = periodOf(step);
    if (period <= 0)
        return TWEEN_NONE;
    const k = Math.floor((cursorMs - step.startMs) / period);
    if (k < 0)
        return TWEEN_NONE;
    if (step.occurrences !== TWEEN_NONE && k >= step.occurrences)
        return TWEEN_NONE;
    const local = cursorMs - occurrenceStart(step, k);
    if (local < 0 || local >= step.resolvedDurationMs)
        return TWEEN_NONE;
    return k;
}
/** Raw progress of an occurrence at a cursor, clamped to 0..1. */
export function progressAt(step, occurrence, cursorMs) {
    if (step.resolvedDurationMs <= 0)
        return 1;
    const local = cursorMs - occurrenceStart(step, occurrence);
    if (local <= 0)
        return 0;
    if (local >= step.resolvedDurationMs)
        return 1;
    return local / step.resolvedDurationMs;
}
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
export function runsForward(playDirection, direction) {
    switch (playDirection) {
        case ETweenPlayDirection.OppositeSequence:
            return 0;
        case ETweenPlayDirection.AlwaysNormal:
            return direction >= 0 ? 1 : 0;
        case ETweenPlayDirection.AlwaysRewind:
            return direction >= 0 ? 0 : 1;
        case ETweenPlayDirection.FollowSequence:
        default:
            return 1;
    }
}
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
export function directionAllows(condition, direction) {
    switch (condition) {
        case ETweenDirectionCondition.ForwardOnly:
            return direction >= 0 ? 1 : 0;
        case ETweenDirectionCondition.BackwardOnly:
            return direction < 0 ? 1 : 0;
        case ETweenDirectionCondition.Always:
        default:
            return 1;
    }
}
/** Apply the play-direction transform to a raw progress. */
export function orientProgress(step, progress, direction) {
    return runsForward(step.timing.playDirection, direction) === 1 ? progress : 1 - progress;
}
function sortAscending(refs) {
    refs.sort((a, b) => (a.atMs !== b.atMs ? a.atMs - b.atMs : a.compiledIndex - b.compiledIndex));
}
function sortDescending(refs) {
    refs.sort((a, b) => (a.atMs !== b.atMs ? b.atMs - a.atMs : b.compiledIndex - a.compiledIndex));
}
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
export function planTraversal(timeline, fromMs, toMs, direction) {
    const terminals = [];
    const actives = [];
    const triggers = [];
    for (const step of timeline.steps) {
        if (directionAllows(step.timing.directionCondition, direction) === 0)
            continue;
        const period = periodOf(step);
        const lastIndex = lastOccurrence(step);
        // Triggers are always the occurrence STARTS: that is the instant a step "fires",
        // forwards or backwards.
        for (const k of crossedInstants(step.startMs, period, lastIndex, fromMs, toMs, direction)) {
            triggers.push({ compiledIndex: step.compiledIndex, occurrence: k, atMs: occurrenceStart(step, k), progress: direction >= 0 ? 0 : 1 });
        }
        // Terminals are the ends going forward and the starts going backward — the boundary
        // the cursor left the window through.
        const terminalBase = direction >= 0 ? step.startMs + step.resolvedDurationMs : step.startMs;
        for (const k of crossedInstants(terminalBase, period, lastIndex, fromMs, toMs, direction)) {
            terminals.push({
                compiledIndex: step.compiledIndex,
                occurrence: k,
                atMs: direction >= 0 ? occurrenceEnd(step, k) : occurrenceStart(step, k),
                progress: direction >= 0 ? 1 : 0,
            });
        }
        const active = activeOccurrenceAt(step, toMs);
        if (active === TWEEN_NONE)
            continue;
        actives.push({ compiledIndex: step.compiledIndex, occurrence: active, atMs: occurrenceStart(step, active), progress: progressAt(step, active, toMs) });
    }
    if (direction >= 0) {
        sortAscending(terminals);
        sortAscending(triggers);
    }
    else {
        sortDescending(terminals);
        sortDescending(triggers);
    }
    sortAscending(actives);
    return { terminals, actives, triggers };
}
