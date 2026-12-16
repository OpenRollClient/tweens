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
/** Bounce's gravity constant and its period divisor — the standard Penner pair. */
const BOUNCE_GRAVITY = 7.5625;
const BOUNCE_PERIOD = 2.75;
/** Elastic's angular periods: `2π/3` for the one-sided shapes, `2π/4.5` for `InOut`. */
const ELASTIC_PERIOD = (2 * Math.PI) / 3;
const ELASTIC_PERIOD_INOUT = (2 * Math.PI) / 4.5;
/** Overhead (Penner's "back") overshoot constants. */
const BACK_OVERSHOOT = 1.70158;
const BACK_OVERSHOOT_INOUT = BACK_OVERSHOOT * 1.525;
const BACK_SCALE = BACK_OVERSHOOT + 1;
const HALF_PI = Math.PI / 2;
/** Progress is normalised by construction; this is the guard, not a feature. */
export function clamp01(time) {
    if (!(time > 0))
        return 0;
    if (time > 1)
        return 1;
    return time;
}
/**
 * Feel's `AlmostIdentity` — `x²(2 − x)`.
 *
 * Reads as the identity through most of its range with the corner at 0 rounded off:
 * `f(0) = 0`, `f(1) = 1`, `f'(0) = 0`, `f'(1) = 1`. It is the shape for motion that should
 * not announce itself as eased.
 */
function almostIdentity(t) {
    return t * t * (2 - t);
}
/** The four-arc bounce. Exact at both ends: the last arc is centred so `f(1) = 1`. */
function outBounce(t) {
    if (t < 1 / BOUNCE_PERIOD)
        return BOUNCE_GRAVITY * t * t;
    if (t < 2 / BOUNCE_PERIOD) {
        const shifted = t - 1.5 / BOUNCE_PERIOD;
        return BOUNCE_GRAVITY * shifted * shifted + 0.75;
    }
    if (t < 2.5 / BOUNCE_PERIOD) {
        const shifted = t - 2.25 / BOUNCE_PERIOD;
        return BOUNCE_GRAVITY * shifted * shifted + 0.9375;
    }
    const shifted = t - 2.625 / BOUNCE_PERIOD;
    return BOUNCE_GRAVITY * shifted * shifted + 0.984375;
}
function inBounce(t) {
    return 1 - outBounce(1 - t);
}
function inOutBounce(t) {
    return t < 0.5 ? (1 - outBounce(1 - 2 * t)) / 2 : (1 + outBounce(2 * t - 1)) / 2;
}
function inElastic(t) {
    if (t <= 0)
        return 0;
    if (t >= 1)
        return 1;
    return -(2 ** (10 * t - 10)) * Math.sin((t * 10 - 10.75) * ELASTIC_PERIOD);
}
function outElastic(t) {
    if (t <= 0)
        return 0;
    if (t >= 1)
        return 1;
    return 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ELASTIC_PERIOD) + 1;
}
function inOutElastic(t) {
    if (t <= 0)
        return 0;
    if (t >= 1)
        return 1;
    const angle = (20 * t - 11.125) * ELASTIC_PERIOD_INOUT;
    if (t < 0.5)
        return -(2 ** (20 * t - 10) * Math.sin(angle)) / 2;
    return (2 ** (-20 * t + 10) * Math.sin(angle)) / 2 + 1;
}
function inOutBack(t) {
    if (t < 0.5) {
        const doubled = 2 * t;
        return (doubled * doubled * ((BACK_OVERSHOOT_INOUT + 1) * doubled - BACK_OVERSHOOT_INOUT)) / 2;
    }
    const shifted = 2 * t - 2;
    return (shifted * shifted * ((BACK_OVERSHOOT_INOUT + 1) * shifted + BACK_OVERSHOOT_INOUT) + 2) / 2;
}
/**
 * Evaluate a built-in shape.
 *
 * `Custom` answers the identity here — it has no closed form, and resolving it needs the
 * keyframes that only `ITweenCurve` carries. `math/curve.ts` routes it before this is ever
 * reached; a `Custom` arriving here means a caller bypassed the curve, and the identity is
 * the one answer that neither throws nor invents a shape.
 */
