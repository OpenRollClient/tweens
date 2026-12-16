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
import type { ITweenStepRolls, ITweenTimelineStep } from '../compile/types.js';
import type { ITweenStepRuntime } from './types.js';
import { ETweenStepKindFlags } from '../types/index.js';
/** Everything an admission decision reads that is not on the step itself. */
export interface ITweenAdmissionInput {
    step: ITweenTimelineStep;
    runtime: ITweenStepRuntime;
    rolls: ITweenStepRolls;
    occurrence: number;
    /** TOTAL play time of this instant — pass base plus the pass-local cursor. */
    totalMs: number;
    /** Amplitude for this play, for the intensity gate. */
    intensity: number;
}
/**
 * Decide, or recall, whether an occurrence plays.
 *
 * MUTATES the runtime on a first decision — that is the point: the memo, the lifetime
 * play count and the cooldown anchor all advance exactly once per occurrence, however many
 * times the cursor later crosses it.
 */
export declare function admit(input: ITweenAdmissionInput): number;
/**
 * 1 when this step's EDGE must be suppressed on this traversal.
 *
 * A `NotIdempotent` step — declared on the step or on its registered kind — fires only on
 * live forward playback. The engine cannot detect side effects itself, so an author who
 * omits the flag gets a duplicate side effect on every seek; that is stated in the
 * contract and is not something the player can fix.
 */
export declare function suppressEdge(step: ITweenTimelineStep, kindFlags: ETweenStepKindFlags, liveForward: number): number;
