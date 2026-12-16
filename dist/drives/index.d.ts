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
import type { ITweenDriveDefinition } from '../types/index.js';
/** Every built-in, in the order the service registers them. */
export declare const TWEEN_BUILTIN_DRIVES: readonly ITweenDriveDefinition[];
/**
 * What an unregistered drive kind resolves to: hold the value the step started with.
 *
 * A null object rather than an `undefined` return, so "T2's drives are not registered yet"
 * is an ordinary code path that produces a defensible value, not a crash halfway through
 * a board transition.
 */
export declare const TWEEN_DRIVE_NULL: ITweenDriveDefinition;
