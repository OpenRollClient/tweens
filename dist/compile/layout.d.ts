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
import type { ITweenRngStream } from '../ports.js';
import type { ITweenSequenceSpec } from '../types/index.js';
import type { ITweenNestingIssue, ITweenTimelineBarrier, ITweenTimelineLabel, ITweenTimelineStep } from './types.js';
export interface ITweenLayout {
    steps: ITweenTimelineStep[];
    labels: ITweenTimelineLabel[];
    durationMs: number;
    issues: ITweenNestingIssue[];
    barriers: ITweenTimelineBarrier[];
}
/** Resolve `spec.labels` once. Missing labels resolve to 0, which is the sequence start —
 *  a typo positions at the top rather than throwing mid-play. */
export declare function resolveLabels(spec: ITweenSequenceSpec, durationScale: number): ITweenTimelineLabel[];
/**
 * Place every enabled step and derive the pass duration.
 *
 * A DISABLED step is dropped entirely rather than placed and skipped: it is an authoring
 * decision, not a runtime roll, so it may legitimately change geometry. A FAILED CHANCE
 * ROLL may not — that occurrence keeps its slot and simply produces nothing, because if
 * chance changed geometry then every later step's start time would depend on a die roll
 * and seek could not reproduce it.
 */
export declare function layoutPass(spec: ITweenSequenceSpec, pass: ITweenRngStream, durationScale: number): ITweenLayout;
