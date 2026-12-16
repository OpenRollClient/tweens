/**
 * The Spring drive — REACTIVE motion. Interruptible, no fixed landing, retargetable.
 *
 * Semi-implicit Euler on the damped harmonic oscillator, exactly as the plan states it:
 *
 *     ω = 2π · frequency
 *     a = −ω²·(x − target) − 2·damping·ω·v
 *     v += Δ·a
 *     x += Δ·v
 *
 * with `Δ` FIXED at `TWEEN_DRIVE_STEP_MS` (1/60 s). Integrating this equation at a variable
 * step makes stiffness drift with framerate — the same spring reads snappy at 144 Hz and
 * mushy at 30 — which is the entire reason `orc.time` owns a substep accumulator and the
 * player names one per (play, step), remainder carried, released on kill.
 *
 * THE SUBSTEP COUNT IS DERIVED FROM `elapsedMs`, NOT ACCUMULATED. `n = ⌊elapsed / Δ⌋`, and
 * the integration is replayed from the occurrence's start on every sample. That is not a
 * shortcut, it is the requirement:
 *
 *   - `ITweenDriveState` carries velocity but NO POSITION, so a drive cannot legally carry
 *     `x` between samples (reported as a contract gap). The only other place `x` could come
 *     from is `sample.current` — the live binding — and a spring built on that is a pure
 *     function of nothing: two peers whose realizers rounded differently diverge, and a seek
 *     produces a number the play never produced.
 *   - Replaying makes the spring a PURE FUNCTION OF (elapsed, seed, params), which is what
 *     keeps `seek(t)` byte-identical to playing to `t` — the guarantee the whole compile/run
 *     seam exists to buy, and one the drives are not allowed to opt out of.
 *   - It makes framerate independence EXACT rather than approximate: 16.67 ms frames and
 *     33.33 ms frames reach the same cursor with the same `n`, so they produce the same
 *     bits, not merely the same number to three decimals.
 *
 * THE CARRIED REMAINDER IS INTERPOLATED, not dropped: the integration stays on the 1/60 s
 * grid and the OUTPUT is blended toward the next substep by the fraction of a substep that
 * has elapsed. Without it the drive emits the same number for every frame inside one substep
 * — a 60 Hz staircase on a 144 Hz display, on the drive most likely to be moving something
 * large. The fraction is a function of elapsed like everything else, so nothing above loses
 * its exactness.
 *
 * The cost is bounded by SETTLING, not by window length: once the spring is inside its
 * settle band the loop stops early and reports the rest position, so a two-second window
 * around a 300 ms spring costs 18 substeps a frame, not 120. `TWEEN_SPRING_MAX_SUBSTEPS`
 * is the deterministic ceiling for the pathological case (a near-undamped spring in a long
 * window); it truncates identically on every peer.
 *
 * CLAMP BOUNCE REFLECTS (`|x − min| + min`) and inverts velocity, which is what makes
 * squash-and-stretch read as a physical impact instead of a clipped curve.
 *
 * COLOUR IS NOT SPRUNG. `ITweenDriveState` has velocity slots for a scalar and three vector
 * components and none for a colour, so a colour spring cannot be expressed; the colour
 * channel is not claimed and the resolver leaves it alone. Reported rather than faked —
 * lerping it would be a curve wearing a spring's name.
 */
import type { ITweenDriveDefinition } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export declare const TWEEN_DRIVE_ID_SPRING: string;
/**
 * The deterministic ceiling on substeps replayed for one sample — 4096, about 68 s of
 * spring. Only a near-undamped spring in a very long window ever reaches it, and when one
 * does it truncates the same way on every peer rather than stalling a frame.
 */
export declare const TWEEN_SPRING_MAX_SUBSTEPS: number;
/** ω, clamped to what the fixed substep can integrate without amplifying. */
export declare function stableOmega(omega: number): number;
/** Whole fixed substeps owed at this elapsed. The one counting rule; see the file header. */
export declare function springSubsteps(elapsedMs: number): number;
/**
 * The part of a substep that has elapsed but not yet been integrated — 0..1.
 *
 * THE REMAINDER IS INTERPOLATED, NOT DISCARDED. Integrating only whole substeps pins the
 * output to a 60 Hz grid: on a 144 Hz display the spring would emit the same number for
 * three frames and then jump, which is a visible staircase on the one drive most likely to
 * be moving something large. Blending toward the next substep costs one extra iteration and
 * keeps the output CONTINUOUS in elapsed — and still exactly reproducible, because the
 * fraction is a function of elapsed like everything else here.
 *
 * At the substep ceiling the fraction is 0: a truncated integration has no next step to
 * blend toward, and inventing one would make the ceiling non-deterministic.
 */
export declare function springFraction(elapsedMs: number): number;
export declare const TWEEN_DRIVE_SPRING_DEFINITION: ITweenDriveDefinition;
