/**
 * Position resolution — where every step actually sits on the pass.
 *
 * Four position modes, resolved against a cursor and a label table:
 *
 *   Sequential      after everything placed so far (append)
 *   WithPrevious    alongside the previous step (join)
 *   Absolute        at an authored instant
 *   RelativeToLabel offset from a named instant in `spec.labels`
 *
 * RULES DECIDED HERE, because the contracts leave them open and two consumers would
 * otherwise assume differently:
 *
 * - A STEP'S SPAN is `delayMs + (n+1)*duration + n*gap`, and it contributes to the pass
 *   duration unless it carries `ExcludeFromDuration`. An UNBOUNDED step (`repeats: -1`)
 *   contributes ZERO and never gates completion — otherwise an ambient loop could never
 *   finish and `onComplete` would never fire.
 * - A STEP EXCLUDED FROM DURATION also does not move the append cursor. One predicate for
 *   both, so "how long is this sequence" has exactly one answer.
 * - `spec.durationMs > 0` is an AUTHOR OVERRIDE and nothing else. The compiled timeline is
 *   authoritative at runtime; the spec field is a cache, and treating it as authoritative
 *   is how two callers come to disagree about how long a sequence is.
 * - DELAYS, GAPS, LABELS AND DURATIONS all scale by (spec tempo × motion policy). A label
 *   that did not scale would drift out of a shortened sequence.
 *
 * NESTING FLATTENS (T3). A `tween:sequence` step whose payload carries inline child specs
 * compiles those children INTO this same flat timeline, as one recursion of the placement
 * loop below — which is the whole done-when: a nested sequence seeks, reverses and
 * late-joins as one timeline, because after compile there is no nesting left to special-case.
 * The frame rules:
 *
 * - Each flattened child is a FRAME: its steps place against its OWN cursor and its OWN
 *   label table (labels are frame-scoped — a child label never resolves a parent step and
 *   vice versa), at an origin equal to the container's resolved start.
 * - The frame scale is (parent frame scale × child spec tempo), so a half-speed child
 *   inside a half-speed parent runs at quarter speed, exactly as the independent play
 *   would have under the same tempos.
 * - Ids are namespaced `container/child` and pass through the ONE disambiguation map, so
 *   a flattened child's rng derives off the PARENT pass seed (`compile/rolls.ts`).
 * - The container's span GROWS to cover its flattened extent, so the pass duration covers
 *   the child and completion cannot fire while a flattened child still runs.
 * - Depth is capped at `TWEEN_MAX_NESTING` and a spec that nests itself (directly or
 *   transitively, by id) fails CLOSED: the child is dropped, an `ITweenNestingIssue` row
 *   records it, and the runtime spawns nothing in its place.
 *
 * Which children flatten at all is `flattensInline` (`compile/nesting.ts`) — shared with
 * the step kind so the compiler and the runtime cannot disagree about who owns a child.
 *
 * HOLDING PAUSES ARE A COMPILE-TIME SHIFT (T3). A `TWEEN_STEP_KIND_HOLD` step is the
 * barrier surface the T1 pins waited for, and it is pure geometry — the player never waits
 * at runtime and `ETweenPlaybackFlags.Holding` stays reserved:
 *
 * - The hold's position resolves NORMALLY (any mode), then its EFFECTIVE time becomes the
 *   latest `endMs` among the frame's earlier-starting steps that are bounded and do not
 *   carry `ExcludeFromHoldingPauses`. An UNBOUNDED step (`repeats: -1`, a Permanent shake)
 *   never gates a hold — a barrier an ambient loop could park forever would deadlock the
 *   pass. A hold that nothing gates stays where it resolved; a barrier only ever delays.
 * - Every step PLACED AFTER the hold shifts by the difference, whatever its position mode —
 *   the accumulated shift is applied to the raw resolved position, while the cursors keep
 *   RAW coordinates so `Sequential` and `WithPrevious` do not double-count what the shift
 *   already moved. Gating and the shift are both PLACEMENT-ORDER: a step authored after
 *   the hold never gates it, and shifts even when its resolved instant lands earlier.
 * - Both are FRAME-LOCAL: a hold inside a flattened child gates and shifts that child's own
 *   steps only. A parent hold sees a container's GROWN span, so it waits on flattened
 *   children through their container without reaching into the child frame.
 * - Each hold is recorded as an `ITweenTimelineBarrier` row — the release instant is where
 *   the hold landed, which is what a test or a tool replays the shift from.
 */
import { childStepId, disambiguateStepId, fallbackStepId } from './ids.js';
import { flattensInline, TWEEN_MAX_NESTING } from './nesting.js';
import { geometryRoll } from './rolls.js';
import { ETweenNestingFault, TWEEN_NONE } from './types.js';
import { ETweenPositionMode, ETweenStepFlags, TWEEN_STEP_KIND_HOLD, TWEEN_STEP_KIND_SEQUENCE } from '../types/index.js';
/** Resolve `spec.labels` once. Missing labels resolve to 0, which is the sequence start —
 *  a typo positions at the top rather than throwing mid-play. */
