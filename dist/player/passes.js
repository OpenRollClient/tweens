/**
 * Cursor arithmetic — decomposing a cursor move into within-pass segments.
 *
 * Pure: it answers "given a cursor, a direction and a distance, which pass-local segments
 * does that cover and where does each pass boundary sit". The playback then traverses each
 * segment through the ONE traversal routine, so a move that crosses three loop passes is
 * three ordinary traversals rather than a special case.
 *
 * TWO UNITS, DELIBERATELY DIFFERENT, because the contract's prose uses one word for both:
 *
 *   `seek(ms)`             PASS-LOCAL, clamped to [0, durationMs]. A seek that crossed
 *                          loop boundaries would have to replay every intermediate pass
 *                          of an infinite loop.
 *   `context.startAtMs`    TOTAL. A late joiner three passes into a loop must rejoin on
 *                          the right pass, with that pass's rolls — so it decomposes into
 *                          a pass index plus a local offset.
 */
import { ETweenLoopMode } from '../types/index.js';
/**
 * Segments produced per `advance` before the engine gives up.
 *
 * A pass of zero length would otherwise spin forever: every forward move immediately hits
 * the boundary, loops, and hits it again. The cap makes that a bounded no-op rather than a
 * hang, and it truncates identically on every peer.
 */
export const TWEEN_MAX_PASSES_PER_ADVANCE = 64;
/** 1 when another pass is allowed after `passIndex`. `loops: -1` = forever. */
export function hasNextPass(loops, passIndex) {
    if (loops < 0)
        return 1;
    return passIndex < loops ? 1 : 0;
}
/**
 * Where a pass starts, given the direction it will run in.
 *
 * `Continue` behaves like `Restart` at the TIMELINE level — the "accumulated offset" it
 * describes is a value concern (a `Relative` step re-reads its base each pass and so
 * drifts), not a cursor concern. Making the cursor itself continue would mean a pass whose
 * geometry no longer matches its own timeline.
 */
export function passEntryCursor(durationMs, direction) {
    return direction >= 0 ? 0 : durationMs;
}
/** Direction the next pass runs in. Ping-pong is the only mode that flips. */
export function nextPassDirection(mode, direction) {
    return mode === ETweenLoopMode.PingPong ? -direction : direction;
}
/**
 * Decompose a TOTAL offset (`context.startAtMs`) into a pass index and a pass-local
 * offset, so a late joiner lands on the pass whose rolls the original player got.
 */
export function decomposeTotal(totalMs, durationMs, loops) {
    if (!(durationMs > 0))
        return { passIndex: 0, localMs: 0, overrun: 0 };
    if (totalMs <= 0)
        return { passIndex: 0, localMs: 0, overrun: 0 };
    const passIndex = Math.floor(totalMs / durationMs);
    const localMs = totalMs - passIndex * durationMs;
    if (loops >= 0 && passIndex > loops)
        return { passIndex: loops, localMs: durationMs, overrun: 1 };
    return { passIndex, localMs, overrun: 0 };
}
/**
 * The next within-pass segment of a move, clamped to this pass.
 *
 * ONE segment rather than a precomputed list, because the timeline is recompiled at every
 * pass boundary: the next pass re-takes its rolls and may therefore have a DIFFERENT
 * duration, so a list computed against the current pass's length would silently place
 * later segments wrong. The caller loops, and `boundary` tells it a pass ended here — it
 * alone knows whether that is a loop or a completion.
 */
export function nextSegment(cursorMs, remainingMs, direction, durationMs) {
    if (direction >= 0) {
        const room = durationMs - cursorMs;
        if (remainingMs < room)
            return { fromMs: cursorMs, toMs: cursorMs + remainingMs, direction, boundary: 0 };
        return { fromMs: cursorMs, toMs: durationMs, direction, boundary: 1 };
    }
    if (remainingMs < cursorMs)
        return { fromMs: cursorMs, toMs: cursorMs - remainingMs, direction, boundary: 0 };
    return { fromMs: cursorMs, toMs: 0, direction, boundary: 1 };
}
/** How much of a move a segment consumed. */
export function segmentCost(segment) {
    return Math.abs(segment.toMs - segment.fromMs);
}
