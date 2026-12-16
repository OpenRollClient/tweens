/**
 * `ETweenValueMode`, resolved once for every drive that honours it.
 *
 * `MMF_FeedbackBase.Modes`: animate a shape, snap, or drive toward a value from wherever
 * the binding currently sits. Two questions fall out of it and both are answered here, so
 * Curve, Constant and Spring cannot answer them differently:
 *
 *   ORIGIN — what the displacement is measured from. `OverTime` and `Instant` measure from
 *   the authored `from`; `ToDestination` measures from the value the binding held WHEN THE
 *   STEP BEGAN.
 *
 *   `sample.initial`, NEVER `sample.current`, is what `ToDestination` reads. `current` is
 *   whatever the binding holds this instant — the previous frame's own output, or whatever
 *   a realizer last wrote — so a curve built on it would produce a different number for the
 *   same cursor depending on how it got there, and seek would stop matching play. `initial`
 *   is captured once per step, which is exactly the property a seekable engine needs.
 *   (A SPRING is the one shape that legitimately wants `current`, and it does not get it
 *   either, for the same reason: see `drives/spring.ts`.)
 *
 *   REACH — the displacement, already scaled by `sample.amplitude`. Amplitude scales the
 *   DISPLACEMENT rather than the destination, because scaling a destination would make a
 *   half-intensity "move to the origin" mean "move halfway to the origin from nowhere in
 *   particular". This is the same reading `drives/instant.ts` ships.
 */
import { valueScale, valueSubtract } from '../math/value.js';
import { ETweenValueMode } from '../types/index.js';
/** What the displacement is measured from. */
export function driveOrigin(drive, sample) {
    return drive.valueMode === ETweenValueMode.ToDestination ? sample.initial : drive.from;
}
/** The full displacement from `origin` to `drive.to`, after amplitude. */
export function driveReach(drive, origin, amplitude) {
    return valueScale(valueSubtract(drive.to, origin), amplitude);
}