export function resolveLabels(spec, durationScale) {
    const labels = [];
    for (const label of spec.labels)
        labels.push({ name: label.name, atMs: Math.max(0, label.atMs) * durationScale });
    return labels;
}
function labelAt(labels, name) {
    for (const label of labels) {
        if (label.name === name)
            return label.atMs;
    }
    return 0;
}
/** Occurrence count. `repeats: -1` is unbounded; a zero-period step collapses to one,
 *  since `k = floor(elapsed / period)` cannot address occurrences of a zero-length slot. */
function resolveOccurrences(repeats, periodMs) {
    if (repeats < 0)
        return periodMs > 0 ? TWEEN_NONE : 1;
    const count = Math.floor(repeats) + 1;
    if (count <= 1)
        return 1;
    return periodMs > 0 ? count : 1;
}
function startFor(step, cursor, labels, scale) {
    const offset = step.at.offsetMs * scale;
    switch (step.at.mode) {
        case ETweenPositionMode.WithPrevious:
            return cursor.previousStartMs + offset;
        case ETweenPositionMode.Absolute:
            return offset;
        case ETweenPositionMode.RelativeToLabel:
            return labelAt(labels, step.at.label) + offset;
        case ETweenPositionMode.Sequential:
        default:
            return cursor.cursorMs + offset;
    }
}
/**
 * Place every enabled step and derive the pass duration.
 *
 * A DISABLED step is dropped entirely rather than placed and skipped: it is an authoring
 * decision, not a runtime roll, so it may legitimately change geometry. A FAILED CHANCE
 * ROLL may not — that occurrence keeps its slot and simply produces nothing, because if
 * chance changed geometry then every later step's start time would depend on a die roll
 * and seek could not reproduce it.
 */
export function layoutPass(spec, pass, durationScale) {
    const state = { steps: [], seen: new Map(), issues: [], barriers: [], pass };
    const durationMs = layoutFrame(state, spec, {
        baseMs: 0,
        scale: durationScale,
        parentStepId: '',
        chain: spec.id !== '' ? [spec.id] : [],
        depth: 0,
        parentIndex: TWEEN_NONE,
    });
    return { steps: state.steps, labels: resolveLabels(spec, durationScale), durationMs, issues: state.issues, barriers: state.barriers };
}
/**
 * A hold's release: the latest end among the frame's already-placed steps that start AT OR
 * BEFORE it, are bounded, and do not carry `ExcludeFromHoldingPauses`. Absolute pass
 * coordinates on both sides.
 *
 * AT-OR-BEFORE, not strictly before: a step starting exactly at the hold's resolved
 * instant has already triggered by the time the barrier resolves (forward crossings fire
 * at the instant), and the strict reading broke the primary use — a `Sequential` hold
 * behind an `ExcludeFromDuration` step resolves at that step's own start and must still
 * wait for it. A container placed earlier answers with its GROWN span — growth happened in
 * its own iteration — so a hold waits on flattened children through their container. A
 * hold nothing gates answers its own position: a barrier only ever delays.
 */
function holdReleaseMs(placed, holdStartMs) {
    let releaseMs = holdStartMs;
    for (const step of placed) {
        if (step.endMs === TWEEN_NONE)
            continue;
        if ((step.flags & ETweenStepFlags.ExcludeFromHoldingPauses) !== 0)
            continue;
        if (step.startMs > holdStartMs)
            continue;
        releaseMs = Math.max(releaseMs, step.endMs);
    }
    return releaseMs;
}
/** One frame of the recursion — the top level and every flattened child run exactly this,
 *  so a nested step obeys the same placement rules as a top-level one by construction.
 *  Returns the frame's own duration in scaled ms, frame-local. */
