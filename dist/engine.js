import { TweenBuilder } from './builder.js';
import { playHandle } from './compile/ids.js';
import { TWEEN_MAX_NESTING } from './compile/nesting.js';
import { createTweenEvent } from './event.js';
import { TweenPlayback } from './player/playback.js';
import { ETweenTimeDomain } from './ports.js';
import { TweenRegistries } from './registry/index.js';
import { buildBuiltinStepKinds } from './registry/kinds.js';
import { ETweenContextFlags, ETweenCuePhase, ETweenCuePhaseFlags, ETweenPlaybackFlags, ETweenRealizerFlags, ETweenSequenceFlags, ETweenServiceFlags, TWEEN_CONTEXT_DEFAULTS, TWEEN_SEQUENCE_OPTIONS_DEFAULTS, TWEEN_STEP_DEFAULTS, TWEEN_STEP_KIND_CALLBACK, TWEEN_STEP_KIND_CUE, } from './types/index.js';
import { TWEEN_TRACE_EMPTY } from './types/trace.js';
function noopCallback() { }
/**
 * The reported phase as the mask bit that means it.
 *
 * The two enums are deliberately separate — one says WHICH pass this was, the other says
 * WHICH passes I honour — and this is the only place that has to know they line up. A
 * switch rather than a shift, so adding a fifth pass is a compile error here instead of a
 * silently wrong bit.
 */
function phaseFlagOf(phase) {
    switch (phase) {
        case ETweenCuePhase.LiveForward:
            return ETweenCuePhaseFlags.LiveForward;
        case ETweenCuePhase.Scrubbing:
            return ETweenCuePhaseFlags.Scrubbing;
        case ETweenCuePhase.CatchUp:
            return ETweenCuePhaseFlags.CatchUp;
        case ETweenCuePhase.Reversing:
            return ETweenCuePhaseFlags.Reversing;
    }
}
/**
 * The inert playback `get()` answers for an unknown handle.
 *
 * `ITweenPlayback` is a non-optional return, and `| undefined` on it would fight the house
 * style everywhere it is consumed. A killed null object is consistent with the 23
 * inert-default consts the contracts already ship.
 */