export function easeAt(ease, time) {
    const t = clamp01(time);
    // ENDPOINTS ARE PINNED, in one place, rather than left to each closed form's float luck.
    // Three of them miss by an ulp otherwise — `outBounce(1)` lands on 1.0000000000000002 and
    // `outOverhead(0)` on −2.2e−16 — which is a value tween that ends fractionally past its
    // destination and a "back" ease that starts fractionally behind its start. Both are
    // invisible until something compares against the authored number and disagrees.
    if (t <= 0)
        return ease === ETweenEase.AntiLinear ? 1 : 0;
    if (t >= 1)
        return ease === ETweenEase.AntiLinear ? 0 : 1;
    switch (ease) {
        case ETweenEase.Linear:
            return t;
        case ETweenEase.AntiLinear:
            return 1 - t;
        case ETweenEase.AlmostIdentity:
            return almostIdentity(t);
        case ETweenEase.InQuadratic:
            return t * t;
        case ETweenEase.OutQuadratic:
            return 1 - (1 - t) * (1 - t);
        case ETweenEase.InOutQuadratic:
            return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) * (-2 * t + 2)) / 2;
        case ETweenEase.InCubic:
            return t ** 3;
        case ETweenEase.OutCubic:
            return 1 - (1 - t) ** 3;
        case ETweenEase.InOutCubic:
            return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        case ETweenEase.InQuartic:
            return t ** 4;
        case ETweenEase.OutQuartic:
            return 1 - (1 - t) ** 4;
        case ETweenEase.InOutQuartic:
            return t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
        case ETweenEase.InQuintic:
            return t ** 5;
        case ETweenEase.OutQuintic:
            return 1 - (1 - t) ** 5;
        case ETweenEase.InOutQuintic:
            return t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2;
        case ETweenEase.InSinusoidal:
            return 1 - Math.cos(t * HALF_PI);
        case ETweenEase.OutSinusoidal:
            return Math.sin(t * HALF_PI);
        case ETweenEase.InOutSinusoidal:
            return -(Math.cos(Math.PI * t) - 1) / 2;
        case ETweenEase.InExponential:
            return t <= 0 ? 0 : 2 ** (10 * t - 10);
        case ETweenEase.OutExponential:
            return t >= 1 ? 1 : 1 - 2 ** (-10 * t);
        case ETweenEase.InOutExponential:
            if (t <= 0)
                return 0;
            if (t >= 1)
                return 1;
            return t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2;
        case ETweenEase.InCircular:
            return 1 - Math.sqrt(1 - t * t);
        case ETweenEase.OutCircular:
            return Math.sqrt(1 - (t - 1) * (t - 1));
        case ETweenEase.InOutCircular:
            return t < 0.5 ? (1 - Math.sqrt(1 - 2 * t * (2 * t))) / 2 : (Math.sqrt(1 - (-2 * t + 2) * (-2 * t + 2)) + 1) / 2;
        case ETweenEase.InBounce:
            return inBounce(t);
        case ETweenEase.OutBounce:
            return outBounce(t);
        case ETweenEase.InOutBounce:
            return inOutBounce(t);
        case ETweenEase.InElastic:
            return inElastic(t);
        case ETweenEase.OutElastic:
            return outElastic(t);
        case ETweenEase.InOutElastic:
            return inOutElastic(t);
        case ETweenEase.InOverhead:
            return BACK_SCALE * t ** 3 - BACK_OVERSHOOT * t * t;
        case ETweenEase.OutOverhead:
            return 1 + BACK_SCALE * (t - 1) ** 3 + BACK_OVERSHOOT * (t - 1) * (t - 1);
        case ETweenEase.InOutOverhead:
            return inOutBack(t);
        case ETweenEase.Custom:
        default:
            return t;
    }
}
