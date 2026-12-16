/**
 * The easing table — 33 built-in shapes as pure functions of normalised time.
 *
 * `ETweenEase` ships Feel's full set: `Linear`, `AntiLinear`, `AlmostIdentity`, and
 * in/out/inOut for ten families, then `Custom` for authored keyframes (evaluated in
 * `math/curve.ts`, which is the only caller that needs to tell the two apart).
 *
 * THESE ARE THE PENNER SHAPES, not lookalikes. Every one is written in the closed form the
 * rest of the industry uses, so a curve authored against a Unity, CSS or anime.js reference
 * lands on the same numbers here — an easing that is merely "about right" is the kind of
 * defect nobody files and everybody feels.
 *
 * TWO PROPERTIES ARE CONTRACT, and `__tests__/easing.test.ts` holds both:
 *
 *   1. ENDPOINTS ARE EXACT. `f(0) === 0` and `f(1) === 1` for every shape except
 *      `AntiLinear`, which is the deliberate mirror (1 → 0). Exponential and Elastic reach
 *      their endpoints only in the limit, so both are guarded at 0 and 1 rather than left
 *      to float luck — an animation that starts at 0.000977 instead of 0 is a visible pop.
 *   2. MONOTONICITY WHERE IT APPLIES. The polynomial, harmonic, exponential and circular
 *      families never move backwards. Bounce, Elastic and Overhead deliberately do; that is
 *      what they are for, and the test asserts they DO overshoot rather than exempting them.
 *
 * No clamping of the OUTPUT: an overshoot past 1 is a legal easing result and clamping it
 * would quietly delete the entire Overhead family. The INPUT is clamped, because a progress
 * outside 0..1 is a player bug and extrapolating an elastic curve past 1 explodes.
 */
import { ETweenEase } from '../types/index.js';
/** Progress is normalised by construction; this is the guard, not a feature. */
export declare function clamp01(time: number): number;
/**
 * Evaluate a built-in shape.
 *
 * `Custom` answers the identity here — it has no closed form, and resolving it needs the
 * keyframes that only `ITweenCurve` carries. `math/curve.ts` routes it before this is ever
 * reached; a `Custom` arriving here means a caller bypassed the curve, and the identity is
 * the one answer that neither throws nor invents a shape.
 */
export declare function easeAt(ease: ETweenEase, time: number): number;
