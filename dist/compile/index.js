/**
 * `compilePass` — the COMPILE/RUN seam.
 *
 * Pure. No clock, no service, no I/O: it takes a spec, a context, a policy, a pass index
 * and an rng stream, and returns data. That is what lets `service/timeline.test.ts` assert
 * position, label, repeat and duration behaviour with no clock in the process at all.
 *
 * COMPILATION IS PER LOOP PASS, not per play, because rolls must be re-taken per pass —
 * a 50%-chance step in a looping ambient must fire roughly half the passes rather than
 * being decided once forever. That costs O(steps) allocation per pass, which is why the
 * `deterministic` fast path exists: when no roll in the sequence can change its geometry,
 * the caller may reuse the previous pass's timeline instead of recompiling.
 */
import { layoutPass } from './layout.js';
import { flattensInline, TWEEN_MAX_NESTING } from './nesting.js';
import { passStream } from './rolls.js';
import { ETweenStepFlags, TWEEN_STEP_KIND_SEQUENCE } from '../types/index.js';
/** The recursion behind `isDeterministic`, depth-capped exactly like the flatten itself —
 *  a child the layout drops cannot change geometry, so it cannot count against reuse. */
function deterministicFrame(spec, depth) {
    for (const step of spec.steps) {
        if ((step.flags & ETweenStepFlags.RandomizeDuration) !== 0 && step.timing.randomDurationScale.max > 0)
            return 0;
        if (step.kindId !== TWEEN_STEP_KIND_SEQUENCE)
            continue;
        if (depth + 1 > TWEEN_MAX_NESTING)
            continue;
        for (const child of step.payload.sequences) {
            if (flattensInline(step, child) === 0)
                continue;
            if (deterministicFrame(child, depth + 1) === 0)
                return 0;
        }
    }
    return 1;
}
/**
 * 1 when no roll can change this sequence's geometry, so one compiled pass serves them
 * all. Only the duration roll is geometric — chance keeps its slot, and amplitude,
 * direction and spring rolls do not move a start time.
 *
 * FLATTENED CHILDREN COUNT: a duration roll inside an inline child moves the parent's own
 * geometry now, so the walk recurses through exactly the children the layout flattens —
 * an independent child play (loops, slug ref) rolls on its own timeline and stays out.
 */
export function isDeterministic(spec) {
    return deterministicFrame(spec, 0);
}
export function compilePass(input) {
    const tempo = input.spec.durationScale > 0 ? input.spec.durationScale : 1;
    const stream = passStream(input.stream, input.passIndex);
    const layout = layoutPass(input.spec, stream, tempo);
    return {
        specId: input.spec.id,
        passIndex: input.passIndex,
        durationMs: layout.durationMs,
        steps: layout.steps,
        labels: layout.labels,
        // One row per `tween:hold` step (T3): the layout resolved each barrier into a static
        // time shift, and this is the record of where it released.
        barriers: layout.barriers,
        issues: layout.issues,
        stream,
        intensity: input.context.intensity,
        durationScale: tempo,
        deterministic: isDeterministic(input.spec),
        flags: input.spec.flags,
    };
}
