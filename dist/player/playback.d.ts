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
import type { ITweenTimeline } from '../compile/types.js';
import type { ITweenEventSource, TTweenTimeDomain } from '../ports.js';
import type { ITweenContext, ITweenPlayback, ITweenPlayEvent, ITweenSequenceSpec, ITweenStepEvent, ITweenValueEvent } from '../types/index.js';
import type { ITweenTrace } from '../types/trace.js';
import type { ITweenPlayPorts } from './types.js';
import { ETweenPlaybackFlags } from '../types/index.js';
export declare class TweenPlayback implements ITweenPlayback {
    readonly handle: string;
    readonly specId: string;
    readonly onStart: ITweenEventSource<ITweenPlayEvent>;
    readonly onStep: ITweenEventSource<ITweenStepEvent>;
    readonly onLoop: ITweenEventSource<ITweenPlayEvent>;
    readonly onComplete: ITweenEventSource<ITweenPlayEvent>;
    readonly onKill: ITweenEventSource<ITweenPlayEvent>;
    readonly onValue: ITweenEventSource<ITweenValueEvent>;
    private readonly _ports;
    private readonly _spec;
    private readonly _context;
    private readonly _playStream;
    private readonly _runtime;
    private readonly _trace;
    private _timeline;
    private _flags;
    private _cursorMs;
    /** Exclusive lower bound of the next traversal. Seeded one ms outside the pass on entry,
     *  which is what lets an instant at exactly 0 (or exactly `durationMs`) fire once. */
    private _edgeFromMs;
    private _direction;
    private _passIndex;
    /** Total ms of completed passes — the clock cooldown is measured against. */
    private _passBaseMs;
    /** Ms since this play began. The trace clock; never `orc.time.now()`. */
    private _playAtMs;
    private _draining;
    constructor(ports: ITweenPlayPorts, handle: string, spec: ITweenSequenceSpec, context: ITweenContext);
    get flags(): ETweenPlaybackFlags;
    get elapsedMs(): number;
    get durationMs(): number;
    get loop(): number;
    /** The clock domain this play consumes delta from. Not on `ITweenPlayback`; the service
     *  needs it to pick the right `orc.time.delta` per playback. */
    get domain(): TTweenTimeDomain;
    /** The recorded value trace. Empty unless the service carried `Tracing` at play time. */
    trace(): ITweenTrace;
    /** The compiled geometry of the current pass — what `timeline.test.ts` asserts. */
    timeline(): ITweenTimeline;
    play(): void;
    pause(): void;
    resume(): void;
    /** A sign on the cursor, never a second timeline. The current instant is excluded so a
     *  step sitting exactly under the cursor does not fire twice on the turn. */
    reverse(): void;
    /** PASS-LOCAL and clamped. Seeking an infinite loop must not replay a thousand passes. */
    seek(ms: number): void;
    restart(): void;
    /** Final values applied, side effects suppressed — a scrub to the end, then complete. */
    skipToEnd(): void;
    kill(): void;
    /**
     * One frame. Called by the service after `orc.time.advance`, never by a timer.
     *
     * Not on `ITweenPlayback` — the contract's per-frame surface is `ITweenEngine.tick()`
     * (ruling #1), which fans out here with each play's own domain delta. A caller holding
     * a playback scrubs it; only the host loop moves time.
     */
    advance(deltaMs: number): void;
    private _compile;
    /** `_direction` deliberately SURVIVES: `AutoFlipDirection` flips it on completion, and
     *  resetting it here would make the flag do nothing at all. */
    private _resetToStart;
    /** Seed the cursor and the traversal's lower bound for a new pass. A ping-pong turn
     *  keeps the boundary instant with the pass that just ended, so it fires exactly once. */
    private _enterPass;
    /** 1 when another pass began, 0 when the sequence completed here. */
    private _advancePass;
    private _complete;
    /**
     * A late joiner's catch-up.
     *
     * Decomposed into a pass index plus a local offset so the joiner reproduces THAT pass's
     * rolls; the passes before it are skipped rather than replayed, which is the only
     * tractable answer for a sequence looping forever.
     */
    private _catchUp;
    private _traverse;
    private _phaseOf;
    private _resolveAdmissions;
    private _buildEmissions;
    private _pushEmission;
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
    private _captureInitial;
    private _buildEdges;
    private _evaluate;
    private _applyValue;
    private _fireEdge;
    private _stepAt;
    /**
     * The spec-shaped view of a compiled step — what a registered kind's `run` receives.
     *
     * SYNTHESISED from the timeline step rather than looked up in `spec.steps`, because a
     * FLATTENED child's step (T3) does not exist in the played spec at all: its `specIndex`
     * is frame-local to the child spec that declared it. The timeline step carries every
     * field a kind may read — the position is the one lost coordinate, and it is spent by
     * definition once the step is compiled, so the sequential default stands in.
     */
    private _specFor;
    /** Per-step state, created on first touch. `initial` — the base for `Relative` and the
     *  value `RestoreOnEnd` / `RestoreOnKill` put back — is NOT read here: it is captured
     *  lazily by `_captureInitial`, at the step's first evaluation, through the traversal
     *  overlay. Reading it at creation (admission) time is the seek/play split that capture
     *  routine exists to close. */
    private _runtimeFor;
    private _rollsFor;
    /** The drive's stream is a SEEDED CONSTANT SOURCE: restored to its freshly-derived
     *  position before every evaluate, so a drive that draws gets the same numbers on frame
     *  1 and frame 400 of the same occurrence. Without this, seek stops matching play. */
    private _prepareDriveStream;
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
    private _restore;
    private _event;
    private _mark;
}
