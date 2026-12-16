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
import { driveUnitRoll } from '../compile/rolls.js';
import { curveAt } from '../math/curve.js';
import { valueChannels, vectorLerp } from '../math/value.js';
import { ETweenDrive, ETweenShakeFlags, ETweenValueChannelFlags } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export const TWEEN_DRIVE_ID_SHAKE = 'tween:shake';
/**
 * Three distant places on one noise field, so the axes do not move in lockstep.
 *
 * Arbitrary, but FIXED FOREVER: they are part of the wire format. Change one and every
 * recorded shake on every peer running the old numbers desynchronises from the new.
 */
const NOISE_OFFSET_X = 0;
const NOISE_OFFSET_Y = 137.13;
const NOISE_OFFSET_Z = 311.7;
/** A fourth region, for the `AddDirectionalNoise` jitter, so it never echoes the wave. */
const NOISE_OFFSET_JITTER = 907.31;
const SECONDS_PER_MS = 0.001;
/** Noise arrives in [−1, 1]; the jitter band is a lerp, so it needs 0..1. */
function unitOf(noise) {
    return (noise + 1) / 2;
}
/** 1 when either randomisation flag is set. Both resolve to the same seeded blend — see
 *  the note in `TWEEN_DRIVE_SHAKE_DEFINITION`. */
function randomizesDirection(flags) {
    return (flags & (ETweenShakeFlags.RandomizeDirection | ETweenShakeFlags.RandomizeDirectionPerPlay)) !== 0 ? 1 : 0;
}
/** The envelope multiplier. A permanent shake has no end to decay toward. */
function envelopeAt(shake, progress) {
    if ((shake.flags & ETweenShakeFlags.Permanent) !== 0)
        return 1;
    return curveAt(shake.envelope, progress);
}
function directionFor(shake, sample) {
    if (randomizesDirection(shake.flags) === 0)
        return { x: shake.direction.x, y: shake.direction.y, z: shake.direction.z };
    return vectorLerp(shake.direction, shake.altDirection, driveUnitRoll(sample.stream));
}
function evaluateShake(drive, sample) {
    const shake = drive.shake;
    const phase = sample.elapsedMs * SECONDS_PER_MS * shake.speed + shake.phaseOffset;
    const gain = shake.amplitude * envelopeAt(shake, sample.progress) * sample.amplitude;
    const direction = directionFor(shake, sample);
    const jitter = (shake.flags & ETweenShakeFlags.AddDirectionalNoise) !== 0 ? 1 : 0;
    const displace = (axisDirection, offset, noiseMin, noiseMax) => {
        let wave = axisDirection * sample.noise.value1(phase + offset);
        if (jitter === 1)
            wave += noiseMin + (noiseMax - noiseMin) * unitOf(sample.noise.value1(phase + NOISE_OFFSET_JITTER + offset));
        return wave * gain;
    };
    // A shake that declares no channel is a POSITIONAL shake: `ITweenShake.direction` is a
    // vector, so that is the only reading of an author who filled in a direction and left
    // `from`/`to` at the inert default.
    const declared = valueChannels(drive.from, drive.to);
    const channels = declared === ETweenValueChannelFlags.None ? ETweenValueChannelFlags.Vector : declared;
    // The scalar axis has no direction to point along, so it rides the undisplaced wave.
    const scalar = (channels & ETweenValueChannelFlags.Scalar) !== 0 ? displace(1, NOISE_OFFSET_X, shake.noiseMin.x, shake.noiseMax.x) : 0;
    const vector = (channels & ETweenValueChannelFlags.Vector) !== 0;
    return {
        channels,
        scalar: drive.from.scalar + scalar,
        vector: {
            x: drive.from.vector.x + (vector ? displace(direction.x, NOISE_OFFSET_X, shake.noiseMin.x, shake.noiseMax.x) : 0),
            y: drive.from.vector.y + (vector ? displace(direction.y, NOISE_OFFSET_Y, shake.noiseMin.y, shake.noiseMax.y) : 0),
            z: drive.from.vector.z + (vector ? displace(direction.z, NOISE_OFFSET_Z, shake.noiseMin.z, shake.noiseMax.z) : 0),
        },
        color: { r: drive.from.color.r, g: drive.from.color.g, b: drive.from.color.b, a: drive.from.color.a },
    };
}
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
export const TWEEN_DRIVE_SHAKE_DEFINITION = {
    id: TWEEN_DRIVE_ID_SHAKE,
    kind: ETweenDrive.Shake,
    evaluate: evaluateShake,
};
