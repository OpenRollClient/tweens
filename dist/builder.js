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
import { ETweenPositionMode, ETweenSequenceFlags, ETweenStepFlags, TWEEN_DRIVE_INSTANT, TWEEN_SEQUENCE_DEFAULTS, TWEEN_STEP_DEFAULTS, TWEEN_STEP_KIND_CALLBACK, TWEEN_STEP_KIND_CUE, TWEEN_STEP_KIND_INTERVAL, } from './types/index.js';
/** Authored span of a step, in unscaled ms — the builder's own cursor arithmetic. Kept
 *  identical in shape to `compile/layout.ts` so the two cannot drift apart. */
function spanOf(step) {
    const duration = Math.max(0, step.drive.durationMs);
    const gap = Math.max(0, step.timing.repeatGapMs);
    const occurrences = step.timing.repeats < 0 ? 1 : Math.floor(step.timing.repeats) + 1;
    return Math.max(0, step.timing.delayMs) + occurrences * duration + (occurrences - 1) * gap;
}
export class TweenBuilder {
    _ports;
    _options;
    _steps = [];
    _labels = [];
    _cursorMs = 0;
    _previousStartMs = 0;
    _flags;
    constructor(ports, options) {
        this._ports = ports;
        this._options = options;
        this._flags = options.flags;
    }
    append(step) {
        const placed = this._place(step, ETweenPositionMode.Sequential, 0);
        this._steps.push(placed);
        this._previousStartMs = this._cursorMs;
        this._cursorMs += spanOf(placed);
        return this;
    }
    join(step) {
        const placed = this._place(step, ETweenPositionMode.WithPrevious, 0);
        this._steps.push(placed);
        this._cursorMs = Math.max(this._cursorMs, this._previousStartMs + spanOf(placed));
        return this;
    }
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
    prepend(step) {
        const placed = this._place(step, ETweenPositionMode.Absolute, 0);
        const shift = spanOf(placed);
        this._steps.unshift(placed);
        for (const label of this._labels)
            label.atMs += shift;
        this._previousStartMs += shift;
        this._cursorMs += shift;
        return this;
    }
    insert(atMs, step) {
        const placed = this._place(step, ETweenPositionMode.Absolute, atMs);
        this._steps.push(placed);
        this._cursorMs = Math.max(this._cursorMs, atMs + spanOf(placed));
        return this;
    }
    appendInterval(durationMs) {
        return this.append({
            ...TWEEN_STEP_DEFAULTS,
            id: `interval#${this._steps.length}`,
            kindId: TWEEN_STEP_KIND_INTERVAL,
            drive: { ...TWEEN_DRIVE_INSTANT, durationMs },
        });
    }
    appendCallback(run) {
        const ref = this._ports.registerCallback(run);
        // A function cannot round-trip, so the sequence that holds one is never replicated.
        this._flags |= ETweenSequenceFlags.LocalOnly | ETweenSequenceFlags.HasIrreversibleSteps;
        return this.append({
            ...TWEEN_STEP_DEFAULTS,
            id: `callback#${this._steps.length}`,
            kindId: TWEEN_STEP_KIND_CALLBACK,
            payload: { ...TWEEN_STEP_DEFAULTS.payload, ref },
            flags: TWEEN_STEP_DEFAULTS.flags | ETweenStepFlags.NotIdempotent,
        });
    }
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
    appendCue(name) {
        return this.append({
            ...TWEEN_STEP_DEFAULTS,
            id: `cue#${this._steps.length}`,
            kindId: TWEEN_STEP_KIND_CUE,
            payload: { ...TWEEN_STEP_DEFAULTS.payload, ref: name },
        });
    }
    label(name) {
        this._labels.push({ name, atMs: this._cursorMs });
        return this;
    }
    /**
     * `durationMs` is cached ONLY when it is knowable: a step carrying `RandomizeDuration`
     * makes the authored length a lie, and the compiled timeline is authoritative anyway, so
     * the field stays 0 (= derive it) rather than overriding the rolled geometry.
     */
    build() {
        let irreversible = 0;
        let randomised = 0;
        for (const step of this._steps) {
            if ((step.flags & ETweenStepFlags.NotIdempotent) !== 0)
                irreversible = 1;
            if (step.kindId === TWEEN_STEP_KIND_CALLBACK)
                irreversible = 1;
            if ((step.flags & ETweenStepFlags.RandomizeDuration) !== 0 && step.timing.randomDurationScale.max > 0)
                randomised = 1;
        }
        if (irreversible === 1)
            this._flags |= ETweenSequenceFlags.HasIrreversibleSteps;
        return {
            ...TWEEN_SEQUENCE_DEFAULTS,
            id: this._options.id,
            steps: [...this._steps],
            labels: [...this._labels],
            durationMs: randomised === 1 ? 0 : this._cursorMs,
            durationScale: this._options.durationScale,
            loops: this._options.loops,
            loopMode: this._options.loopMode,
            domain: this._options.domain,
            seedLabel: this._options.seedLabel,
            flags: this._flags,
        };
    }
    /** Every verb writes the position rather than remembering it, so the built spec and an
     *  authored one are the same shape. */
    _place(step, mode, offsetMs) {
        return { ...step, at: { mode, offsetMs, label: '' } };
    }
}
