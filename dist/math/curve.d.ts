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
import type { ITweenCurve, ITweenCurveKey } from '../types/index.js';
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
export declare function keysAt(keys: readonly ITweenCurveKey[], time: number): number;
/** The curve's own shape, before the remap — 0..1 for the monotone families. */
export declare function curveShape(curve: ITweenCurve, time: number): number;
/** The shape mapped onto `remap`. This is what every consumer actually wants. */
export declare function curveAt(curve: ITweenCurve, time: number): number;
