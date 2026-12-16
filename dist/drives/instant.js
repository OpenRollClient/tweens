/**
 * The Instant drive — snap, and the only drive T1 ships.
 *
 * It goes through the PUBLIC registry exactly like a domain-registered drive would: the
 * service registers it at construction with `registerDrive`, so the built-in path and the
 * extension path are the same code. If the built-ins needed a private path, the seam would
 * be untested until the first outside drive arrived.
 *
 * SEMANTICS:
 *   result = from + (to - from) * amplitude
 *
 * With the shipped defaults (`from` inert, amplitude 1) that is simply `to`, which is what
 * "snap" means. Amplitude scales the DISPLACEMENT rather than the destination, because
 * scaling a destination would make a half-intensity "move to the origin" mean "move
 * halfway to the origin from nowhere in particular".
 *
 * `ETweenStepFlags.Relative` is folded by the PLAYER, not here. `ITweenDriveSample` has no
 * flags — deliberately, since a drive is a pure function of drive and sample — so
 * `sample.initial` stays exactly what its doc says (the binding's value when the step
 * began) and the player rebases the drive's output onto it. A drive that peeked at step
 * flags would be the first crack in "closed engine, open vocabulary".
 */
import { valueAdd, valueScale, valueSubtract } from '../math/value.js';
import { ETweenDrive } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export const TWEEN_DRIVE_ID_INSTANT = 'tween:instant';
function evaluateInstant(drive, sample) {
    const displacement = valueScale(valueSubtract(drive.to, drive.from), sample.amplitude);
    return valueAdd(drive.from, displacement);
}
export const TWEEN_DRIVE_INSTANT_DEFINITION = {
    id: TWEEN_DRIVE_ID_INSTANT,
    kind: ETweenDrive.Instant,
    evaluate: evaluateInstant,
};
