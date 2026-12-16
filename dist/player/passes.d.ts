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
export declare const TWEEN_MAX_PASSES_PER_ADVANCE: number;
/** One within-pass move. */
export interface ITweenSegment {
    /** Pass-local start of the move. */
    fromMs: number;
    /** Pass-local end of the move. */
    toMs: number;
    /** Direction of this segment: 1 forward, -1 backward. */
    direction: number;
    /** 1 when this segment ended on a pass boundary. */
    boundary: number;
}
/** A total time decomposed onto a looping timeline. */
export interface ITweenPassPosition {
    passIndex: number;
    localMs: number;
    /** 1 when the total ran past the end of a bounded sequence. */
    overrun: number;
}
/** 1 when another pass is allowed after `passIndex`. `loops: -1` = forever. */
export declare function hasNextPass(loops: number, passIndex: number): number;
/**
 * Where a pass starts, given the direction it will run in.
 *
 * `Continue` behaves like `Restart` at the TIMELINE level — the "accumulated offset" it
 * describes is a value concern (a `Relative` step re-reads its base each pass and so
 * drifts), not a cursor concern. Making the cursor itself continue would mean a pass whose
 * geometry no longer matches its own timeline.
 */
export declare function passEntryCursor(durationMs: number, direction: number): number;
/** Direction the next pass runs in. Ping-pong is the only mode that flips. */
export declare function nextPassDirection(mode: ETweenLoopMode, direction: number): number;
/**
 * Decompose a TOTAL offset (`context.startAtMs`) into a pass index and a pass-local
 * offset, so a late joiner lands on the pass whose rolls the original player got.
 */
export declare function decomposeTotal(totalMs: number, durationMs: number, loops: number): ITweenPassPosition;
/**
 * The next within-pass segment of a move, clamped to this pass.
 *
 * ONE segment rather than a precomputed list, because the timeline is recompiled at every
 * pass boundary: the next pass re-takes its rolls and may therefore have a DIFFERENT
 * duration, so a list computed against the current pass's length would silently place
 * later segments wrong. The caller loops, and `boundary` tells it a pass ended here — it
 * alone knows whether that is a loop or a completion.
 */
export declare function nextSegment(cursorMs: number, remainingMs: number, direction: number, durationMs: number): ITweenSegment;
/** How much of a move a segment consumed. */
export declare function segmentCost(segment: ITweenSegment): number;
