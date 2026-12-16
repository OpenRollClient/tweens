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
import type { ITweenVector3 } from '../ports.js';
import type { ITweenColor, ITweenValue } from '../types/index.js';
import { ETweenValueChannelFlags } from '../types/index.js';
/** Deep copy — the structs are nested, so a spread alone would share the vector. */
export declare function valueClone(value: ITweenValue): ITweenValue;
/** The inert value, freshly allocated. Never hand out `TWEEN_VALUE_ZERO` itself. */
export declare function valueZero(): ITweenValue;
/** Union of the live channels of both operands. */
export declare function valueChannels(a: ITweenValue, b: ITweenValue): ETweenValueChannelFlags;
export declare function valueAdd(a: ITweenValue, b: ITweenValue): ITweenValue;
export declare function valueSubtract(a: ITweenValue, b: ITweenValue): ITweenValue;
/** Uniform scale. The channel mask is preserved — scaling by 0 is still a live write. */
export declare function valueScale(value: ITweenValue, factor: number): ITweenValue;
/** Component-wise linear blend. `t` is not clamped — overshoot is a legal easing result. */
export declare function valueLerp(from: ITweenValue, to: ITweenValue, t: number): ITweenValue;
/**
 * Take `next`'s live channels and keep `base` everywhere else.
 *
 * This is what stops a scalar step from writing zeros over a colour that some other step
 * owns: the resolver receives the whole struct, so the parts the step does not claim must
 * still carry the value that was already there.
 */
export declare function valueMerge(base: ITweenValue, next: ITweenValue): ITweenValue;
/** Exact structural equality, channels included. */
export declare function valueEquals(a: ITweenValue, b: ITweenValue): number;
/** Round every component. Applied on the way to a resolver and on the way to a trace. */
export declare function valueQuantize(value: ITweenValue): ITweenValue;
export declare function vectorClone(vector: ITweenVector3<number>): ITweenVector3<number>;
export declare function vectorScale(vector: ITweenVector3<number>, factor: number): ITweenVector3<number>;
export declare function vectorLerp(from: ITweenVector3<number>, to: ITweenVector3<number>, t: number): ITweenVector3<number>;
export declare function colorClone(color: ITweenColor): ITweenColor;