function layoutFrame(state, spec, frame) {
    const labels = resolveLabels(spec, frame.scale);
    const cursor = { cursorMs: 0, previousStartMs: 0 };
    // This frame's placed steps — what a hold's release scans. Child frames keep their own.
    const placedInFrame = [];
    // TWO COORDINATE SYSTEMS, deliberately. Cursors and labels stay RAW (as if no hold
    // existed); the accumulated hold shift is added once, at placement. `Sequential` and
    // `WithPrevious` therefore inherit the shift through the raw cursor plus the addend,
    // while `Absolute` and `RelativeToLabel` get it from the addend alone — one rule,
    // "every step placed after the hold shifts by the difference", with no double count.
    let shiftMs = 0;
    let durationMs = 0;
    for (let specIndex = 0; specIndex < spec.steps.length; specIndex += 1) {
        const step = spec.steps[specIndex];
        if (!step)
            continue;
        if ((step.flags & ETweenStepFlags.Enabled) === 0)
            continue;
        const compiledIndex = state.steps.length;
        const raw = step.id !== '' ? step.id : fallbackStepId(compiledIndex);
        const stepId = disambiguateStepId(frame.parentStepId === '' ? raw : childStepId(frame.parentStepId, raw), state.seen);
        const durationRoll = geometryRoll(state.pass, stepId, step.timing, step.flags);
        const resolvedDurationMs = Math.max(0, step.drive.durationMs) * frame.scale * durationRoll;
        const gapMs = Math.max(0, step.timing.repeatGapMs) * frame.scale;
        const delayMs = Math.max(0, step.timing.delayMs) * frame.scale;
        const occurrences = resolveOccurrences(step.timing.repeats, resolvedDurationMs + gapMs);
        const rawStartMs = Math.max(0, startFor(step, cursor, labels, frame.scale) + delayMs);
        let localStartMs = rawStartMs + shiftMs;
        // THE BARRIER. Resolved position first, then the release; the difference joins the
        // frame shift so everything placed after this hold moves with it.
        if (step.kindId === TWEEN_STEP_KIND_HOLD) {
            const releaseMs = holdReleaseMs(placedInFrame, frame.baseMs + localStartMs);
            shiftMs += releaseMs - (frame.baseMs + localStartMs);
            localStartMs = releaseMs - frame.baseMs;
            state.barriers.push({ compiledIndex, releaseMs });
        }
        const bounded = occurrences !== TWEEN_NONE;
        let spanMs = bounded ? occurrences * resolvedDurationMs + (occurrences - 1) * gapMs : TWEEN_NONE;
        // An unbounded step never gates completion, so it never contributes duration either.
        const contributes = bounded && (step.flags & ETweenStepFlags.ExcludeFromDuration) === 0 ? 1 : 0;
        const placed = {
            stepId,
            compiledIndex,
            specIndex,
            parentIndex: frame.parentIndex,
            kindId: step.kindId,
            startMs: frame.baseMs + localStartMs,
            delayMs,
            resolvedDurationMs,
            gapMs,
            occurrences,
            spanMs,
            endMs: bounded ? frame.baseMs + localStartMs + spanMs : TWEEN_NONE,
            durationRoll,
            contributes,
            flags: step.flags,
            binding: step.binding,
            drive: step.drive,
            timing: step.timing,
            payload: step.payload,
        };
        state.steps.push(placed);
        placedInFrame.push(placed);
        // NESTING FLATTENS. The container stays on the timeline — its edge is where the
        // runtime spawns the children the predicate refuses — and its span grows to cover the
        // flattened extent, so the pass cannot complete under a still-running child.
        if (step.kindId === TWEEN_STEP_KIND_SEQUENCE && bounded) {
            const extentMs = flattenChildren(state, step, stepId, compiledIndex, frame, frame.baseMs + localStartMs);
            if (extentMs > spanMs) {
                spanMs = extentMs;
                placed.spanMs = spanMs;
                placed.endMs = frame.baseMs + localStartMs + spanMs;
            }
        }
        cursor.previousStartMs = rawStartMs;
        if (contributes === 1) {
            // The cursor advances in RAW coordinates; the frame extent is measured PLACED.
            cursor.cursorMs = Math.max(cursor.cursorMs, rawStartMs + spanMs);
            durationMs = Math.max(durationMs, localStartMs + spanMs);
        }
    }
    // The author override, applied last so it wins over the derived length but still scales.
    if (spec.durationMs > 0)
        durationMs = spec.durationMs * frame.scale;
    return durationMs;
}
/**
 * Recurse into a container's inline children. Returns the flattened extent — the longest
 * child's duration in the parent frame's scaled ms.
 *
 * FAIL CLOSED, both ways a recursion can run away: a child past `TWEEN_MAX_NESTING` and a
 * child whose id already sits on the chain are DROPPED with an issue row — not flattened,
 * and not spawned at runtime either, because `flattensInline` admits them and the step
 * kind spawns only what it refuses. An anonymous ('' id) self-reference escapes the chain
 * check and is caught by the depth cap instead: an issue, never a stack overflow.
 */
function flattenChildren(state, container, containerStepId, containerIndex, frame, originMs) {
    let extentMs = 0;
    for (const child of container.payload.sequences) {
        if (flattensInline(container, child) === 0)
            continue;
        if (frame.depth + 1 > TWEEN_MAX_NESTING) {
            state.issues.push({ fault: ETweenNestingFault.DepthExceeded, containerStepId, childSpecId: child.id });
            continue;
        }
        if (child.id !== '' && frame.chain.includes(child.id)) {
            state.issues.push({ fault: ETweenNestingFault.Cycle, containerStepId, childSpecId: child.id });
            continue;
        }
        const tempo = child.durationScale > 0 ? child.durationScale : 1;
        const childDurationMs = layoutFrame(state, child, {
            baseMs: originMs,
            scale: frame.scale * tempo,
            parentStepId: containerStepId,
            chain: child.id !== '' ? [...frame.chain, child.id] : frame.chain,
            depth: frame.depth + 1,
            parentIndex: containerIndex,
        });
        extentMs = Math.max(extentMs, childDurationMs);
    }
    return extentMs;
}
