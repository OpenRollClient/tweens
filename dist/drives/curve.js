/**
 * The Curve drive — CHOREOGRAPHED motion, and the one every UI tween is.
 *
 *   result = origin + (to − origin) · curve(progress) · amplitude
 *
 * `curve(progress)` is `math/curve.ts`: one of 33 built-in eases, or authored Hermite
 * keyframes, then the remap. A PURE FUNCTION OF PROGRESS and nothing else — no delta, no
 * substeps, no scratch — which is why seeking a curve is free and why a late joiner three
 * seconds into a transition lands on exactly the frame everyone else is on.
 *
 * `ETweenValueMode` is honoured through `drives/mode.ts`, so `ToDestination` measures from
 * the value the binding held when the step began and `Instant` pins the shape at 1 (a snap
 * still respects the remap's endpoint, which is what makes `remap` usable as a level).
 *
 * Springs are the right default for REACTIVE motion; curves are the right default for
 * CHOREOGRAPHED motion. This is the one with a known length and a known landing.
 */
import { driveOrigin, driveReach } from './mode.js';
import { curveAt } from '../math/curve.js';
import { valueAdd, valueScale } from '../math/value.js';
import { ETweenDrive, ETweenValueMode } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export const TWEEN_DRIVE_ID_CURVE = 'tween:curve';
function evaluateCurve(drive, sample) {
    const origin = driveOrigin(drive, sample);
    const shape = drive.valueMode === ETweenValueMode.Instant ? curveAt(drive.curve, 1) : curveAt(drive.curve, sample.progress);
    return valueAdd(origin, valueScale(driveReach(drive, origin, sample.amplitude), shape));
}
export const TWEEN_DRIVE_CURVE_DEFINITION = {
    id: TWEEN_DRIVE_ID_CURVE,
    kind: ETweenDrive.Curve,
    evaluate: evaluateCurve,
};
