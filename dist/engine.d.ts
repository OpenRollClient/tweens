import type { ITweenEnginePorts, ITweenEventSource, TTweenEventFactory } from './ports.js';
import type { ITweenBuilder, ITweenContext, ITweenCueEvent, ITweenCueRegistration, ITweenCueTrack, ITweenDriveDefinition, ITweenPlayback, ITweenRealizer, ITweenRecipe, ITweenScopeResolver, ITweenSequenceOptions, ITweenSequenceSpec, ITweenStepKind, ITweenEngine, TTweenCueHandler, TTweenUnregister } from './types/index.js';
import type { ITweenTrace } from './types/trace.js';
import { ETweenCuePhaseFlags, ETweenServiceFlags } from './types/index.js';
/**
 * The inert playback `get()` answers for an unknown handle.
 *
 * `ITweenPlayback` is a non-optional return, and `| undefined` on it would fight the house
 * style everywhere it is consumed. A killed null object is consistent with the 23
 * inert-default consts the contracts already ship.
 */
export declare const TWEEN_PLAYBACK_NULL: ITweenPlayback;
export declare class TweenEngine implements ITweenEngine {
    private readonly host;
    private readonly event;
    readonly onCue: ITweenEventSource<ITweenCueEvent>;
    private readonly _registries;
    private readonly _playbacks;
    private readonly _contexts;
    private readonly _callbacks;
    /** Callback refs each live play holds, and how many plays hold each ref — the entry in
     *  `_callbacks` is dropped when the LAST holder dies, so a spec replayed while live
     *  (the non-Reentrant restart) never loses its closures mid-flight. */
    private readonly _callbackRefs;
    private readonly _callbackUses;
    /** Traces of finished plays. Populated only while `Tracing` is on, which is tests. */
    private readonly _traces;
    /** Handles in play order. Iterated instead of the Map, so tick order is explicit. */
    private readonly _order;
    private _flags;
    private _sequence;
    private _callbackSequence;
    private _root;
    constructor(host: ITweenEnginePorts, event?: TTweenEventFactory);
    get flags(): ETweenServiceFlags;
    /** Record the value trace of every play from now on. Golden tests, never production —
     *  a 30-step sequence at 144 Hz raises thousands of rows a second. */
    setTracing(enabled: number): void;
    /** Hold every playback; the clock still advances. */
    setSuspended(enabled: number): void;
    /** One frame for every live playback. Called after `orc.time.advance`, never by a timer. */
    tick(): void;
    create(options: ITweenSequenceOptions): ITweenBuilder;
    play(spec: ITweenSequenceSpec, context: ITweenContext): string;
    playRecipe(recipeId: string, context: ITweenContext): string;
    get(handle: string): ITweenPlayback;
    /**
     * The recorded trace of a play. Empty unless `setTracing(1)` was on when it started.
     *
     * A finished play is reaped, so its trace is kept aside first — a golden is asserted
     * AFTER the sequence completed, which is precisely when the playback is gone.
     */
    trace(handle: string): ITweenTrace;
    kill(handle: string): void;
    /** Board teardown, scene change. A `SurvivesKill` step keeps its value; the playback
     *  itself always ends. */
    killAll(): void;
    handles(): string[];
    registerDrive(drive: ITweenDriveDefinition): TTweenUnregister;
    registerScope(resolver: ITweenScopeResolver): TTweenUnregister;
    registerStepKind(kind: ITweenStepKind): TTweenUnregister;
    registerRecipe(recipe: ITweenRecipe): TTweenUnregister;
    registerRealizer(realizer: ITweenRealizer): TTweenUnregister;
    registerCueName(registration: ITweenCueRegistration): TTweenUnregister;
    cueSubscribers(name: string): ITweenCueRegistration[];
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
    subscribeCue(registration: ITweenCueRegistration, handler: TTweenCueHandler): TTweenUnregister;
    get cuePhasesReaction(): ETweenCuePhaseFlags;
    get cuePhasesDisplay(): ETweenCuePhaseFlags;
    /**
     * Play a bare cue track.
     *
     * `Unscaled` is load-bearing, not a default worth inheriting: a track narrates
     * something that is already on screen, and the thing on screen is advancing on
     * `orc.time.now()`. Putting the track on the Scaled clock would make `impact` land
     * before or after the ball did the moment a gameplay timescale moved.
     */
    playCueTrack(track: ITweenCueTrack): string;
    private _rootStream;
    private _ports;
    private _kindPorts;
    /** A cue with no subscriber is a no-op — that is the point. `SuppressCues` is checked
     *  against the ORIGINATING play, so one silent play cannot silence another. */
    private _raiseCue;
    /** A nested sequence inherits the parent's subject, intensity, domain and policy, and
     *  starts from the top — it is a fresh play, not a continuation. */
    private _nestedContext;
    private _registerCallback;
    /** Every callback ref a spec carries, nested sequences included — what a play claims
     *  and what its death releases. DEPTH-BOUNDED by the same cap the flatten obeys: a
     *  child past `TWEEN_MAX_NESTING` never runs (the compiler drops it fail-closed), and a
     *  residual independent child claims its own refs when it is spawned — so the bound
     *  loses nothing, and it is what keeps a CYCLIC spec from overflowing the stack right
     *  here, at `play()`, before the compiler's guard is even consulted. */
    private _collectCallbackRefs;
    /** Ruling #7's second half: the `_callbacks` entry is dropped when the last play
     *  holding its ref is removed, so a killed one-shot cannot pin a closure forever. */
    private _releaseCallbackRefs;
    private _killSpec;
    private _remove;
    /** Reap at the END of a tick, so an `onComplete` subscriber can still `get(handle)`. */
    private _reap;
}
