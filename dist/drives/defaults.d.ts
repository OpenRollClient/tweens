/**
 * Feel's tuned authored defaults — the spread base for each drive kind.
 *
 * The numbers are inherited deliberately: they are the ones the Feel plugin arrived at over
 * years of use, and re-deriving them from taste is how an engine ends up with motion that is
 * technically correct and feels wrong. Spring damping `0.4` / frequency `6 Hz`, shake speed
 * `20` / range `0.5`, default duration `0.2 s`, random duration `0.5..2`, random output
 * `0.8..1`.
 *
 * WHY HERE AND NOT IN `types/index.ts`: the shipped contract file already carries
 * `TWEEN_SPRING_DEFAULTS` (damping 0.4, frequency 6 — already tuned) and
 * `TWEEN_SHAKE_DEFAULTS` (speed 1, amplitude 1 — the INERT zero, not the tuned one). The
 * inert defaults are the shape's authored zero and the T0 contracts are ast-grep clean and
 * byte-stable; a tuned preset is a different thing from an inert default, so it ships as a
 * public sibling rather than as an edit to a contract another session is holding. If the
 * tuned values belong in the contracts, moving them is one cut and paste.
 */
import type { ITweenCurve, ITweenDrive, ITweenRangeF, ITweenShake } from '../types/index.js';
/** 0.2 s — Feel's default feedback duration, and a good default for UI. */
export declare const TWEEN_DRIVE_DEFAULT_DURATION_MS: number;
/** `randomDurationScale` under `RandomizeDuration`: half to double the authored length. */
export declare const TWEEN_RANGE_RANDOM_DURATION: ITweenRangeF;
/** `randomAmplitude` under `RandomizeOutput`: never below 80%, so jitter reads as variation
 *  rather than as a step that sometimes fails to happen. */
export declare const TWEEN_RANGE_RANDOM_OUTPUT: ITweenRangeF;
/** The everyday UI curve: fast out of the gate, settled at the end. */
export declare const TWEEN_CURVE_OUT_QUADRATIC: ITweenCurve;
/** Feel's tuned shake — 20 cycles a second at half range. */
export declare const TWEEN_SHAKE_TUNED: ITweenShake;
/** A level held for the window. */
export declare const TWEEN_DRIVE_CONSTANT_DEFAULTS: ITweenDrive;
/** The choreographed default — an eased 0.2 s move. */
export declare const TWEEN_DRIVE_CURVE_DEFAULTS: ITweenDrive;
/**
 * The reactive default. The window is the SAMPLING window, not the spring's length — a
 * spring has no fixed duration, so the step's duration is simply how long the engine keeps
 * asking. It is generous here because a 6 Hz spring at damping 0.4 is visibly moving for
 * about half a second.
 */
export declare const TWEEN_DRIVE_SPRING_DEFAULTS: ITweenDrive;
/** A tuned quarter-second shake with the attack/sustain/decay envelope. */
export declare const TWEEN_DRIVE_SHAKE_DEFAULTS: ITweenDrive;
