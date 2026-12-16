/**
 * The imperative builder — composition that still produces DATA.
 *
 * `build()` returns the same `ITweenSequenceSpec` an authored entry holds. If the two ever
 * diverge, one of them is a second engine, so the builder writes `ITweenPosition` rather
 * than remembering anything the spec cannot: `append` is `Sequential`, `join` is
 * `WithPrevious`, `insert` is `Absolute`, and a label is a row in `spec.labels`. That is
 * the whole reason `ITweenPosition` exists instead of builder-only sugar.
 *
 * `prepend` places at `Absolute 0` AND unshifts the step, so the sequential cursor of
 * everything after it moves — which is what "before everything so far" has to mean.
 *
 * A CALLBACK CANNOT LIVE IN A SPEC. `ITweenPayload` holds strings, numbers, values and
 * nested sequences, so `appendCallback` mints a ref, hands the function to the service to
 * hold under that ref, and writes the ref into `payload.ref`. The built spec is forced
 * `LocalOnly`, because a function does not survive serialisation and a peer that never saw
 * the call site could not run it.
 */
import type { ITweenBuilder, ITweenSequenceOptions, ITweenSequenceSpec, ITweenStepSpec, TTweenCallback } from './types/index.js';
/** How the builder reaches the service without importing it. */
export interface ITweenBuilderPorts {
    /** Hold a callback and answer the ref the step will carry. */
    registerCallback(run: TTweenCallback): string;
}
export declare class TweenBuilder implements ITweenBuilder {
    private readonly _ports;
    private readonly _options;
    private readonly _steps;
    private readonly _labels;
    private _cursorMs;
    private _previousStartMs;
    private _flags;
    constructor(ports: ITweenBuilderPorts, options: ITweenSequenceOptions);
    append(step: ITweenStepSpec): ITweenBuilder;
    join(step: ITweenStepSpec): ITweenBuilder;
    /**
     * `prepend` shifts EVERYTHING ALREADY PLACED, labels included.
     *
     * The step compiles first, at `Absolute 0`, so every `Sequential` step after it starts one
     * span later — but a label already recorded holds a raw instant, and an instant does not
     * move on its own. Leaving it behind silently desynchronises the label from the
     * composition it names: a `RelativeToLabel` step lands exactly `spanOf(prepended)` early,
     * with nothing to report it. `_previousStartMs` shifts for the same reason, so a `join`
     * after a `prepend` still measures the builder's cursor against the right instant.
     */
    prepend(step: ITweenStepSpec): ITweenBuilder;
    insert(atMs: number, step: ITweenStepSpec): ITweenBuilder;
    appendInterval(durationMs: number): ITweenBuilder;
    appendCallback(run: TTweenCallback): ITweenBuilder;
    /**
     * A zero-length cue at the cursor.
     *
     * Deliberately NOT flagged `NotIdempotent` and deliberately not `LocalOnly`, which is the
     * whole difference from `appendCallback`: a cue is an announcement, so it is safe to
     * traverse in any direction and on any pass, it round-trips, and the decision about which
     * passes matter belongs to the subscriber (see `ETweenCuePhaseFlags`). Marking it
     * irreversible here would silently delete it from every scrub and every catch-up, which
     * is exactly the traversal a late joiner needs it on.
     */
    appendCue(name: string): ITweenBuilder;
    label(name: string): ITweenBuilder;
    /**
     * `durationMs` is cached ONLY when it is knowable: a step carrying `RandomizeDuration`
     * makes the authored length a lie, and the compiled timeline is authoritative anyway, so
     * the field stays 0 (= derive it) rather than overriding the rolled geometry.
     */
    build(): ITweenSequenceSpec;
    /** Every verb writes the position rather than remembering it, so the built spec and an
     *  authored one are the same shape. */
    private _place;
}
