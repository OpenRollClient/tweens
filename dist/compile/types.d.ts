/**
 * Compiler contracts — the output of the COMPILE/RUN seam.
 *
 * `compilePass` turns an authored `ITweenSequenceSpec` into one of these: every position
 * resolved, every label read, every delay folded, every repeat expanded into an
 * addressable occurrence schedule, and every geometry roll taken. The player then never
 * resolves a position, never reads a label and never draws.
 *
 * A timeline is PASS-LOCAL and absolute within that pass. That is what makes seek work:
 * "which occurrences are live at t, at what progress" is an arithmetic question here,
 * where an incrementally-resolving state machine could only answer it by replaying.
 *
 * Flat, no optional fields, `-1` and `''` sentinels rather than `undefined` — the same
 * discipline the shipped contracts hold, applied to internal data.
 */
import type { ITweenRngStream } from '../ports.js';
import type { ETweenSequenceFlags, ETweenStepFlags, ITweenBinding, ITweenContext, ITweenDrive, ITweenPayload, ITweenSequenceSpec, ITweenStepTiming } from '../types/index.js';
/** Sentinel for "no parent", "unbounded" and "not yet resolved". */
export declare const TWEEN_NONE: number;
/** Why a flattenable inline child was dropped at compile. Fail closed: a dropped child is
 *  neither compiled nor spawned at runtime, and the issue row is the clear error value —
 *  never a stack overflow, never a runaway spawn loop. */
export declare enum ETweenNestingFault {
    None = 0,
    /** The child sat deeper than `TWEEN_MAX_NESTING` and was dropped. */
    DepthExceeded = 1,
    /** The child spec nests itself, directly or transitively, and was dropped. */
    Cycle = 2
}
/** One dropped child, recorded on the timeline so a test or a tool can see the drop. */
export interface ITweenNestingIssue {
    fault: ETweenNestingFault;
    /** Minted id of the container step whose child was dropped. */
    containerStepId: string;
    /** Id of the dropped child spec; '' when the spec was anonymous. */
    childSpecId: string;
}
/**
 * The four per-occurrence draws, always taken, applied conditionally.
 *
 * Taking them unconditionally is what keeps the draw count a pure function of (step,
 * occurrence): an author toggling `chance` from 100 to 50 must not shift that step's
 * amplitude jitter, or every golden below it moves for no reason.
 */
export interface ITweenStepRolls {
    /** [1] `chance(percent)` — 1 when the occurrence is allowed to play. */
    chance: number;
    /** [2] `float(randomAmplitude)` — applied under `RandomizeOutput`. */
    amplitude: number;
    /** [3] `float(0, 1)` — shake direction blend (T2). */
    direction: number;
    /** [4] `float(0, 1)` — spring random target (T2). */
    spring: number;
}
/** No draws taken — what an uncompiled or unreachable occurrence answers. */
export declare const TWEEN_ROLLS_ZERO: ITweenStepRolls;
/**
 * One compiled step, addressable in O(1).
 *
 * Occurrence `k` occupies `[startMs + k*(resolvedDurationMs + gapMs), + resolvedDurationMs)`,
 * which is only a closed form because the duration roll is taken ONCE per (pass, step).
 * Rolling it per occurrence would make every occurrence a different length, forcing an
 * expansion that `repeats: -1` cannot have.
 */
export interface ITweenTimelineStep {
    /** Stable id — minted by `compile/ids.ts` when the spec left it ''. A FLATTENED child's
     *  id is namespaced under its container: `n/x` (see `childStepId`). */
    stepId: string;
    /** Emission-order key. Never the spec index: prepend and insert reorder that. */
    compiledIndex: number;
    /** Index in the OWNING spec's `steps`, for diagnostics — frame-local for a flattened
     *  child, so it is not a key into the played spec. Runtime never resolves through it
     *  (`playback._specFor` synthesises from this struct instead). */
    specIndex: number;
    /** Compiled index of the owning `tween:sequence` container; `TWEEN_NONE` at the top
     *  level. How a flattened child remains attributable in diagnostics. */
    parentIndex: number;
    /** Registered step-kind id; '' = a plain value tween. */
    kindId: string;
    /** Absolute pass-local start of occurrence 0, delay already folded in. */
    startMs: number;
    /** Resolved delay, kept so a compiler golden can see what was folded. */
    delayMs: number;
    /** One occurrence's length after tempo and the duration roll. */
    resolvedDurationMs: number;
    /** Gap between occurrences after tempo. */
    gapMs: number;
    /** Occurrence count; `TWEEN_NONE` = unbounded. */
    occurrences: number;
    /** Total length of every occurrence and gap; `TWEEN_NONE` when unbounded. */
    spanMs: number;
    /** `startMs + spanMs`; `TWEEN_NONE` when unbounded. */
    endMs: number;
    /** The geometry draw, already applied to `resolvedDurationMs`. */
    durationRoll: number;
    /** 1 when this step contributed to the pass duration. */
    contributes: number;
    flags: ETweenStepFlags;
    binding: ITweenBinding;
    drive: ITweenDrive;
    timing: ITweenStepTiming;
    payload: ITweenPayload;
}
/** A resolved named instant, after tempo. */
export interface ITweenTimelineLabel {
    name: string;
    atMs: number;
}
/**
 * A holding pause resolved to a static time shift.
 *
 * Declared because the barrier IS the strongest argument for the compile/run seam — a
 * runtime "wait until things finish" is neither seekable nor deterministic. A
 * `TWEEN_STEP_KIND_HOLD` step declares one (T3): its position resolves normally, its
 * EFFECTIVE time becomes the latest end among the frame's at-or-earlier-starting bounded
 * steps that do not carry `ExcludeFromHoldingPauses`, and every step placed after it
 * shifts by the difference (`compile/layout.ts`). The player never waits — this row is
 * the record of the shift.
 */
export interface ITweenTimelineBarrier {
    /** Compiled index of the hold step that declared the barrier. */
    compiledIndex: number;
    /** Pass-local instant the barrier released at — where the hold landed after the shift. */
    releaseMs: number;
}
export interface ITweenTimeline {
    specId: string;
    /** Which loop pass this geometry belongs to; rolls are re-taken per pass. */
    passIndex: number;
    /** Resolved length of one pass. Authoritative at runtime — `spec.durationMs` is only
     *  consulted as an explicit author override when > 0. */
    durationMs: number;
    steps: ITweenTimelineStep[];
    labels: ITweenTimelineLabel[];
    barriers: ITweenTimelineBarrier[];
    /** Children the flatten dropped — depth cap, cycles. Empty on a healthy compile. */
    issues: ITweenNestingIssue[];
    /**
     * The pass stream. A DERIVATION ROOT ONLY — nothing draws from it, so its position can
     * never depend on how many steps ran. Per-occurrence streams are derived off it.
     */
    stream: ITweenRngStream;
    intensity: number;
    /** Resolved duration multiplier (spec tempo), for diagnostics. */
    durationScale: number;
    /** 1 when no roll in this pass can change the geometry, so the timeline may be reused. */
    deterministic: number;
    flags: ETweenSequenceFlags;
}
export interface ITweenCompileInput {
    spec: ITweenSequenceSpec;
    context: ITweenContext;
    passIndex: number;
    /** The PLAY stream. `compilePass` derives the pass stream from it and never draws here. */
    stream: ITweenRngStream;
}
