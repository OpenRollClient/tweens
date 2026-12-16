/**
 * `TweenPlayback` — the state machine, and the only thing in the engine that holds history.
 *
 * PLAY IS IMPLEMENTED AS SEEK. `advance(delta)` decomposes the move into within-pass
 * segments and hands each to the same `_traverse` that `seek` uses; the only difference is
 * the traversal phase. There is exactly one traversal routine, so "seeking to t yields
 * what playing to t yielded" is structural rather than something a test has to defend.
 *
 * RE-ENTRANCY. `OrcEvent.emit` is synchronous over a Set, so a subscriber calling `kill()`
 * or `seek()` mid-emit could corrupt a tick. The answer is the shape of `_traverse`: build
 * the complete, ordered emission list FIRST, then drain it, aborting the moment `Killed`
 * appears. Public entry points refuse to re-enter while a drain is running, so a
 * subscriber that calls `advance()` is ignored rather than interleaved.
 *
 * THE ENGINE HOLDS ZERO TIMERS. No `after`, no `every`, no platform callback — the host
 * advances `orc.time` and then ticks the service, and each playback consumes
 * `orc.time.delta(itsDomain)`. There is nothing to leak and nothing to order.
 */
import { admit, suppressEdge } from './edges.js';
import { occurrenceStart, orientProgress, planTraversal } from './evaluate.js';
import { decomposeTotal, hasNextPass, nextPassDirection, nextSegment, passEntryCursor, segmentCost, TWEEN_MAX_PASSES_PER_ADVANCE } from './passes.js';
import { TweenTrace } from './trace.js';
import { ETweenTraversal } from './types.js';
import { compilePass } from '../compile/index.js';
import { driveStream, occurrenceRolls, passStream, playStream } from '../compile/rolls.js';
import { TWEEN_NONE, TWEEN_ROLLS_ZERO } from '../compile/types.js';
import { valueAdd, valueChannels, valueClone, valueMerge, valueQuantize, valueSubtract } from '../math/value.js';
import { ETweenContextFlags, ETweenCuePhase, ETweenLoopMode, ETweenPlaybackFlags, ETweenSequenceFlags, ETweenServiceFlags, ETweenStepFlags, ETweenValueChannelFlags, TWEEN_DRIVE_STATE_ZERO, TWEEN_POSITION_SEQUENTIAL, TWEEN_STEP_KIND_CUE, TWEEN_VALUE_ZERO, } from '../types/index.js';
import { ETweenTraceKind } from '../types/trace.js';
/** The write target's identity — one traversal-overlay slot per (scope, selector, property).
 *  Unit-separated so `('a', 'bc')` and `('ab', 'c')` cannot collide. */
