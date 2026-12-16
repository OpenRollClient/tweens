/**
 * The built-in drive table — the five shapes `ETweenDrive` names.
 *
 * Addressed by `ETweenDrive`, never iterated — registration order must not be able to
 * reach a trace. Each one registers through the same public `registerDrive` a domain calls,
 * so the built-in path and the extension path are the same code and the seam cannot rot.
 *
 * A step selects its drive through `ITweenDrive.driveId` when set (ruling #5 — that is
 * how an authored spec reaches a registered custom drive), and through `ITweenDrive.kind`
 * when the id is '', which is every built-in's own path.
 *
 * THE DIVISION OF LABOUR between them is the one worth remembering: Curve is CHOREOGRAPHED
 * motion (known length, known landing), Spring is REACTIVE motion (interruptible, no fixed
 * landing), Shake is TEXTURE (a pure function of elapsed time), Constant holds a level for a
 * window and Instant snaps at an instant.
 */
import { TWEEN_DRIVE_CONSTANT_DEFINITION } from './constant.js';
import { TWEEN_DRIVE_CURVE_DEFINITION } from './curve.js';
import { TWEEN_DRIVE_INSTANT_DEFINITION } from './instant.js';
import { TWEEN_DRIVE_SHAKE_DEFINITION } from './shake.js';
import { TWEEN_DRIVE_SPRING_DEFINITION } from './spring.js';
import { valueClone } from '../math/value.js';
import { ETweenDrive } from '../types/index.js';
/** Every built-in, in the order the service registers them. */
export const TWEEN_BUILTIN_DRIVES = [
    TWEEN_DRIVE_INSTANT_DEFINITION,
    TWEEN_DRIVE_CONSTANT_DEFINITION,
    TWEEN_DRIVE_CURVE_DEFINITION,
    TWEEN_DRIVE_SPRING_DEFINITION,
    TWEEN_DRIVE_SHAKE_DEFINITION,
];
function evaluateNull(_drive, sample) {
    return valueClone(sample.initial);
}
/**
 * What an unregistered drive kind resolves to: hold the value the step started with.
 *
 * A null object rather than an `undefined` return, so "T2's drives are not registered yet"
 * is an ordinary code path that produces a defensible value, not a crash halfway through
 * a board transition.
 */
export const TWEEN_DRIVE_NULL = {
    id: 'tween:null',
    kind: ETweenDrive.Instant,
    evaluate: evaluateNull,
};
