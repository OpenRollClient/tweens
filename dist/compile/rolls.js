/**
 * THE ONLY PLACE `orc.tweens` DERIVES OR DRAWS.
 *
 * The stream ladder, exactly:
 *
 *   root     = orc.rng.stream('tweens')                        // once, at service boot
 *   playSeed = root.derive(`${specId}|${specSeed}|${ctxSeed}`)
 *   passSeed = playSeed.derive(`p${passIndex}`)
 *   geomSeed = passSeed.derive(stepId)                         // 1 draw
 *   rollSeed = passSeed.derive(`${stepId}#${occurrence}`)      // 4 draws
 *   driveSeed = passSeed.derive(`d:${stepId}#${occurrence}`)   // the drive's own
 *
 * DERIVATION PER (PASS, STEP, OCCURRENCE) RATHER THAN ONE ADVANCING STREAM is the
 * load-bearing decision. A single shared stream makes draw N depend on how many steps ran
 * before it, so a seek that skipped a step would desync everything after it — the exact
 * failure the plan's §4.3 forbids. Derived streams are position-independent: skipping,
 * seeking, reversing or a failed chance roll cannot shift any other step's randomness.
 *
 * The cost is a derive (an FNV hash, a splitmix seeding and 12 sfc32 warm-up rounds)
 * instead of a draw. Negligible per pass and ruinous per frame — hence the rule that this
 * file is the only one in the engine that calls `derive` or takes a draw, and the rule is
 * mechanically checked by `service/purity.test.ts`.
 *
 * THE DRAW BUDGET IS FIXED AND CONTRACTUAL: 1 geometry draw per (pass, step), 4 rolls per
 * (pass, step, occurrence), ALWAYS, regardless of which flags are set. Every draw is taken
 * unconditionally and applied conditionally, which makes `ITweenRngStream.count` an assertable
 * invariant and stops an author toggling `chance` from shifting that step's duration
 * jitter.
 */
import { driveLabel, geometryLabel, occurrenceLabel, passLabel, playLabel } from './ids.js';
import { ETweenStepFlags } from '../types/index.js';
/** One derive per play. Two concurrent plays of one spec differ by `context.seedLabel`. */
export function playStream(root, spec, context) {
    return root.derive(playLabel(spec.id, spec.seedLabel, context.seedLabel));
}
/** One derive per loop pass. Re-rolling per pass is why a 50%-chance step in an ambient
 *  loop fires roughly half the passes instead of being decided once forever. */
export function passStream(play, passIndex) {
    return play.derive(passLabel(passIndex));
}
/**
 * The geometry draw — `[1] randomDurationScale`.
 *
 * Taken once per (pass, step) and NOT per occurrence, deliberately: a per-occurrence
 * duration would make every occurrence a different length, breaking the O(1) lookup
 * `k = floor((cursor - startMs) / (spanMs + gapMs))` and making `repeats: -1`
 * unrepresentable. Timing-affecting rolls are per step; the rest are per occurrence,
 * where an author expects them to vary.
 */
export function geometryRoll(pass, stepId, timing, flags) {
    const stream = pass.derive(geometryLabel(stepId));
    const drawn = stream.float(timing.randomDurationScale.min, timing.randomDurationScale.max);
    const wanted = (flags & ETweenStepFlags.RandomizeDuration) !== 0;
    const usable = timing.randomDurationScale.max > 0;
    return wanted && usable ? drawn : 1;
}
/**
 * The four per-occurrence draws, in the order that IS the schema.
 *
 * Computed lazily rather than expanded at compile time so an unbounded step
 * (`repeats: -1`) stays representable. That costs nothing in determinism: derivation is
 * position-independent, so drawing occurrence 7's rolls now or at compile time gives the
 * same four numbers.
 */
export function occurrenceRolls(pass, stepId, occurrence, timing, amplitude) {
    const stream = pass.derive(occurrenceLabel(stepId, occurrence));
    const chance = stream.chance(timing.chance);
    const amplitudeRoll = stream.float(amplitude.min, amplitude.max);
    const direction = stream.float(0, 1);
    const spring = stream.float(0, 1);
    return { chance, amplitude: amplitudeRoll, direction, spring };
}
/**
 * The stream handed to a drive.
 *
 * SEMANTICS, because the contract does not state them and a wrong reading breaks seek
 * silently: this is a SEEDED CONSTANT SOURCE, not an entropy source. The player restores
 * it to this freshly-derived position before every `evaluate` call, so a drive that draws
 * gets the same numbers on frame 1 and on frame 400 of the same occurrence. Without that,
 * a drive's stream position would be frame-count-dependent and `seek(t)` would stop
 * matching play-to-`t` — only for custom drives, and only sometimes.
 */
export function driveStream(pass, stepId, occurrence) {
    return pass.derive(driveLabel(stepId, occurrence));
}
/**
 * The one unit draw a built-in drive takes from its restored stream — the spring's random
 * target, the shake's direction blend.
 *
 * It lives HERE, not in the drive files, because this file is the single place allowed to
 * touch the draw surface (`service/purity.test.ts` holds that mechanically). Because the
 * player restores `ITweenDriveSample.stream` to its derived snapshot before every evaluate,
 * this draw is a per-(pass, step, occurrence) CONSTANT: taken unconditionally by the drives
 * that own it and applied conditionally, exactly like the occurrence rolls above.
 */
export function driveUnitRoll(stream) {
    return stream.float(0, 1);
}