function bindingKey(binding) {
    return `${binding.scopeId}\u001f${binding.selector}\u001f${binding.property}`;
}
export class TweenPlayback {
    handle;
    specId;
    onStart;
    onStep;
    onLoop;
    onComplete;
    onKill;
    onValue;
    _ports;
    _spec;
    _context;
    _playStream;
    _runtime = new Map();
    _trace;
    _timeline;
    _flags = ETweenPlaybackFlags.None;
    _cursorMs = 0;
    /** Exclusive lower bound of the next traversal. Seeded one ms outside the pass on entry,
     *  which is what lets an instant at exactly 0 (or exactly `durationMs`) fire once. */
    _edgeFromMs = -1;
    _direction = 1;
    _passIndex = 0;
    /** Total ms of completed passes — the clock cooldown is measured against. */
    _passBaseMs = 0;
    /** Ms since this play began. The trace clock; never `orc.time.now()`. */
    _playAtMs = 0;
    _draining = 0;
    constructor(ports, handle, spec, context) {
        this._ports = ports;
        this.onStart = ports.event();
        this.onStep = ports.event();
        this.onLoop = ports.event();
        this.onComplete = ports.event();
        this.onKill = ports.event();
        this.onValue = ports.event();
        this.handle = handle;
        this.specId = spec.id;
        this._spec = spec;
        this._context = context;
        this._playStream = playStream(ports.root(), spec, context);
        this._timeline = this._compile(0);
        this._trace = new TweenTrace(spec.id, handle, this._playStream.snapshot().s0);
    }
    // Read-only surface
    get flags() {
        return this._flags;
    }
    get elapsedMs() {
        return this._cursorMs;
    }
    get durationMs() {
        return this._timeline.durationMs;
    }
    get loop() {
        return this._passIndex;
    }
    /** The clock domain this play consumes delta from. Not on `ITweenPlayback`; the service
     *  needs it to pick the right `orc.time.delta` per playback. */
    get domain() {
        return this._context.domain;
    }
    /** The recorded value trace. Empty unless the service carried `Tracing` at play time. */
    trace() {
        return this._trace.snapshot();
    }
    /** The compiled geometry of the current pass — what `timeline.test.ts` asserts. */
    timeline() {
        return this._timeline;
    }
    // Transport
    play() {
        if (this._draining === 1)
            return;
        // KILLED IS TERMINAL. Kill is the end of the object: the service reaps the handle, so
        // a resurrected playback would never be ticked or reaped again — yet clearing the
        // flags here did exactly that, re-arming the runtime and emitting a fresh Start on a
        // corpse. `restart()` routes through here, so it is a no-op on a killed playback too.
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        this._resetToStart();
        // OR, never assign: `_resetToStart` has already put `Reversing` on when the direction
        // survived an `AutoFlipDirection` completion, and an assignment here would drop it —
        // leaving a playback that runs backward while reporting that it does not.
        this._flags |= ETweenPlaybackFlags.Playing;
        this._mark(ETweenTraceKind.Start, '', ETweenCuePhase.LiveForward, '');
        this.onStart.emit(this._event());
        // `startAtMs` is TOTAL: a late joiner three passes into a loop must land on the pass
        // whose rolls the original player got, not on pass 0 at the same offset.
        if (this._context.startAtMs > 0)
            this._catchUp(this._context.startAtMs);
    }
    pause() {
        if (this._draining === 1)
            return;
        if ((this._flags & ETweenPlaybackFlags.Playing) === 0)
            return;
        this._flags |= ETweenPlaybackFlags.Paused;
        this._mark(ETweenTraceKind.Pause, '', ETweenCuePhase.LiveForward, '');
    }
    resume() {
        if (this._draining === 1)
            return;
        // KILLED IS TERMINAL for the whole transport surface, not just `play()`: a paused
        // playback that was killed keeps `Paused` forever — clearing it here mutated a corpse
        // and wrote a Resume trace mark after the Kill mark, an artifact no replay can honour.
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        if ((this._flags & ETweenPlaybackFlags.Paused) === 0)
            return;
        this._flags &= ~ETweenPlaybackFlags.Paused;
        this._mark(ETweenTraceKind.Resume, '', ETweenCuePhase.LiveForward, '');
    }
    /** A sign on the cursor, never a second timeline. The current instant is excluded so a
     *  step sitting exactly under the cursor does not fire twice on the turn. */
    reverse() {
        if (this._draining === 1)
            return;
        // Same terminality rule as `resume()`: flipping a corpse's direction raised `Reversing`
        // on flags every holder can still read, after `onKill` had already reported the end.
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        this._direction = -this._direction;
        if (this._direction < 0)
            this._flags |= ETweenPlaybackFlags.Reversing;
        else
            this._flags &= ~ETweenPlaybackFlags.Reversing;
        this._edgeFromMs = this._cursorMs;
    }
    /** PASS-LOCAL and clamped. Seeking an infinite loop must not replay a thousand passes. */
    seek(ms) {
        if (this._draining === 1)
            return;
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        const target = Math.min(Math.max(0, ms), this._timeline.durationMs);
        this._flags |= ETweenPlaybackFlags.Scrubbing;
        this._mark(ETweenTraceKind.Seek, '', ETweenCuePhase.Scrubbing, '');
        this._traverse(target, target >= this._cursorMs ? 1 : -1, ETweenTraversal.Scrubbing);
        this._flags &= ~ETweenPlaybackFlags.Scrubbing;
    }
    restart() {
        if (this._draining === 1)
            return;
        this.play();
    }
    /** Final values applied, side effects suppressed — a scrub to the end, then complete. */
    skipToEnd() {
        if (this._draining === 1)
            return;
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        this._flags |= ETweenPlaybackFlags.Scrubbing;
        this._traverse(this._timeline.durationMs, 1, ETweenTraversal.Scrubbing);
        this._flags &= ~ETweenPlaybackFlags.Scrubbing;
        this._complete();
    }
    kill() {
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        this._flags |= ETweenPlaybackFlags.Killed;
        this._flags &= ~ETweenPlaybackFlags.Playing;
        if ((this._spec.flags & ETweenSequenceFlags.RestoreOnKill) !== 0)
            this._restore(ETweenStepFlags.SurvivesKill);
        this._ports.realizer().end(this.handle);
        this._mark(ETweenTraceKind.Kill, '', ETweenCuePhase.LiveForward, '');
        this.onKill.emit(this._event());
    }
    /**
     * One frame. Called by the service after `orc.time.advance`, never by a timer.
     *
     * Not on `ITweenPlayback` — the contract's per-frame surface is `ITweenEngine.tick()`
     * (ruling #1), which fans out here with each play's own domain delta. A caller holding
     * a playback scrubs it; only the host loop moves time.
     */
    advance(deltaMs) {
        if (this._draining === 1)
            return;
        if (!(deltaMs > 0))
            return;
        if ((this._flags & ETweenPlaybackFlags.Playing) === 0)
            return;
        if ((this._flags & (ETweenPlaybackFlags.Paused | ETweenPlaybackFlags.Killed | ETweenPlaybackFlags.Completed)) !== 0)
            return;
        this._playAtMs += deltaMs;
        let remaining = deltaMs;
        for (let guard = 0; guard < TWEEN_MAX_PASSES_PER_ADVANCE && remaining > 0; guard += 1) {
            const segment = nextSegment(this._cursorMs, remaining, this._direction, this._timeline.durationMs);
            const traversal = this._direction >= 0 ? ETweenTraversal.LiveForward : ETweenTraversal.Reversing;
            this._traverse(segment.toMs, segment.direction, traversal);
            if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
                return;
            remaining -= segmentCost(segment);
            if (segment.boundary === 0)
                return;
            if (this._advancePass() === 0)
                return;
            // A zero-length pass consumes nothing; the guard above is what bounds the spin.
            if (!(this._timeline.durationMs > 0))
                return;
        }
    }
    // Pass management
    _compile(passIndex) {
        return compilePass({ spec: this._spec, context: this._context, passIndex, stream: this._playStream });
    }
    /** `_direction` deliberately SURVIVES: `AutoFlipDirection` flips it on completion, and
     *  resetting it here would make the flag do nothing at all. */
    _resetToStart() {
        this._runtime.clear();
        this._passIndex = 0;
        this._passBaseMs = 0;
        this._playAtMs = 0;
        this._flags = this._direction < 0 ? ETweenPlaybackFlags.Reversing : ETweenPlaybackFlags.None;
        this._trace.clear();
        this._timeline = this._compile(0);
        this._enterPass(0);
    }
    /** Seed the cursor and the traversal's lower bound for a new pass. A ping-pong turn
     *  keeps the boundary instant with the pass that just ended, so it fires exactly once. */
    _enterPass(pingPong) {
        this._cursorMs = passEntryCursor(this._timeline.durationMs, this._direction);
        if (pingPong === 1)
            this._edgeFromMs = this._cursorMs;
        else
            this._edgeFromMs = this._direction >= 0 ? this._cursorMs - 1 : this._cursorMs + 1;
        // `Continue` is the one loop mode whose VALUE base drifts: the cursor restarts (a
        // continuing cursor would desync from its own pass geometry) but a `Relative` or
        // `ToDestination` step re-reads its base each pass, so three passes of "+1" land at
        // 3 rather than at 1. Re-arming `captured` IS that re-read; `origin` keeps the
        // play-start anchor restore needs.
        const rebase = this._spec.loopMode === ETweenLoopMode.Continue ? 1 : 0;
        for (const runtime of this._runtime.values()) {
            runtime.admissions.clear();
            runtime.rollOccurrence = TWEEN_NONE;
            runtime.driveOccurrence = TWEEN_NONE;
            if (rebase === 1)
                runtime.captured = 0;
        }
    }
    /** 1 when another pass began, 0 when the sequence completed here. */
    _advancePass() {
        if (hasNextPass(this._spec.loops, this._passIndex) === 0) {
            this._complete();
            return 0;
        }
        const finished = this._timeline.durationMs;
        this._passIndex += 1;
        this._passBaseMs += finished;
        this._mark(ETweenTraceKind.Loop, '', ETweenCuePhase.LiveForward, '');
        this.onLoop.emit(this._event());
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return 0;
        const turned = nextPassDirection(this._spec.loopMode, this._direction);
        const pingPong = turned !== this._direction ? 1 : 0;
        this._direction = turned;
        if (this._direction < 0)
            this._flags |= ETweenPlaybackFlags.Reversing;
        else
            this._flags &= ~ETweenPlaybackFlags.Reversing;
        // The fast path: when no roll can change the geometry, one layout serves every pass
        // and only the pass stream differs — so the rolls still vary and the O(steps) work does
        // not repeat. A pathological authored preset can still churn; see the plan's risks.
        this._timeline = this._timeline.deterministic === 1 ? { ...this._timeline, passIndex: this._passIndex, stream: passStream(this._playStream, this._passIndex) } : this._compile(this._passIndex);
        this._enterPass(pingPong);
        return 1;
    }
    _complete() {
        if ((this._flags & ETweenPlaybackFlags.Completed) !== 0)
            return;
        this._flags |= ETweenPlaybackFlags.Completed;
        this._flags &= ~ETweenPlaybackFlags.Playing;
        if ((this._context.flags & ETweenContextFlags.RestoreOnEnd) !== 0)
            this._restore(ETweenStepFlags.None);
        else
            this._restore(ETweenStepFlags.RestoreOnEnd);
        this._ports.realizer().end(this.handle);
        this._mark(ETweenTraceKind.Complete, '', ETweenCuePhase.LiveForward, '');
        this.onComplete.emit(this._event());
        // Flip for the NEXT play, so a re-triggered sequence runs back the way it came.
        if ((this._spec.flags & ETweenSequenceFlags.AutoFlipDirection) !== 0)
            this._direction = -this._direction;
    }
    /**
     * A late joiner's catch-up.
     *
     * Decomposed into a pass index plus a local offset so the joiner reproduces THAT pass's
     * rolls; the passes before it are skipped rather than replayed, which is the only
     * tractable answer for a sequence looping forever.
     */
    _catchUp(totalMs) {
        const position = decomposeTotal(totalMs, this._timeline.durationMs, this._spec.loops);
        if (position.passIndex > 0) {
            this._passIndex = position.passIndex;
            this._passBaseMs = position.passIndex * this._timeline.durationMs;
            this._timeline = this._compile(position.passIndex);
            // An odd ping-pong pass runs the OTHER way, and the joiner must join it running
            // that way. Landing forward at `localMs` put a late joiner at the mirror image of
            // every live peer — and then walking away from them at double speed.
            if (this._spec.loopMode === ETweenLoopMode.PingPong && position.passIndex % 2 === 1) {
                this._direction = -this._direction;
                if (this._direction < 0)
                    this._flags |= ETweenPlaybackFlags.Reversing;
                else
                    this._flags &= ~ETweenPlaybackFlags.Reversing;
            }
            this._enterPass(0);
        }
        // `localMs` is a WALL offset into the pass; a pass running backward covers it from
        // the far end down, so the cursor it lands on is the mirror.
        const backward = this._direction < 0;
        const target = backward ? this._timeline.durationMs - position.localMs : position.localMs;
        this._traverse(target, backward ? -1 : 1, ETweenTraversal.CatchUp);
        if (position.overrun === 1)
            this._complete();
    }
    // The one traversal routine
    _traverse(toMs, direction, traversal) {
        if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
            return;
        const plan = planTraversal(this._timeline, this._edgeFromMs, toMs, direction);
        const phase = this._phaseOf(traversal);
        const liveForward = traversal === ETweenTraversal.LiveForward ? 1 : 0;
        // Admissions FIRST, in trigger order, so a value and its edge can never disagree about
        // whether the occurrence played, and so the count consumed matches playing through.
        this._resolveAdmissions(plan, direction);
        const emissions = this._buildEmissions(plan, direction);
        const edges = this._buildEdges(plan, phase, liveForward);
        this._cursorMs = toMs;
        this._edgeFromMs = toMs;
        this._draining = 1;
        for (const emission of emissions) {
            if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
                break;
            this._applyValue(emission, phase);
        }
        for (const edge of edges) {
            if ((this._flags & ETweenPlaybackFlags.Killed) !== 0)
                break;
            this._fireEdge(edge);
        }
        this._draining = 0;
    }
    _phaseOf(traversal) {
        switch (traversal) {
            case ETweenTraversal.Scrubbing:
                return ETweenCuePhase.Scrubbing;
            case ETweenTraversal.CatchUp:
                return ETweenCuePhase.CatchUp;
            case ETweenTraversal.Reversing:
                return ETweenCuePhase.Reversing;
            case ETweenTraversal.LiveForward:
            default:
                return ETweenCuePhase.LiveForward;
        }
    }
    _resolveAdmissions(plan, direction) {
        const refs = new Map();
        const collect = (list) => {
            for (const ref of list) {
                const step = this._stepAt(ref.compiledIndex);
                if (!step)
                    continue;
                refs.set(`${ref.compiledIndex}:${ref.occurrence}`, { compiledIndex: ref.compiledIndex, occurrence: ref.occurrence, atMs: occurrenceStart(step, ref.occurrence) });
            }
        };
        collect(plan.triggers);
        collect(plan.terminals);
        collect(plan.actives);
        // Ordered by the occurrence's own trigger instant, never by discovery order: playing
        // through and seeking through must consume admissions in the same sequence.
        const ordered = [...refs.values()].sort((a, b) => (a.atMs !== b.atMs ? a.atMs - b.atMs : a.compiledIndex - b.compiledIndex));
        if (direction < 0)
            ordered.reverse();
        for (const ref of ordered) {
            const step = this._stepAt(ref.compiledIndex);
            if (!step)
                continue;
            const runtime = this._runtimeFor(step);
            admit({
                step,
                runtime,
                rolls: this._rollsFor(step, ref.occurrence),
                occurrence: ref.occurrence,
                totalMs: this._passBaseMs + ref.atMs,
                intensity: this._timeline.intensity,
            });
        }
    }
    _buildEmissions(plan, direction) {
        const out = [];
        // What this traversal has already decided each binding holds, keyed by write target,
        // in build order — which is exactly apply order. `initial` capture reads through it,
        // so a step first evaluated mid-seek sees the value an earlier step will have landed
        // by then, exactly as it would have live. Without it, one seek across two chained
        // steps on one binding captured the PRE-traversal value where playing through
        // captured the first step's landing — and `Relative` chains diverged between the two
        // paths, and between frame grids.
        const overlay = new Map();
        for (const ref of plan.terminals)
            this._pushEmission(out, overlay, ref, direction);
        for (const ref of plan.actives)
            this._pushEmission(out, overlay, ref, direction);
        return out;
    }
    _pushEmission(out, overlay, ref, direction) {
        const step = this._stepAt(ref.compiledIndex);
        if (!step)
            return;
        // A step with a registered kind is the kind's business; it occupies duration and fires
        // an edge, and does not write a value. A value tween has kindId ''.
        if (step.kindId !== '')
            return;
        const runtime = this._runtimeFor(step);
        if ((runtime.admissions.get(ref.occurrence) ?? 0) === 0)
            return;
        this._captureInitial(step, runtime, overlay);
        const produced = this._evaluate(step, runtime, ref.occurrence, ref.progress, direction);
        runtime.wroteChannels |= produced.channels;
        // MERGE BEFORE APPLY. The resolver receives the whole struct, so the channels this
        // step does NOT claim must carry what the binding already holds — from this
        // traversal's overlay when an earlier emission set them, from the live binding
        // otherwise. Without the merge, a scalar step wrote zeros over the vector a
        // neighbouring step owned; `valueMerge` existed for exactly this and nothing called
        // it.
        //
        // CORE MERGES; THE RESOLVER DOES NOT HAVE TO. The fat value struct is forced by
        // no-optional-fields, so making it safe is core's job — requiring every front-written
        // resolver to check `channels` itself is exactly the fragility "core resolves, front
        // applies" exists to prevent. The overlay miss therefore costs ONE resolver read per
        // emission, and that cost is DELIBERATE: do not "optimise" the read away by trusting
        // the resolver to mask, and do not skip it for a step that looks like it owns its
        // binding outright — a second step can join that binding at any time.
        const base = overlay.get(bindingKey(step.binding)) ?? this._ports.scope(step.binding.scopeId).read(step.binding);
        const value = valueMerge(base, produced);
        overlay.set(bindingKey(step.binding), value);
        out.push({
            stepId: step.stepId,
            compiledIndex: step.compiledIndex,
            occurrence: ref.occurrence,
            binding: step.binding,
            value,
            atMs: ref.atMs,
        });
    }
    /**
     * Capture the step's base value LAZILY, at its first evaluation, reading through the
     * traversal overlay.
     *
     * Capturing at admission time read the binding BEFORE this traversal's earlier values
     * were applied — the build-then-drain shape defers every write — so one seek across two
     * chained steps on one binding handed the second step a stale base, while playing
     * through handed it the first step's landing. First-evaluate capture through the overlay
     * makes both paths, on every frame grid, read the same base: whatever the previous
     * writer of this binding has LANDED by this step's first sample. (Two steps OVERLAPPING
     * on one binding remain author error: mid-flight, "the base" is wherever the other
     * step's most recent frame happened to sample, which no grid can pin.)
     *
     * READING THE BINDING MUST NOT WIDEN THE STEP'S CLAIM, which is why the mask is
     * narrowed here and the numbers are not. A read answers the WHOLE struct, including the
     * channels a NEIGHBOURING step on this binding owns, and every operation in
     * `math/value.ts` unions its operands' masks. So an unmasked `initial` made a scalar
     * step's output claim `Vector`, and the merge then faithfully wrote that claim: a
     * `Relative` step froze the neighbour's vector at the instant this step began, and a
     * `ToDestination` step actively dragged it toward its own inert destination. The claim a
     * step is entitled to is the one its OWN drive spec declares — the same reading
     * `drives/shake.ts` (`declared`) and `drives/spring.ts` (`live`) already take, applied
     * once here so every drive inherits it instead of each re-deriving it.
     *
     * ONLY THE MASK IS NARROWED. Every component still reads true, because a drive may
     * legitimately want a channel it does not write — the spring reads `initial` per axis to
     * place its clamp bounds. A drive that produces a channel its spec did not declare
     * (a shake defaulting to positional) still says so in its own output, which is wider
     * than this mask and survives the union unharmed.
     */
    _captureInitial(step, runtime, overlay) {
        if (runtime.captured === 1)
            return;
        const pending = overlay.get(bindingKey(step.binding));
        const base = valueClone(pending ?? this._ports.scope(step.binding.scopeId).read(step.binding));
        base.channels = valueChannels(step.drive.from, step.drive.to);
        runtime.initial = base;
        runtime.captured = 1;
        if (runtime.originCaptured === 0) {
            // The PLAY-origin — what restore puts back. `initial` itself re-arms per pass under
            // `ETweenLoopMode.Continue`, so the two are separate anchors.
            runtime.origin = valueClone(runtime.initial);
            runtime.originCaptured = 1;
        }
    }
    _buildEdges(plan, phase, liveForward) {
        const out = [];
        for (const ref of plan.triggers) {
            const step = this._stepAt(ref.compiledIndex);
            if (!step)
                continue;
            const runtime = this._runtimeFor(step);
            if ((runtime.admissions.get(ref.occurrence) ?? 0) === 0)
                continue;
            const kind = this._ports.stepKind(step.kindId);
            if (suppressEdge(step, kind.flags, liveForward) === 1)
                continue;
            out.push({ stepId: step.stepId, compiledIndex: step.compiledIndex, occurrence: ref.occurrence, atMs: ref.atMs, kindId: step.kindId, cueName: step.payload.ref, phase });
        }
        return out;
    }
    // Value production
    _evaluate(step, runtime, occurrence, rawProgress, direction) {
        const progress = orientProgress(step, rawProgress, direction);
        const rolls = this._rollsFor(step, occurrence);
        const constant = (step.flags & ETweenStepFlags.ConstantIntensity) !== 0;
        const jitter = (step.flags & ETweenStepFlags.RandomizeOutput) !== 0 ? rolls.amplitude : 1;
        const amplitude = constant ? 1 : this._timeline.intensity * jitter;
        const resolver = this._ports.scope(step.binding.scopeId);
        this._prepareDriveStream(step, runtime, occurrence);
        // `driveId` dispatches to a registered custom drive; '' falls back to the kind table.
        const drive = step.drive.driveId !== '' ? this._ports.driveById(step.drive.driveId) : this._ports.drive(step.drive.kind);
        // THE SAMPLE CARRIES NO FRAME HISTORY. `elapsedMs` is where the occurrence IS, and a
        // drive that integrates replays from the occurrence start and counts its own substeps
        // off it — which is exactly why a spring is seekable. The player therefore accumulates
        // nothing per frame; the only per-sample bookkeeping left is the SCRATCH, zeroed on a
        // fresh occurrence and on any backward move, which is the signal a stateful drive
        // re-integrates on. `sampleAnchorMs` exists only to detect that backward move.
        const elapsedMs = progress * step.resolvedDurationMs;
        if (runtime.sampleAnchorMs === TWEEN_NONE || elapsedMs < runtime.sampleAnchorMs) {
            runtime.driveState = { ...TWEEN_DRIVE_STATE_ZERO };
        }
        runtime.sampleAnchorMs = elapsedMs;
        const produced = drive.evaluate(step.drive, {
            elapsedMs,
            progress,
            initial: runtime.initial,
            current: resolver.read(step.binding),
            amplitude,
            stream: runtime.driveStream,
            noise: this._ports.noise(),
            state: runtime.driveState,
        });
        // `Relative` is folded here rather than inside the drive: `ITweenDriveSample` carries
        // no step flags, deliberately, so the player rebases the drive's output.
        const relative = (step.flags & ETweenStepFlags.Relative) !== 0;
        const value = relative ? valueAdd(runtime.initial, valueSubtract(produced, step.drive.from)) : produced;
        return valueQuantize(value);
    }
    _applyValue(emission, phase) {
        const resolver = this._ports.scope(emission.binding.scopeId);
        resolver.write(emission.binding, emission.value);
        this._ports.realizer().apply(this.handle, emission.binding, emission.value);
        if ((this._ports.serviceFlags() & ETweenServiceFlags.Tracing) !== 0) {
            this._trace.value({ kind: ETweenTraceKind.Value, atMs: this._playAtMs, cursorMs: this._cursorMs, loop: this._passIndex, stepId: emission.stepId, phase, flags: this._flags, name: '' }, emission.binding, emission.value);
        }
        this.onValue.emit({ handle: this.handle, stepId: emission.stepId, binding: emission.binding, value: emission.value, atMs: this._ports.now() });
    }
    _fireEdge(edge) {
        this._mark(ETweenTraceKind.StepFire, edge.stepId, edge.phase, edge.cueName);
        // A cue gets its own row. `onCue` is a service-level event, so without this the trace
        // would show a step firing and nothing about which moment it named.
        if (edge.kindId === TWEEN_STEP_KIND_CUE)
            this._mark(ETweenTraceKind.Cue, edge.stepId, edge.phase, edge.cueName);
        this.onStep.emit({ handle: this.handle, specId: this.specId, stepId: edge.stepId, atMs: this._ports.now(), phase: edge.phase });
        if (edge.kindId === '')
            return;
        const step = this._stepAt(edge.compiledIndex);
        if (!step)
            return;
        const runtime = this._runtimeFor(step);
        // THE KIND'S STREAM IS THE (PASS, STEP, OCCURRENCE) DRIVE STREAM, RESTORED BEFORE
        // EVERY FIRE — the same seeded-constant-source contract `_evaluate` holds (ruling #4).
        // Without this a kind read the occurrence-0 stream minted at first touch: never
        // re-derived for later occurrences or passes and never restored, so a kind that drew
        // saw different numbers when a scrub re-crossed the same edge. A kind step never
        // evaluates values (`_pushEmission` returns before the drive path), so preparing the
        // shared cache here cannot disturb a value step's restore discipline.
        this._prepareDriveStream(step, runtime, edge.occurrence);
        const context = {
            handle: this.handle,
            subject: this._context.subject,
            phase: edge.phase,
            atMs: this._ports.now(),
            intensity: this._timeline.intensity,
            stream: runtime.driveStream,
        };
        this._ports.stepKind(edge.kindId).run(this._specFor(step), context);
    }
    // Per-step state
    _stepAt(compiledIndex) {
        return this._timeline.steps[compiledIndex];
    }
    /**
     * The spec-shaped view of a compiled step — what a registered kind's `run` receives.
     *
     * SYNTHESISED from the timeline step rather than looked up in `spec.steps`, because a
     * FLATTENED child's step (T3) does not exist in the played spec at all: its `specIndex`
     * is frame-local to the child spec that declared it. The timeline step carries every
     * field a kind may read — the position is the one lost coordinate, and it is spent by
     * definition once the step is compiled, so the sequential default stands in.
     */
    _specFor(step) {
        return {
            id: step.stepId,
            kindId: step.kindId,
            binding: step.binding,
            drive: step.drive,
            timing: step.timing,
            at: TWEEN_POSITION_SEQUENTIAL,
            payload: step.payload,
            flags: step.flags,
        };
    }
    /** Per-step state, created on first touch. `initial` — the base for `Relative` and the
     *  value `RestoreOnEnd` / `RestoreOnKill` put back — is NOT read here: it is captured
     *  lazily by `_captureInitial`, at the step's first evaluation, through the traversal
     *  overlay. Reading it at creation (admission) time is the seek/play split that capture
     *  routine exists to close. */
    _runtimeFor(step) {
        const existing = this._runtime.get(step.stepId);
        if (existing)
            return existing;
        const stream = driveStream(this._timeline.stream, step.stepId, 0);
        const created = {
            stepId: step.stepId,
            playCount: 0,
            lastAdmittedAtMs: TWEEN_NONE,
            admissions: new Map(),
            initial: valueClone(TWEEN_VALUE_ZERO),
            captured: 0,
            origin: valueClone(TWEEN_VALUE_ZERO),
            originCaptured: 0,
            wroteChannels: ETweenValueChannelFlags.None,
            rollOccurrence: TWEEN_NONE,
            rolls: TWEEN_ROLLS_ZERO,
            driveOccurrence: 0,
            driveStream: stream,
            driveSnapshot: stream.snapshot(),
            driveState: { ...TWEEN_DRIVE_STATE_ZERO },
            sampleAnchorMs: TWEEN_NONE,
        };
        this._runtime.set(step.stepId, created);
        return created;
    }
    _rollsFor(step, occurrence) {
        const runtime = this._runtimeFor(step);
        if (runtime.rollOccurrence !== occurrence) {
            runtime.rolls = occurrenceRolls(this._timeline.stream, step.stepId, occurrence, step.timing, step.drive.randomAmplitude);
            runtime.rollOccurrence = occurrence;
        }
        return runtime.rolls;
    }
    /** The drive's stream is a SEEDED CONSTANT SOURCE: restored to its freshly-derived
     *  position before every evaluate, so a drive that draws gets the same numbers on frame
     *  1 and frame 400 of the same occurrence. Without this, seek stops matching play. */
    _prepareDriveStream(step, runtime, occurrence) {
        if (runtime.driveOccurrence !== occurrence) {
            const stream = driveStream(this._timeline.stream, step.stepId, occurrence);
            runtime.driveStream = stream;
            runtime.driveSnapshot = stream.snapshot();
            runtime.driveOccurrence = occurrence;
            // A fresh occurrence starts from zero scratch and a fresh sample anchor — state is
            // keyed by (play, step, occurrence), never carried over.
            runtime.driveState = { ...TWEEN_DRIVE_STATE_ZERO };
            runtime.sampleAnchorMs = TWEEN_NONE;
            return;
        }
        runtime.driveStream.restore(runtime.driveSnapshot);
    }
    /**
     * Put every touched binding back. Iterates the ORDERED timeline, never the runtime Map,
     * so restore order cannot depend on which step happened to be entered first.
     *
     * A ROLLBACK IS A WRITE LIKE ANY OTHER, so it goes through `_applyValue`: it reaches
     * `onValue` and the trace, not just the resolver and the realizer. Writing the resolver
     * directly left a headless consumer — the one with no realizer, which is the whole T1
     * posture — believing the binding still held the tween's last value, and left the trace
     * describing a final state the engine had already undone. A trace that cannot replay the
     * end of a `RestoreOnEnd` play is not an artifact of what happened.
     */
    _restore(requiredFlag) {
        for (const step of this._timeline.steps) {
            const runtime = this._runtime.get(step.stepId);
            if (!runtime || runtime.originCaptured === 0)
                continue;
            if (runtime.wroteChannels === ETweenValueChannelFlags.None)
                continue;
            if (requiredFlag === ETweenStepFlags.SurvivesKill && (step.flags & ETweenStepFlags.SurvivesKill) !== 0)
                continue;
            if (requiredFlag === ETweenStepFlags.RestoreOnEnd && (step.flags & ETweenStepFlags.RestoreOnEnd) === 0)
                continue;
            // Restore from the PLAY-ORIGIN (`initial` re-arms per pass under `Continue`), and
            // only the channels this step actually WROTE go back — restoring the whole struct
            // would blank a neighbour's channels the same way the unmerged write path used to.
            const masked = valueClone(runtime.origin);
            masked.channels = runtime.wroteChannels;
            const merged = valueMerge(this._ports.scope(step.binding.scopeId).read(step.binding), masked);
            this._applyValue({ stepId: step.stepId, compiledIndex: step.compiledIndex, occurrence: 0, binding: step.binding, value: merged, atMs: this._cursorMs }, ETweenCuePhase.LiveForward);
        }
    }
    // Events and trace
    _event() {
        return { handle: this.handle, specId: this.specId, loop: this._passIndex, atMs: this._ports.now(), flags: this._flags };
    }
    _mark(kind, stepId, phase, name) {
        if ((this._ports.serviceFlags() & ETweenServiceFlags.Tracing) === 0)
            return;
        this._trace.mark({ kind, atMs: this._playAtMs, cursorMs: this._cursorMs, loop: this._passIndex, stepId, phase, flags: this._flags, name });
    }
}
