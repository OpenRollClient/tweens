/**
 * The Shake drive — a PURE FUNCTION OF ELAPSED TIME, seed and parameters. Never an
 * accumulator, and that is the whole design.
 *
 *     phase       = elapsed(s) · speed + phaseOffset
 *     axis wave   = noise.value1(phase + axisOffset)          ∈ [−1, 1]
 *     result      = from + direction · wave · amplitude · envelope(progress) · sample.amplitude
 *
 * CONTINUOUS VALUE NOISE RATHER THAN DRAWS is what makes a shake seekable: sampling a
 * function of time gives the same displacement whether you played to `t` or jumped to it,
 * where consuming a stream would give whatever the frame count happened to leave behind. It
 * also costs no stream position at all, so a shake cannot desync anything downstream of it.
 *
 * UNITS. `speed` is cycles per SECOND, so elapsed milliseconds are converted first. The
 * plan's snippet writes `elapsedMs * speed` without the conversion; taken literally, Feel's
 * tuned `speed: 20` would sample twenty noise units per millisecond and produce white noise
 * rather than a shake. The conversion is the only reading under which the tuned defaults
 * mean what they meant in the plugin they came from.
 *
 * `phaseOffset` exists so two shakes on one target do not beat against each other, and it
 * is applied before the noise rather than after — offsetting the OUTPUT would just scale
 * two identical waves.
 *
 * THE ENVELOPE is attack, sustain and decay in one curve — the shipped default is
 * `(0,0) (0.3,1) (1,0)`, so a shake rises over the first 30% and falls away over the rest.
 * A `Permanent` shake ignores the drive duration by definition, so it has no progress to
 * shape and holds full amplitude until something stops it.
 *
 * NOT IMPLEMENTED HERE, and reported rather than faked: `Interruptible` ("a new shake on the
 * same binding may cut this one short") is a decision about two PLAYS, not about one sample,
 * so no pure drive can honour it. It needs a live per-binding shake registry above the
 * player.
 */
import type { ITweenDriveDefinition } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export declare const TWEEN_DRIVE_ID_SHAKE: string;
/**
 * `RandomizeDirection` and `RandomizeDirectionPerPlay` COLLAPSE onto the same blend here,
 * and that is reported rather than papered over.
 *
 * "Once, at build" has no meaning in this engine: a sequence is DATA with no build phase, so
 * the earliest a direction can be picked is the play that reads it. The only seeded source a
 * drive is given is `ITweenDriveSample.stream`, derived per (pass, step, occurrence), so both
 * flags resolve to one draw from it — stable for the whole occurrence, different on the next
 * play, identical on every peer. Distinguishing them needs a play-scoped seed on the sample.
 */
export declare const TWEEN_DRIVE_SHAKE_DEFINITION: ITweenDriveDefinition;
