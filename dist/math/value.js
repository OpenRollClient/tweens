/**
 * `ITweenValue` algebra.
 *
 * `shared/classes/structs/vector.ts` is pure data with no math on it, so the operations
 * live here rather than being scattered through the drives. Everything is allocating and
 * pure: a drive returns a fresh value, and the player owns whatever it does with it.
 *
 * CHANNELS ARE THE POINT. A value carries scalar, vector and colour with the inert parts
 * at zero, and `channels` says which parts are live. Every operation below propagates the
 * channel mask so a scalar tween can never clobber a colour a different step owns.
 */
import { quantize } from './quantize.js';
import { ETweenValueChannelFlags, TWEEN_VALUE_ZERO } from '../types/index.js';
/** Deep copy — the structs are nested, so a spread alone would share the vector. */
export function valueClone(value) {
    return {
        channels: value.channels,
        scalar: value.scalar,
        vector: { x: value.vector.x, y: value.vector.y, z: value.vector.z },
        color: { r: value.color.r, g: value.color.g, b: value.color.b, a: value.color.a },
    };
}
/** The inert value, freshly allocated. Never hand out `TWEEN_VALUE_ZERO` itself. */
export function valueZero() {
    return valueClone(TWEEN_VALUE_ZERO);
}
/** Union of the live channels of both operands. */
export function valueChannels(a, b) {
    return a.channels | b.channels;
}
export function valueAdd(a, b) {
    return {
        channels: valueChannels(a, b),
        scalar: a.scalar + b.scalar,
        vector: { x: a.vector.x + b.vector.x, y: a.vector.y + b.vector.y, z: a.vector.z + b.vector.z },
        color: { r: a.color.r + b.color.r, g: a.color.g + b.color.g, b: a.color.b + b.color.b, a: a.color.a + b.color.a },
    };
}
export function valueSubtract(a, b) {
    return {
        channels: valueChannels(a, b),
        scalar: a.scalar - b.scalar,
        vector: { x: a.vector.x - b.vector.x, y: a.vector.y - b.vector.y, z: a.vector.z - b.vector.z },
        color: { r: a.color.r - b.color.r, g: a.color.g - b.color.g, b: a.color.b - b.color.b, a: a.color.a - b.color.a },
    };
}
/** Uniform scale. The channel mask is preserved — scaling by 0 is still a live write. */
export function valueScale(value, factor) {
    return {
        channels: value.channels,
        scalar: value.scalar * factor,
        vector: { x: value.vector.x * factor, y: value.vector.y * factor, z: value.vector.z * factor },
        color: { r: value.color.r * factor, g: value.color.g * factor, b: value.color.b * factor, a: value.color.a * factor },
    };
}
/** Component-wise linear blend. `t` is not clamped — overshoot is a legal easing result. */
export function valueLerp(from, to, t) {
    return {
        channels: valueChannels(from, to),
        scalar: from.scalar + (to.scalar - from.scalar) * t,
        vector: {
            x: from.vector.x + (to.vector.x - from.vector.x) * t,
            y: from.vector.y + (to.vector.y - from.vector.y) * t,
            z: from.vector.z + (to.vector.z - from.vector.z) * t,
        },
        color: {
            r: from.color.r + (to.color.r - from.color.r) * t,
            g: from.color.g + (to.color.g - from.color.g) * t,
            b: from.color.b + (to.color.b - from.color.b) * t,
            a: from.color.a + (to.color.a - from.color.a) * t,
        },
    };
}
/**
 * Take `next`'s live channels and keep `base` everywhere else.
 *
 * This is what stops a scalar step from writing zeros over a colour that some other step
 * owns: the resolver receives the whole struct, so the parts the step does not claim must
 * still carry the value that was already there.
 */
export function valueMerge(base, next) {
    const live = next.channels;
    const takeScalar = (live & ETweenValueChannelFlags.Scalar) !== 0;
    const takeVector = (live & ETweenValueChannelFlags.Vector) !== 0;
    const takeColor = (live & ETweenValueChannelFlags.Color) !== 0;
    return {
        channels: base.channels | live,
        scalar: takeScalar ? next.scalar : base.scalar,
        vector: takeVector ? { x: next.vector.x, y: next.vector.y, z: next.vector.z } : { x: base.vector.x, y: base.vector.y, z: base.vector.z },
        color: takeColor ? { r: next.color.r, g: next.color.g, b: next.color.b, a: next.color.a } : { r: base.color.r, g: base.color.g, b: base.color.b, a: base.color.a },
    };
}
/** Exact structural equality, channels included. */
export function valueEquals(a, b) {
    if (a.channels !== b.channels || a.scalar !== b.scalar)
        return 0;
    if (a.vector.x !== b.vector.x || a.vector.y !== b.vector.y || a.vector.z !== b.vector.z)
        return 0;
    if (a.color.r !== b.color.r || a.color.g !== b.color.g || a.color.b !== b.color.b || a.color.a !== b.color.a)
        return 0;
    return 1;
}
/** Round every component. Applied on the way to a resolver and on the way to a trace. */
export function valueQuantize(value) {
    return {
        channels: value.channels,
        scalar: quantize(value.scalar),
        vector: { x: quantize(value.vector.x), y: quantize(value.vector.y), z: quantize(value.vector.z) },
        color: { r: quantize(value.color.r), g: quantize(value.color.g), b: quantize(value.color.b), a: quantize(value.color.a) },
    };
}
// Vector helpers
export function vectorClone(vector) {
    return { x: vector.x, y: vector.y, z: vector.z };
}
export function vectorScale(vector, factor) {
    return { x: vector.x * factor, y: vector.y * factor, z: vector.z * factor };
}
export function vectorLerp(from, to, t) {
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
}
// Colour helpers
export function colorClone(color) {
    return { r: color.r, g: color.g, b: color.b, a: color.a };
}
