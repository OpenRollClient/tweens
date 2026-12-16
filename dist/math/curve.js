/**
 * Curve evaluation — a built-in ease, or authored keyframes, then the remap.
 *
 * `ITweenCurve` is one struct carrying both: `ease` picks a built-in shape, and `Custom`
 * says "read `keys` instead". Everything that shapes a number over normalised time goes
 * through here — the Curve drive, the shake envelope, and any recipe that wants a shape
 * without a tween.
 *
 * CUSTOM KEYS ARE CUBIC HERMITE, with the tangents read as `dValue/dTime` in NORMALISED
 * curve time (ruling #11 — the Unity `AnimationCurve` convention). That is the only reading
 * under which an authored curve ports over without re-deriving its slopes, and without it
 * the wire format is ambiguous between two implementations that both look correct.
 *
 * THE REMAP IS NOT SUGAR. `remap` maps the curve's own 0 and 1 onto real numbers, which is
 * what lets ONE authored 0 → 1 shape serve every property — the most-repeated idea in the
 * Feel plugin. `TWEEN_RANGE_UNIT` (the shipped default) makes it the identity, so a caller
 * that does not care never sees it.
 */
import { clamp01, easeAt } from './ease.js';
import { ETweenEase } from '../types/index.js';
/**
 * Evaluate authored keyframes at normalised time.
 *
 * Outside the key range the curve HOLDS its end value rather than extrapolating: a Hermite
 * segment extended past its own span diverges fast, and an envelope that overshoots its
 * last key is a shake that never stops.
 *
 * An EMPTY key list answers the identity. A `Custom` curve with no keys is an authoring
 * mistake, and the identity is the reading that keeps the animation running at authored
 * timing instead of pinning it to zero.
 */
export function keysAt(keys, time) {
    const t = clamp01(time);
    const first = keys[0];
    if (!first)
        return t;
    if (t <= first.time)
        return first.value;
    const last = keys[keys.length - 1];
    if (!last)
        return first.value;
    if (t >= last.time)
        return last.value;
    for (let index = 0; index + 1 < keys.length; index += 1) {
        const from = keys[index];
        const to = keys[index + 1];
        if (!from || !to)
            continue;
        if (t < from.time || t > to.time)
            continue;
        const span = to.time - from.time;
        // Two keys at the same instant are a step: the later one wins, with no division.
        if (!(span > 0))
            return to.value;
        const u = (t - from.time) / span;
        const u2 = u * u;
        const u3 = u2 * u;
        // The Hermite basis. `span` scales the tangents because they are stated per unit of
        // CURVE time, not per unit of segment time.
        const h00 = 2 * u3 - 3 * u2 + 1;
        const h10 = u3 - 2 * u2 + u;
        const h01 = -2 * u3 + 3 * u2;
        const h11 = u3 - u2;
        return h00 * from.value + h10 * span * from.outTangent + h01 * to.value + h11 * span * to.inTangent;
    }
    return last.value;
}
/** The curve's own shape, before the remap — 0..1 for the monotone families. */
export function curveShape(curve, time) {
    if (curve.ease === ETweenEase.Custom)
        return keysAt(curve.keys, time);
    return easeAt(curve.ease, time);
}
/** The shape mapped onto `remap`. This is what every consumer actually wants. */
export function curveAt(curve, time) {
    const shape = curveShape(curve, time);
    return curve.remap.min + (curve.remap.max - curve.remap.min) * shape;
}
