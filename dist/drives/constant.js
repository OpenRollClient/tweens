/**
 * The Constant drive — hold a level for the whole window.
 *
 *   result = origin + (to − origin) · amplitude,  for every cursor inside the step
 *
 * It is deliberately the Curve drive with the shape pinned at 1: a level that OCCUPIES
 * DURATION. That is the difference from `Instant`, which is a snap at a single instant and
 * ignores `ETweenValueMode` entirely — the two agree on the number and disagree on what the
 * step means, which is the distinction the author is making when they pick one.
 *
 * What it is for: pinning a channel while something else runs (a light held on for 300 ms,
 * a bus ducked for the length of a cue), and as the base a `Relative` step offsets from.
 * Intensity still scales it like
 * everything else — a level is not an exemption.
 */
import { driveOrigin, driveReach } from './mode.js';
import { valueAdd } from '../math/value.js';
import { ETweenDrive } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export const TWEEN_DRIVE_ID_CONSTANT = 'tween:constant';
function evaluateConstant(drive, sample) {
    const origin = driveOrigin(drive, sample);
    return valueAdd(origin, driveReach(drive, origin, sample.amplitude));
}
export const TWEEN_DRIVE_CONSTANT_DEFINITION = {
    id: TWEEN_DRIVE_ID_CONSTANT,
    kind: ETweenDrive.Constant,
    evaluate: evaluateConstant,
};
