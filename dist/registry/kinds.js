/**
 * The five built-in step kinds.
 *
 * They are built in rather than registered by a consumer because each is a TIMELINE
 * primitive rather than any one domain's verb: a cue names a moment, an interval occupies
 * one, a callback is what an imperative builder produces, a nested sequence is how
 * composition works, and a hold is where the compiler parks a barrier. Everything else —
 * `CueAudio`, `SetChannel`, `PushLayer` — is a domain registration, which is exactly why
 * `orc.tweens` never learns what audio or VFX are.
 *
 * `tween:cue` is the important one. A cue carries no command, no target and no knowledge
 * of what it means: the producer announces and whoever cares decides, so a cue with no
 * subscriber is a no-op. That is the event law recursed onto a sequence.
 */
import { flattensInline } from '../compile/nesting.js';
import { ETweenStepKindFlags, TWEEN_STEP_KIND_CALLBACK, TWEEN_STEP_KIND_CUE, TWEEN_STEP_KIND_HOLD, TWEEN_STEP_KIND_INTERVAL, TWEEN_STEP_KIND_SEQUENCE } from '../types/index.js';
export function buildBuiltinStepKinds(ports) {
    return [cueKind(ports), intervalKind(), callbackKind(ports), sequenceKind(ports), holdKind()];
}
/** Emits an `ITweenCueEvent` named by `ITweenPayload.ref`, carrying the pass that produced
 *  it. The engine REPORTS the phase rather than suppressing the cue, because it cannot
 *  know which reaction is safe — a gameplay service takes `LiveForward` only, a subtitle
 *  takes `CatchUp` too. */
function cueKind(ports) {
    return {
        id: TWEEN_STEP_KIND_CUE,
        flags: ETweenStepKindFlags.RequiresPayload,
        run(step, context) {
            if (step.payload.ref === '')
                return;
            ports.cue({ name: step.payload.ref, phase: context.phase, handle: context.handle, atMs: context.atMs });
        },
    };
}
/** Dead time: it occupies duration and does nothing, so the next append lands later. */
function intervalKind() {
    return {
        id: TWEEN_STEP_KIND_INTERVAL,
        flags: ETweenStepKindFlags.None,
        run(_step, _context) { },
    };
}
/**
 * A holding pause. COMPILE-TIME GEOMETRY: `compile/layout.ts` resolved the barrier into a
 * static time shift when the pass was compiled, so by the time this kind runs there is
 * nothing left to wait for — its edge fires at the release instant and does nothing, like
 * the interval. The player never parks, and `ETweenPlaybackFlags.Holding` stays reserved
 * for a future runtime-gated kind.
 */
function holdKind() {
    return {
        id: TWEEN_STEP_KIND_HOLD,
        flags: ETweenStepKindFlags.None,
        run(_step, _context) { },
    };
}
/**
 * A builder callback.
 *
 * A function cannot live in `ITweenPayload` (strings, numbers, values and nested sequences
 * only), so the builder mints a ref, registers the function under it, and writes the ref
 * into `payload.ref`. Inherently `NotIdempotent` — an arbitrary closure is not safe to
 * re-run on a scrub — and the spec that holds one is forced `LocalOnly`, both of which the
 * contracts already state.
 */
function callbackKind(ports) {
    return {
        id: TWEEN_STEP_KIND_CALLBACK,
        flags: ETweenStepKindFlags.NotIdempotent | ETweenStepKindFlags.RequiresPayload,
        run(step, _context) {
            if (step.payload.ref === '')
                return;
            ports.callback(step.payload.ref)();
        },
    };
}
/**
 * Nesting — THE SPLIT, and this comment is its record (T3, `docs/core/tweens/plan.md` §7):
 *
 *   INLINE CHILDREN THE COMPILER CAN FLATTEN are already on the parent timeline —
 *   `compile/layout.ts` inlined their steps at this step's resolved start, so the parent
 *   seeks, reverses and late-joins them as one timeline. Spawning them here would play
 *   them twice, so this kind runs only what `flattensInline` REFUSES. One predicate,
 *   shared with the compiler (`compile/nesting.ts`), is what keeps the two sides from
 *   ever disagreeing about who owns a child.
 *
 *   WHAT STAYS AN INDEPENDENT CHILD PLAY, spawned at this edge: an inline child that has
 *   no closed form inside the parent pass (the container repeats, or the child itself
 *   loops), and a child referenced BY SLUG — `payload.ref` naming a registered recipe the
 *   compiler cannot see, resolved against the recipe registry at play time.
 *
 * The kind stays `NotIdempotent`, so an independent child spawns on live forward playback
 * only — spawning while scrubbing would be a side effect the engine cannot undo. A child
 * the compiler DROPPED (depth cap, cycle) is fail-closed here too: the predicate admits
 * it, so this kind skips it, and the drop is recorded on `ITweenTimeline.issues`.
 */
function sequenceKind(ports) {
    return {
        id: TWEEN_STEP_KIND_SEQUENCE,
        flags: ETweenStepKindFlags.Nestable | ETweenStepKindFlags.NotIdempotent | ETweenStepKindFlags.RequiresPayload,
        run(step, context) {
            const inherited = ports.nestedContext(context.handle);
            for (const nested of step.payload.sequences) {
                if (flattensInline(step, nested) === 1)
                    continue;
                ports.playNested(nested, inherited);
            }
            if (step.payload.ref !== '')
                ports.playNestedRecipe(step.payload.ref, inherited);
        },
    };
}
