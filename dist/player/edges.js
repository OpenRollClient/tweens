/**
 * Admission — the only genuinely history-dependent tier, and the reason seek still works.
 *
 * Chance, cooldown, `maxPlays` and the intensity gate are all history, so naively they
 * break `seek == play`. The resolution:
 *
 *   AN OCCURRENCE'S ADMISSION IS DECIDED ONCE, the moment the cursor FIRST ENTERS it in
 *   this playback, and the answer (1 or 0) is MEMOISED per occurrence.
 *
 * Every later sample of that occurrence — forward, backward, scrubbed — reuses the memo.
 * Seeking forward past five occurrences consumes five admissions, exactly as playing
 * through would; seeking backwards and forwards again consumes nothing. Cooldown compares
 * against the TIMELINE time of the last admitted occurrence within this playback, never
 * wall time, so it stays a pure function of the timeline.
 *
 * THE DIRECTION CONDITION IS NOT ADMISSION and deliberately does not appear below. It
 * describes the traversal, not the occurrence, so memoising it answered "yes, it played" to
 * a backward crossing of something already admitted going forward. It is resolved in
 * `player/evaluate.ts`, where a refused step drops out of the plan before anything here
 * ever sees it — and therefore consumes no `maxPlays` budget for the passes it sits out.
 *
 * CROSS-PLAYBACK COOLDOWN IS A DIFFERENT THING. Feels' "do not retrigger this hit-flash"
 * is wall-clock, it belongs at `play()` time before any timeline exists, and it must never
 * reach a trace. If it ever migrates into the timeline, determinism dies quietly.
 *
 * `NotIdempotent` is NOT part of admission. A side-effecting step is admitted normally and
 * then has its EDGE suppressed off the live-forward pass, so the value trace of a scrub
 * still matches the value trace of a play — only the side effect is skipped.
 */
import { ETweenStepFlags, ETweenStepKindFlags } from '../types/index.js';
/** `min === max === 0` means ungated — the shipped default. */
function gatePasses(min, max, intensity) {
    if (min === 0 && max === 0)
        return 1;
    return intensity >= min && intensity <= max ? 1 : 0;
}
/**
 * Decide, or recall, whether an occurrence plays.
 *
 * MUTATES the runtime on a first decision — that is the point: the memo, the lifetime
 * play count and the cooldown anchor all advance exactly once per occurrence, however many
 * times the cursor later crosses it.
 */
export function admit(input) {
    const memo = input.runtime.admissions.get(input.occurrence);
    if (memo !== undefined)
        return memo;
    const timing = input.step.timing;
    let allowed = 1;
    if (gatePasses(timing.intensityGate.min, timing.intensityGate.max, input.intensity) === 0)
        allowed = 0;
    else if (timing.maxPlays > 0 && input.runtime.playCount >= timing.maxPlays)
        allowed = 0;
    // UNSIGNED distance: a cooldown is a spacing rule, and spacing has no sign. On a
    // backward pass (ping-pong, `reverse()`) the timeline totals of successive crossings
    // DESCEND, so the signed delta was negative for every occurrence after the first —
    // which read as "inside the cooldown" and refused a crossing 500 ms away as readily as
    // one 5 ms away. One admission per backward pass, however sparse the schedule.
    else if (timing.cooldownMs > 0 && input.runtime.lastAdmittedAtMs >= 0 && Math.abs(input.totalMs - input.runtime.lastAdmittedAtMs) < timing.cooldownMs)
        allowed = 0;
    else if (input.rolls.chance === 0)
        allowed = 0;
    input.runtime.admissions.set(input.occurrence, allowed);
    if (allowed === 1) {
        input.runtime.playCount += 1;
        input.runtime.lastAdmittedAtMs = input.totalMs;
    }
    return allowed;
}
/**
 * 1 when this step's EDGE must be suppressed on this traversal.
 *
 * A `NotIdempotent` step — declared on the step or on its registered kind — fires only on
 * live forward playback. The engine cannot detect side effects itself, so an author who
 * omits the flag gets a duplicate side effect on every seek; that is stated in the
 * contract and is not something the player can fix.
 */
export function suppressEdge(step, kindFlags, liveForward) {
    if (liveForward === 1)
        return 0;
    const stepIrreversible = (step.flags & ETweenStepFlags.NotIdempotent) !== 0;
    const kindIrreversible = (kindFlags & ETweenStepKindFlags.NotIdempotent) !== 0;
    return stepIrreversible || kindIrreversible ? 1 : 0;
}