export const TWEEN_PLAYBACK_NULL = {
    handle: '',
    specId: '',
    flags: ETweenPlaybackFlags.Killed,
    elapsedMs: 0,
    durationMs: 0,
    loop: 0,
    play() { },
    pause() { },
    resume() { },
    reverse() { },
    seek(_ms) { },
    restart() { },
    skipToEnd() { },
    kill() { },
    onStart: createTweenEvent(),
    onStep: createTweenEvent(),
    onLoop: createTweenEvent(),
    onComplete: createTweenEvent(),
    onKill: createTweenEvent(),
    onValue: createTweenEvent(),
};
export class TweenEngine {
    host;
    event;
    onCue;
    _registries = new TweenRegistries();
    _playbacks = new Map();
    _contexts = new Map();
    _callbacks = new Map();
    /** Callback refs each live play holds, and how many plays hold each ref — the entry in
     *  `_callbacks` is dropped when the LAST holder dies, so a spec replayed while live
     *  (the non-Reentrant restart) never loses its closures mid-flight. */
    _callbackRefs = new Map();
    _callbackUses = new Map();
    /** Traces of finished plays. Populated only while `Tracing` is on, which is tests. */
    _traces = new Map();
    /** Handles in play order. Iterated instead of the Map, so tick order is explicit. */
    _order = [];
    _flags = ETweenServiceFlags.None;
    _sequence = 0;
    _callbackSequence = 0;
    _root = null;
    constructor(host, event = createTweenEvent) {
        this.host = host;
        this.event = event;
        this.onCue = event();
        for (const kind of buildBuiltinStepKinds(this._kindPorts()))
            this._registries.registerStepKind(kind);
    }
    // State
    get flags() {
        return this._flags;
    }
    /** Record the value trace of every play from now on. Golden tests, never production —
     *  a 30-step sequence at 144 Hz raises thousands of rows a second. */
    setTracing(enabled) {
        if (enabled !== 0)
            this._flags |= ETweenServiceFlags.Tracing;
        else
            this._flags &= ~ETweenServiceFlags.Tracing;
    }
    /** Hold every playback; the clock still advances. */
    setSuspended(enabled) {
        if (enabled !== 0)
            this._flags |= ETweenServiceFlags.Suspended;
        else
            this._flags &= ~ETweenServiceFlags.Suspended;
    }
    // Frame seam
    /** One frame for every live playback. Called after `orc.time.advance`, never by a timer. */
    tick() {
        if ((this._flags & ETweenServiceFlags.Suspended) !== 0)
            return;
        // A snapshot, because a subscriber may start or kill a play mid-drain; a play started
        // during this tick simply begins on the next one.
        const snapshot = this._order.slice();
        for (const handle of snapshot) {
            const playback = this._playbacks.get(handle);
            if (!playback)
                continue;
            playback.advance(this.host.delta(playback.domain));
        }
        this._reap();
    }
    // Composition
    create(options) {
        return new TweenBuilder({ registerCallback: run => this._registerCallback(run) }, options);
    }
    play(spec, context) {
        if ((spec.flags & ETweenSequenceFlags.Enabled) === 0)
            return '';
        const resolved = { ...context };
        // The new play claims its callback refs BEFORE the restart kill below, so the refs'
        // use counts never touch zero across a restart and the closures survive it.
        const refs = this._collectCallbackRefs(spec);
        for (const ref of refs)
            this._callbackUses.set(ref, (this._callbackUses.get(ref) ?? 0) + 1);
        // Without `Reentrant`, a second trigger RESTARTS rather than stacking — two live
        // playbacks writing one binding would make the last writer win by tick order.
        if ((spec.flags & ETweenSequenceFlags.Reentrant) === 0)
            this._killSpec(spec.id);
        this._sequence += 1;
        const handle = playHandle(this._sequence);
        const playback = new TweenPlayback(this._ports(), handle, spec, resolved);
        this._playbacks.set(handle, playback);
        this._contexts.set(handle, resolved);
        if (refs.length > 0)
            this._callbackRefs.set(handle, refs);
        this._order.push(handle);
        // A realizer that runs its own loop may only be handed a `LocalOnly` spec: once an
        // outside library owns timing, the value trace stops matching across peers and nothing
        // detects it. Refused in code, not by convention.
        const realizer = this._registries.realizer;
        const local = (spec.flags & ETweenSequenceFlags.LocalOnly) !== 0 || (resolved.flags & ETweenContextFlags.LocalOnly) !== 0;
        if ((realizer.flags & ETweenRealizerFlags.OwnsInterpolation) !== 0 && local)
            realizer.begin(handle, spec, resolved);
        playback.play();
        return handle;
    }
    playRecipe(recipeId, context) {
        const recipe = this._registries.recipe(recipeId);
        if (recipe.id === '')
            return '';
        return this.play(recipe.build(context), context);
    }
    get(handle) {
        return this._playbacks.get(handle) ?? TWEEN_PLAYBACK_NULL;
    }
    /**
     * The recorded trace of a play. Empty unless `setTracing(1)` was on when it started.
     *
     * A finished play is reaped, so its trace is kept aside first — a golden is asserted
     * AFTER the sequence completed, which is precisely when the playback is gone.
     */
    trace(handle) {
        const live = this._playbacks.get(handle);
        if (live)
            return live.trace();
        return this._traces.get(handle) ?? TWEEN_TRACE_EMPTY;
    }
    kill(handle) {
        const playback = this._playbacks.get(handle);
        if (!playback)
            return;
        playback.kill();
        this._remove(handle);
    }
    /** Board teardown, scene change. A `SurvivesKill` step keeps its value; the playback
     *  itself always ends. */
    killAll() {
        for (const handle of this._order.slice())
            this.kill(handle);
    }
    handles() {
        return [...this._order];
    }
    // Registries
    registerDrive(drive) {
        return this._registries.registerDrive(drive);
    }
    registerScope(resolver) {
        return this._registries.registerScope(resolver);
    }
    registerStepKind(kind) {
        return this._registries.registerStepKind(kind);
    }
    registerRecipe(recipe) {
        return this._registries.registerRecipe(recipe);
    }
    registerRealizer(realizer) {
        const undo = this._registries.registerRealizer(realizer);
        this._flags |= ETweenServiceFlags.RealizerAttached;
        return () => {
            undo();
            if (this._registries.realizerAttached === 0)
                this._flags &= ~ETweenServiceFlags.RealizerAttached;
        };
    }
    registerCueName(registration) {
        return this._registries.registerCueName(registration);
    }
    cueSubscribers(name) {
        return this._registries.cueSubscribers(name);
    }
    /**
     * Register a cue name AND attach a handler that only sees the passes it declared.
     *
     * The two filters are both here because separating them is how the defect happens: a
     * caller registers a mask, subscribes to `onCue`, and the mask silences nothing. One call
     * that does both leaves nothing to forget.
     *
     * The unregister drops the handler first and the registration second, so a teardown
     * cannot leave a name in the registry answering for a subscriber that is gone.
     */
    subscribeCue(registration, handler) {
        const undoName = this._registries.registerCueName(registration);
        const undoHandler = this.onCue.subscribe((event) => {
            if (registration.name !== '' && event.name !== registration.name)
                return;
            if ((registration.phases & phaseFlagOf(event.phase)) === 0)
                return;
            handler(event);
        });
        return () => {
            undoHandler();
            undoName();
        };
    }
    get cuePhasesReaction() {
        return ETweenCuePhaseFlags.LiveForward;
    }
    get cuePhasesDisplay() {
        return ETweenCuePhaseFlags.LiveForward | ETweenCuePhaseFlags.CatchUp | ETweenCuePhaseFlags.Scrubbing;
    }
    /**
     * Play a bare cue track.
     *
     * `Unscaled` is load-bearing, not a default worth inheriting: a track narrates
     * something that is already on screen, and the thing on screen is advancing on
     * `orc.time.now()`. Putting the track on the Scaled clock would make `impact` land
     * before or after the ball did the moment a gameplay timescale moved.
     */
    playCueTrack(track) {
        const builder = this.create({ ...TWEEN_SEQUENCE_OPTIONS_DEFAULTS, id: track.id, domain: ETweenTimeDomain.Unscaled });
        let end = 0;
        for (const [index, mark] of track.marks.entries()) {
            const atMs = Math.max(0, mark.atMs);
            end = Math.max(end, atMs);
            builder.insert(atMs, {
                ...TWEEN_STEP_DEFAULTS,
                id: `cue#${index}`,
                kindId: TWEEN_STEP_KIND_CUE,
                payload: { ...TWEEN_STEP_DEFAULTS.payload, ref: mark.name },
            });
        }
        // An explicit duration is an author override in the compiler, which is exactly what a
        // track's own `durationMs` is: "keep this playback alive past the last marker".
        const spec = { ...builder.build(), durationMs: Math.max(track.durationMs, end) };
        return this.play(spec, {
            ...TWEEN_CONTEXT_DEFAULTS,
            seedLabel: track.id,
            domain: ETweenTimeDomain.Unscaled,
            startAtMs: Math.max(0, track.startAtMs),
            flags: ETweenContextFlags.None,
        });
    }
    // Internals
    _rootStream() {
        if (!this._root)
            this._root = this.host.root();
        return this._root;
    }
    _ports() {
        return {
            event: this.event,
            now: () => this.host.now(),
            delta: domain => this.host.delta(domain),
            root: () => this._rootStream(),
            noise: () => this.host.noise(),
            drive: (kind) => this._registries.drive(kind),
            driveById: (id) => this._registries.driveById(id),
            scope: (scopeId) => this._registries.scope(scopeId),
            stepKind: (kindId) => this._registries.stepKind(kindId),
            realizer: () => this._registries.realizer,
            cue: (event) => {
                this._raiseCue(event);
            },
            serviceFlags: () => this._flags,
        };
    }
    _kindPorts() {
        return {
            cue: (event) => {
                this._raiseCue(event);
            },
            callback: (ref) => this._callbacks.get(ref) ?? noopCallback,
            playNested: (spec, context) => this.play(spec, context),
            playNestedRecipe: (recipeId, context) => this.playRecipe(recipeId, context),
            nestedContext: (handle) => this._nestedContext(handle),
        };
    }
    /** A cue with no subscriber is a no-op — that is the point. `SuppressCues` is checked
     *  against the ORIGINATING play, so one silent play cannot silence another. */
    _raiseCue(event) {
        const context = this._contexts.get(event.handle);
        if (context && (context.flags & ETweenContextFlags.SuppressCues) !== 0)
            return;
        this.onCue.emit(event);
    }
    /** A nested sequence inherits the parent's subject, intensity, domain and policy, and
     *  starts from the top — it is a fresh play, not a continuation. */
    _nestedContext(handle) {
        const parent = this._contexts.get(handle);
        if (!parent)
            return TWEEN_CONTEXT_DEFAULTS;
        return { ...parent, startAtMs: 0, seedLabel: `${parent.seedLabel}:${handle}` };
    }
    _registerCallback(run) {
        this._callbackSequence += 1;
        const ref = `cb:${this._callbackSequence}`;
        this._callbacks.set(ref, run);
        return ref;
    }
    /** Every callback ref a spec carries, nested sequences included — what a play claims
     *  and what its death releases. DEPTH-BOUNDED by the same cap the flatten obeys: a
     *  child past `TWEEN_MAX_NESTING` never runs (the compiler drops it fail-closed), and a
     *  residual independent child claims its own refs when it is spawned — so the bound
     *  loses nothing, and it is what keeps a CYCLIC spec from overflowing the stack right
     *  here, at `play()`, before the compiler's guard is even consulted. */
    _collectCallbackRefs(spec) {
        const refs = [];
        const walk = (steps, depth) => {
            for (const step of steps) {
                if (step.kindId === TWEEN_STEP_KIND_CALLBACK && step.payload.ref !== '')
                    refs.push(step.payload.ref);
                if (depth >= TWEEN_MAX_NESTING)
                    continue;
                for (const nested of step.payload.sequences)
                    walk(nested.steps, depth + 1);
            }
        };
        walk(spec.steps, 0);
        return refs;
    }
    /** Ruling #7's second half: the `_callbacks` entry is dropped when the last play
     *  holding its ref is removed, so a killed one-shot cannot pin a closure forever. */
    _releaseCallbackRefs(handle) {
        const refs = this._callbackRefs.get(handle);
        if (!refs)
            return;
        this._callbackRefs.delete(handle);
        for (const ref of refs) {
            const remaining = (this._callbackUses.get(ref) ?? 1) - 1;
            if (remaining > 0) {
                this._callbackUses.set(ref, remaining);
                continue;
            }
            this._callbackUses.delete(ref);
            this._callbacks.delete(ref);
        }
    }
    _killSpec(specId) {
        if (specId === '')
            return;
        for (const handle of this._order.slice()) {
            const playback = this._playbacks.get(handle);
            if (!playback || playback.specId !== specId)
                continue;
            playback.kill();
            this._remove(handle);
        }
    }
    _remove(handle) {
        const playback = this._playbacks.get(handle);
        if (playback && (this._flags & ETweenServiceFlags.Tracing) !== 0)
            this._traces.set(handle, playback.trace());
        this._playbacks.delete(handle);
        this._contexts.delete(handle);
        this._releaseCallbackRefs(handle);
        const index = this._order.indexOf(handle);
        if (index >= 0)
            this._order.splice(index, 1);
    }
    /** Reap at the END of a tick, so an `onComplete` subscriber can still `get(handle)`. */
    _reap() {
        for (const handle of this._order.slice()) {
            const playback = this._playbacks.get(handle);
            if (!playback)
                continue;
            if ((playback.flags & (ETweenPlaybackFlags.Completed | ETweenPlaybackFlags.Killed)) === 0)
                continue;
            this._remove(handle);
        }
    }
}
