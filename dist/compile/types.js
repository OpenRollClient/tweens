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
/** Sentinel for "no parent", "unbounded" and "not yet resolved". */
export const TWEEN_NONE = -1;
/** Why a flattenable inline child was dropped at compile. Fail closed: a dropped child is
 *  neither compiled nor spawned at runtime, and the issue row is the clear error value —
 *  never a stack overflow, never a runaway spawn loop. */
export var ETweenNestingFault;
(function (ETweenNestingFault) {
    ETweenNestingFault[ETweenNestingFault["None"] = 0] = "None";
    /** The child sat deeper than `TWEEN_MAX_NESTING` and was dropped. */
    ETweenNestingFault[ETweenNestingFault["DepthExceeded"] = 1] = "DepthExceeded";
    /** The child spec nests itself, directly or transitively, and was dropped. */
    ETweenNestingFault[ETweenNestingFault["Cycle"] = 2] = "Cycle";
})(ETweenNestingFault || (ETweenNestingFault = {}));
/** No draws taken — what an uncompiled or unreachable occurrence answers. */
export const TWEEN_ROLLS_ZERO = { chance: 1, amplitude: 1, direction: 0, spring: 0 };
