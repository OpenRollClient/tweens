/**
 * Stable identity — every id the engine uses is minted here.
 *
 * `TWEEN_STEP_DEFAULTS.id` is `''`, and a step id keys the rng derivation, the
 * `orc.time.steps` accumulator, the runtime state map and the trace. Two steps sharing an
 * id therefore collapse into ONE derived stream and ONE spring accumulator, silently and
 * with no error anywhere. Nothing in the contracts makes minting mandatory, so it is
 * mandatory here instead: one file, so a silent id collision cannot happen twice.
 */
/** Fallback id for a step the author left unnamed. Keyed by COMPILED index, so a
 *  prepend cannot silently rename a later step's stream. */
export function fallbackStepId(compiledIndex) {
    return `step#${compiledIndex}`;
}
/**
 * Disambiguate a duplicate. Deterministic and order-stable: the first occurrence keeps
 * the authored id and later ones take `~1`, `~2`, … in compiled order.
 */
export function disambiguateStepId(id, seen) {
    if (!seen.has(id)) {
        seen.set(id, 1);
        return id;
    }
    // A collision with an already-authored `id~1` is possible; keep bumping until free.
    let bump = seen.get(id) ?? 1;
    let candidate = `${id}~${bump}`;
    while (seen.has(candidate)) {
        bump += 1;
        candidate = `${id}~${bump}`;
    }
    seen.set(id, bump + 1);
    seen.set(candidate, 1);
    return candidate;
}
/**
 * Namespaced id for a FLATTENED child's step: the container's minted id, a slash, the
 * child's own raw id (authored, or the compiled-index fallback above).
 *
 * The namespace is what keys a flattened child's rng off the PARENT pass seed — the child
 * draws `passSeed.derive('n/x')` where the same spec standalone draws `passSeed.derive('x')`
 * from its OWN play seed. A flattened child is therefore deterministic under the parent's
 * seed and deliberately does NOT match what the same spec rolls standalone; that is a
 * recorded property (`docs/core/tweens/plan.md` §7 T3), not an accident.
 *
 * Collisions stay impossible the same way they already are: every minted id — flattened or
 * not — passes through ONE `disambiguateStepId` map per pass, so an authored top-level
 * `'n/x'` beside a container `'n'` with child `'x'` yields `'n/x'` and `'n/x~1'` in
 * compiled order rather than one silently shared stream.
 */
export function childStepId(parentStepId, childId) {
    return `${parentStepId}/${childId}`;
}
/** The play-level derivation label: spec, its authored salt, and the per-play salt. */
export function playLabel(specId, specSeedLabel, contextSeedLabel) {
    return `${specId}|${specSeedLabel}|${contextSeedLabel}`;
}
/** One label per loop pass, so a 50%-chance step re-rolls each pass. */
export function passLabel(passIndex) {
    return `p${passIndex}`;
}
/** The geometry stream: one per (pass, step). Its single draw is the duration jitter. */
export function geometryLabel(stepId) {
    return stepId;
}
/** The roll stream: one per (pass, step, occurrence). Exactly four draws. */
export function occurrenceLabel(stepId, occurrence) {
    return `${stepId}#${occurrence}`;
}
/** The drive stream handed to `ITweenDriveSample.stream`, kept off the roll stream so a
 *  drive's draws can never shift the engine's own. */
export function driveLabel(stepId, occurrence) {
    return `d:${stepId}#${occurrence}`;
}
/** Play handles. A counter, not a random id: a handle reaches the trace. */
export function playHandle(sequence) {
    return `tween:${sequence}`;
}
