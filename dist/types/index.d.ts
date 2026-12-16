/**
 * Tween contracts — the one interpolation engine (`docs/core/tweens/plan.md`).
 *
 * A sequence is DATA. A builder produces it, the player consumes it, and the same
 * shape serialises into an entry, over the wire and into a golden test fixture. That
 * is the whole design: nothing here holds a closure a JSON round-trip would lose, and
 * nothing here touches a renderer — a realizer applies values, core decides them.
 *
 * The host supplies clock domains and seeded random streams through the engine ports.
 *
 * Bit layout on the spec-level sets follows the shared reserve — `0-9` lifecycle,
 * `10-29` domain, `30` dirty, never `31`. The small per-struct sets pack from bit 0,
 * as shipped `ETimeTimerFlags` and `ERngServiceFlags` already do.
 */
import type { ITweenEvent, ITweenRngNoise, ITweenRngStream, ITweenVector3, TTweenTimeDomain } from '../ports.js';
/** Unsubscribe handle returned by every registration. */
export type TTweenUnregister = () => void;
/** A builder-inserted callback. Not serialisable — see `ITweenBuilder.appendCallback`. */
export type TTweenCallback = () => void;
export declare enum ETweenLoopMode {
    /** Snap back to the start and play forward again. */
    Restart = 0,
    /** Alternate forward and backward each pass. */
    PingPong = 1,
    /** Keep the accumulated offset — a bob that drifts rather than resets. */
    Continue = 2
}
export declare enum ETweenSequenceFlags {
    None = 0,
    Enabled = 1,
    /** **DECLARED, AND READ BY NOTHING TODAY.** It was written for Feels' entry loader to
     *  start flagged sequences when their owner attaches; F3a has now shipped and does not
     *  consume it — `FeelsService` starts a sequence when a caller PUSHES a layer, never
     *  because a spec asked to be started. `play()` itself never reads it either, by design:
     *  an explicit play always plays. Left in place because the bit is authored data with a
     *  stable meaning; named as inert here so the next reader does not assume a loader. */
    AutoPlay = 2,
    /** Restore every touched value on kill. */
    RestoreOnKill = 4,
    /** A new play may begin while one runs. */
    Reentrant = 8,
    /** Flip direction each time the sequence completes. */
    AutoFlipDirection = 1024,
    /** Never replicated; a realizer may interpolate it locally. The anime adapter
     *  refuses any sequence WITHOUT this flag, in code rather than by convention. */
    LocalOnly = 2048,
    /** Denormalised cache of "some step declares NotIdempotent". Recomputed on build;
     *  the player reads it to know a scrub needs the slow path. */
    HasIrreversibleSteps = 4096,
    IsDirty = 1073741824
}
export declare enum ETweenPositionMode {
    /** After everything so far (append). */
    Sequential = 0,
    /** Alongside the previous step (join). */
    WithPrevious = 1,
    /** At an absolute time. */
    Absolute = 2,
    /** Relative to a named label. */
    RelativeToLabel = 3
}
/** Which playback directions a step is allowed to fire in. */
export declare enum ETweenDirectionCondition {
    Always = 0,
    ForwardOnly = 1,
    BackwardOnly = 2
}
/** Which way the step itself runs once it fires. */
export declare enum ETweenPlayDirection {
    FollowSequence = 0,
    OppositeSequence = 1,
    AlwaysNormal = 2,
    AlwaysRewind = 3
}
export declare enum ETweenStepFlags {
    None = 0,
    Enabled = 1,
    /** Add to the current value instead of replacing it. */
    Relative = 2,
    /** Stack rather than restart on re-play. */
    Additive = 4,
    /** Ignore the play's intensity — a step that must land at full strength. */
    ConstantIntensity = 8,
    /** A hold barrier (`TWEEN_STEP_KIND_HOLD`) releases without waiting on this step. */
    ExcludeFromHoldingPauses = 16,
    ExcludeFromDuration = 32,
    SurvivesKill = 64,
    RestoreOnEnd = 128,
    RandomizeOutput = 1024,
    RandomizeDuration = 2048,
    /** Side-effecting and NOT safe to re-run. The player skips it while scrubbing and
     *  fires it only on live forward playback — the engine cannot detect this itself,
     *  so an author who omits it gets a duplicate side effect on every seek. */
    NotIdempotent = 4096,
    IsDirty = 1073741824
}
export declare enum ETweenDrive {
    Instant = 0,
    Constant = 1,
    Curve = 2,
    Spring = 3,
    Shake = 4
}
/** Animate a shape, snap, or drive toward a value from wherever it currently sits. */
export declare enum ETweenValueMode {
    OverTime = 0,
    Instant = 1,
    ToDestination = 2
}
/**
 * Feel's full easing table: `Linear`, `AntiLinear`, `AlmostIdentity`, plus in/out/inOut
 * for ten families — 33 shapes, then `Custom` for authored keyframes.
 *
 * (The plan says "32 values, plus Custom"; the real count is 33 + Custom = 34. The
 * table is the schema, so the number in prose is what was wrong.)
 */
export declare enum ETweenEase {
    Linear = 0,
    /** Linear read backwards — 1 → 0 over the same window. */
    AntiLinear = 1,
    /** Almost the identity, with the corners rounded. Feel's `AlmostIdentity`. */
    AlmostIdentity = 2,
    InQuadratic = 3,
    OutQuadratic = 4,
    InOutQuadratic = 5,
    InCubic = 6,
    OutCubic = 7,
    InOutCubic = 8,
    InQuartic = 9,
    OutQuartic = 10,
    InOutQuartic = 11,
    InQuintic = 12,
    OutQuintic = 13,
    InOutQuintic = 14,
    InSinusoidal = 15,
    OutSinusoidal = 16,
    InOutSinusoidal = 17,
    InExponential = 18,
    OutExponential = 19,
    InOutExponential = 20,
    InCircular = 21,
    OutCircular = 22,
    InOutCircular = 23,
    InBounce = 24,
    OutBounce = 25,
    InOutBounce = 26,
    InElastic = 27,
    OutElastic = 28,
    InOutElastic = 29,
    InOverhead = 30,
    OutOverhead = 31,
    InOutOverhead = 32,
    /** Evaluate `ITweenCurve.keys` instead of a built-in shape. */
    Custom = 33
}
/** How a spring is retargeted. Retargeting mid-flight is the point of a spring. */
export declare enum ETweenSpringMove {
    To = 0,
    Additive = 1,
    Subtractive = 2,
    Random = 3,
    Bump = 4,
    BumpRandom = 5,
    Instant = 6,
    /** Jump to the resting target and stop integrating. */
    Finish = 7
}
export declare enum ETweenSpringClampFlags {
    None = 0,
    ClampMin = 1,
    ClampMax = 2,
    /** Reflect off the bound (`|x - min| + min`) rather than sticking to it. This is
     *  what makes squash-and-stretch read as impact instead of a clipped curve. */
    BounceMin = 4,
    BounceMax = 8,
    /** Take the bound from the binding's value when the step began. */
    MinIsInitial = 16,
    MaxIsInitial = 32
}
export declare enum ETweenShakeFlags {
    None = 0,
    /** Runs until stopped; ignores the drive duration. */
    Permanent = 1,
    /** A new shake on the same binding may cut this one short. */
    Interruptible = 2,
    /** Pick a direction between `direction` and `altDirection` once, at build. */
    RandomizeDirection = 4,
    /** Re-pick that direction on every play. */
    RandomizeDirectionPerPlay = 8,
    /** Add per-axis noise between `noiseMin` and `noiseMax`. */
    AddDirectionalNoise = 16
}
/** Which channels of an `ITweenValue` carry meaning. Inert channels hold zero. */
export declare enum ETweenValueChannelFlags {
    None = 0,
    Scalar = 1,
    Vector = 2,
    Color = 4
}
/** Which pass produced a cue. The engine reports; the subscriber decides. */
export declare enum ETweenCuePhase {
    /** Live, forward, first pass — the normal case. */
    LiveForward = 0,
    /** Produced while `seek()` traversed past it. */
    Scrubbing = 1,
    /** A late joiner catching up to the current phase. */
    CatchUp = 2,
    /** Produced during `reverse()`. */
    Reversing = 3
}
/**
 * The same four passes as a mask, so a subscriber declares what it honours. A gameplay
 * service takes `LiveForward` only; a subtitle takes `CatchUp` too.
 *
 * **THE RAW EVENT IS UNFILTERED, AND THAT IS DELIBERATE.** `ITweenEngine.onCue` emits
 * every phase to every subscriber — the engine reports rather than suppresses, because it
 * cannot know which reaction is safe. So a subscriber on `onCue` **must test
 * `ITweenCueEvent.phase` itself**, and one that forgets plays an explosion's boom for a
 * fireball that landed 900 ms before the listener joined, on every cast, for every joiner,
 * forever.
 *
 * `ITweenCueRegistration.phases` is the declared answer to that, and
 * {@link ITweenEngine.subscribeCue} is the door that APPLIES it: it registers the name
 * (so `cueSubscribers` can still answer "who listens to `ambush.beat`?"), filters by name,
 * and drops any event whose phase is not in the mask. Prefer it. Raw `onCue` remains for
 * the cases that genuinely want every pass — a trace, a debug log, a replay scrubber.
 */
export declare enum ETweenCuePhaseFlags {
    None = 0,
    LiveForward = 1,
    Scrubbing = 2,
    CatchUp = 4,
    Reversing = 8
}
/** Live playback state. A flag set rather than four booleans, and rather than a
 *  single state enum, because Paused-while-Reversing is a real combination. */
export declare enum ETweenPlaybackFlags {
    None = 0,
    Playing = 1,
    Paused = 2,
    Completed = 4,
    Killed = 8,
    Reversing = 1024,
    Scrubbing = 2048,
    /** RESERVED for a future runtime-gated kind. The shipped holding pause
     *  (`TWEEN_STEP_KIND_HOLD`) is compile-time geometry — the player never waits at a
     *  barrier, so nothing sets this yet. */
    Holding = 4096
}
/** What a registered step kind tells the player about itself. */
export declare enum ETweenStepKindFlags {
    None = 0,
    /** Causes a side effect; skipped while scrubbing or reversing. */
    NotIdempotent = 1,
    /** Refuses a step whose binding is empty. */
    RequiresBinding = 2,
    /** Reads `ITweenStepSpec.payload`; an empty payload is an authoring error. */
    RequiresPayload = 4,
    /** May contain nested sequences — a built sequence is itself a step kind. */
    Nestable = 8
}
export declare enum ETweenRealizerFlags {
    None = 0,
    /** The realizer runs its own interpolation loop (the anime adapter). It must
     *  refuse any sequence without `LocalOnly`, or determinism is silently lost. */
    OwnsInterpolation = 1,
    /** **INERT.** Advertised by a realizer, read by nobody: the engine seeks by recomputing
     *  from the timeline (`seek` is closed-form), so it never asks whether a realizer could
     *  have done it instead. Declared for the adapter that will need to answer. */
    SupportsSeek = 2,
    /** **INERT**, for the same reason — reversing is a sign on the clock, not a request the
     *  realizer is consulted about. */
    SupportsReverse = 4
}
export declare enum ETweenServiceFlags {
    None = 0,
    /** A realizer is attached; without one core still computes every value. */
    RealizerAttached = 1,
    /** Record the value trace of every play — golden tests, never production. */
    Tracing = 4,
    /** Every playback is held; the clock still advances. */
    Suspended = 8
}
/** Per-play overrides. Kept off the spec so one authored sequence serves every caller. */
export declare enum ETweenContextFlags {
    None = 0,
    /** Emit no cues for this play. */
    SuppressCues = 1,
    /** Restore every touched value when the play ends, not only on kill. */
    RestoreOnEnd = 4,
    /** Force `LocalOnly` on this play even when the spec is replicable. */
    LocalOnly = 8
}
/** An inclusive numeric window — jitter bands, intensity gates, remap pairs. */
export interface ITweenRangeF {
    min: number;
    max: number;
}
/** Linear RGBA, 0..1 per channel. */
export interface ITweenColor {
    r: number;
    g: number;
    b: number;
    a: number;
}
/**
 * One tweenable value, carrying every channel with the inert ones at zero.
 *
 * A fat struct rather than a union because `no-inline-types` forbids anonymous shapes
 * and `no-optional-fields` forbids `?`. `channels` is what tells a resolver which part
 * is live, so a scalar write never clobbers a colour.
 */
export interface ITweenValue {
    channels: ETweenValueChannelFlags;
    scalar: number;
    vector: ITweenVector3<number>;
    color: ITweenColor;
}
/**
 * A tween aims through data, never a captured closure — that is what lets a spec
 * survive serialisation and replay on a peer that never saw the call site.
 */
export interface ITweenBinding {
    /** Registered scope resolver id: 'board:fixture', 'camera', 'audio:bus', 'dom', … */
    scopeId: string;
    /** Resolves within the scope. '' = the play's subject. */
    selector: string;
    /** Dotted property path. '' = the step kind's default. */
    property: string;
}
/** A domain registers one of these to make a surface reachable by a binding. */
export interface ITweenScopeResolver {
    id: string;
    read(binding: ITweenBinding): ITweenValue;
    write(binding: ITweenBinding, value: ITweenValue): void;
}
/**
 * One `Custom` keyframe. Evaluation is cubic Hermite per segment; the tangents are
 * `dValue/dTime` in NORMALISED curve time — the Unity `AnimationCurve` convention, so an
 * authored curve ports over without re-deriving its slopes.
 */
export interface ITweenCurveKey {
    /** Normalised position along the curve, 0..1. */
    time: number;
    value: number;
    inTangent: number;
    outTangent: number;
}
export interface ITweenCurve {
    ease: ETweenEase;
    /** Sorted keyframes; read only when `ease` is `Custom`. */
    keys: ITweenCurveKey[];
    /** The curve's 0 and 1 mapped onto real values. The most-repeated idea in the Feel
     *  plugin and the reason one authored 0→1 shape serves every property — not sugar. */
    remap: ITweenRangeF;
}
export interface ITweenSpringClamp {
    flags: ETweenSpringClampFlags;
    min: number;
    max: number;
}
/**
 * Semi-implicit Euler at a fixed 1/60 s substep. Never a variable step: integrating this
 * equation at whatever delta the frame happened to deliver makes stiffness drift with
 * framerate. The substep COUNT is `⌊elapsedMs / TWEEN_DRIVE_STEP_MS⌋` — derived from the
 * cursor on every sample rather than accumulated across frames, so the integration is
 * replayed from the occurrence start and a seek lands exactly where playing there landed.
 *
 * Springs are interruptible and have no fixed duration — the right default for
 * REACTIVE motion, where curves are the right default for CHOREOGRAPHED motion.
 */
export interface ITweenSpring {
    /** 0.01..1 — higher settles faster, lower oscillates longer. Authored default 0.4. */
    damping: number;
    /** Oscillations per second, Hz. Authored default 6. */
    frequency: number;
    clamp: ITweenSpringClamp;
}
/**
 * A shake is a PURE FUNCTION of elapsed time, seed and parameters — never an
 * accumulator. That is what makes it seekable, resumable and identical for a late
 * joiner. Directional noise samples `orc.rng.noise.value1`, which costs no stream
 * position; consuming draws instead would make a shake unseekable.
 */
export interface ITweenShake {
    speed: number;
    amplitude: number;
    direction: ITweenVector3<number>;
    altDirection: ITweenVector3<number>;
    noiseMin: ITweenVector3<number>;
    noiseMax: ITweenVector3<number>;
    /** So two shakes on one target do not beat against each other. */
    phaseOffset: number;
    /** Attack, sustain and decay in one curve. Authored default `(0,0) (0.3,1) (1,0)`. */
    envelope: ITweenCurve;
    flags: ETweenShakeFlags;
}
/** One named struct carrying every variant, inert ones at their defaults. */
export interface ITweenDrive {
    kind: ETweenDrive;
    /** Registered drive id to dispatch on; '' = dispatch on `kind`. This is what makes a
     *  custom drive (a path, an orbit) reachable from an authored spec without replacing a
     *  built-in. */
    driveId: string;
    valueMode: ETweenValueMode;
    durationMs: number;
    from: ITweenValue;
    to: ITweenValue;
    curve: ITweenCurve;
    spring: ITweenSpring;
    springMove: ETweenSpringMove;
    shake: ITweenShake;
    /** Applied when the step carries `RandomizeOutput`. */
    randomAmplitude: ITweenRangeF;
}
/**
 * The mutable scratch a stateful drive keeps between samples — the spring's velocity and
 * settledness. ALLOCATED AND OWNED BY THE PLAYER, keyed by (play, step, occurrence): it is
 * zeroed on occurrence entry and on any backward move, so an incremental drive knows to
 * re-integrate. A drive never allocates or shares one.
 */
export interface ITweenDriveState {
    /** Scalar-channel velocity. */
    velocity: number;
    /** Vector-channel velocity, one component each. */
    velocityX: number;
    velocityY: number;
    velocityZ: number;
    /** Free-running phase — whatever the drive accumulates. */
    phase: number;
    /** 1 once the drive has stopped changing — a settled spring. */
    settled: number;
}
/**
 * Everything a drive is allowed to read. There is no other input: a drive that
 * reaches for wall-clock time or outside state breaks seek, replay and replication.
 *
 * NO FRAME HISTORY LIVES HERE, deliberately. Every field is a function of the CURSOR —
 * of where the occurrence is, not of how the host got there — which is what makes
 * `evaluate` honestly pure and every drive exactly seekable rather than approximately.
 * The sample once carried `deltaMs` (the elapsed change since the previous evaluate) and
 * `steps` (the fixed substeps owed for it); no drive ever read them, because the only
 * incremental drive — the spring — replays its integration from the occurrence start on
 * every sample and derives its substep count from `elapsedMs` alone. A field whose only
 * use would be to make a future drive frame-dependent is a field that should not exist,
 * so both are gone. A drive needing accumulated state uses `state`, which the player
 * owns, zeroes on entry and zeroes on any backward move.
 */
export interface ITweenDriveSample {
    /** Elapsed ms into this step, after the motion policy and duration scaling. */
    elapsedMs: number;
    /** Normalised progress 0..1. Stays 1 for open-ended drives such as springs. */
    progress: number;
    /** Value read from the binding when the step began.
     *
     *  EVERY COMPONENT READS TRUE; `channels` DOES NOT. The mask is narrowed to what this
     *  step's own drive spec declares (`from | to`), because a binding may be shared and the
     *  read answers the WHOLE struct — including the channels a neighbouring step owns.
     *  Every operation in `math/value.ts` unions its operands' masks, so an unmasked base
     *  would make this step CLAIM those channels and write them frozen at capture time.
     *  Read any component freely (the spring places its clamp bounds off axes it does not
     *  drive); derive a claim from `drive`, never from this. */
    initial: ITweenValue;
    /** Value at the binding right now — a spring retargets from wherever it is. */
    current: ITweenValue;
    /** Amplitude after intensity, `ConstantIntensity` and the motion policy. */
    amplitude: number;
    /** Seeded draws, derived per (pass, step, occurrence) and RESTORED TO THAT SNAPSHOT
     *  before every evaluate call — a seeded constant source, never an entropy source, so a
     *  drive that draws sees the same numbers on frame 1 and frame 400 of one occurrence. */
    stream: ITweenRngStream;
    /** Continuous value noise — a pure function of its input, costing no stream position.
     *  What a shake samples instead of drawing. */
    noise: ITweenRngNoise;
    /** The player-owned scratch for this (play, step, occurrence). */
    state: ITweenDriveState;
}
/** A domain registers one of these to add a drive shape (a path, an orbit). */
export interface ITweenDriveDefinition {
    id: string;
    kind: ETweenDrive;
    /** Pure: the same drive and the same sample yield the same value, on every peer,
     *  at any seek point. */
    evaluate(drive: ITweenDrive, sample: ITweenDriveSample): ITweenValue;
}
/**
 * This is `MMFeedbackTiming`, the most valuable artifact extracted from the Feel
 * plugin, with its boolean pile turned into flags. It belongs to every consumer, not
 * to Feels.
 */
export interface ITweenStepTiming {
    delayMs: number;
    cooldownMs: number;
    /** Extra repeats after the first; -1 = forever. A repeating step spans
     *  `delayMs + (repeats+1)*duration + repeats*gap` and contributes that span to the pass
     *  duration unless it carries `ExcludeFromDuration`; an unbounded step contributes zero
     *  and never gates completion. */
    repeats: number;
    repeatGapMs: number;
    /** Lifetime play cap; 0 = unlimited. */
    maxPlays: number;
    directionCondition: ETweenDirectionCondition;
    playDirection: ETweenPlayDirection;
    /** Amplitude window required to play. `min === max === 0` means ungated. */
    intensityGate: ITweenRangeF;
    randomDurationScale: ITweenRangeF;
    /** Percent chance this step plays, 0..100. Drawn through `ITweenRngStream.chance`. */
    chance: number;
    domain: TTweenTimeDomain;
}
/**
 * What makes `append` / `join` / `prepend` / `insert(at)` a SERIALISABLE composition
 * rather than builder-only sugar. Without it an imperatively built sequence could not
 * round-trip and authored presets could not express parallelism.
 */
export interface ITweenPosition {
    mode: ETweenPositionMode;
    /** Offset in ms, or offset from the referenced label. */
    offsetMs: number;
    /** Label to position against; '' = the sequence cursor. */
    label: string;
}
/** A named instant on the timeline. `RelativeToLabel` resolves against these, so a
 *  sequence that uses labels is unserialisable without them. */
export interface ITweenLabel {
    name: string;
    atMs: number;
}
/**
 * Arguments for a registered step kind; ignored by plain value tweens. Arrays rather
 * than a required nested struct, so an empty payload stays cheap and nesting still
 * round-trips.
 */
export interface ITweenPayload {
    /** The one id the kind cares about — a cue name, an entry id, a recipe id. */
    ref: string;
    numbers: number[];
    texts: string[];
    value: ITweenValue;
    /** Nested sequences. A built sequence is itself a step kind, so nesting needs no
     *  special case anywhere else. */
    sequences: ITweenSequenceSpec[];
}
export interface ITweenStepSpec {
    /** Must be UNIQUE within the sequence, or ''. The id keys rng derivation, runtime state
     *  and the trace, so the compiler mints stable fallback ids by compiled index for ''
     *  and deterministically disambiguates duplicates rather than letting them collapse
     *  into one stream. */
    id: string;
    /** Registered step-kind id. '' = a plain value tween on `binding`. */
    kindId: string;
    binding: ITweenBinding;
    drive: ITweenDrive;
    timing: ITweenStepTiming;
    /** Position in the sequence — how `append` / `join` / `insert` serialise. */
    at: ITweenPosition;
    /** Payload for registered step kinds; ignored for value tweens. */
    payload: ITweenPayload;
    flags: ETweenStepFlags;
}
export interface ITweenSequenceSpec {
    id: string;
    /** Ordered steps. Parallelism is expressed by each step's `at`, not by nesting. */
    steps: ITweenStepSpec[];
    /** Named instants the `RelativeToLabel` positions resolve against. */
    labels: ITweenLabel[];
    /** 0 = derived from the steps. */
    durationMs: number;
    /** Authored tempo, multiplying every step's timing. 1 = as written. */
    durationScale: number;
    /** Extra passes after the first; -1 = forever. */
    loops: number;
    loopMode: ETweenLoopMode;
    domain: TTweenTimeDomain;
    /** Seed label; resolved against an `orc.rng` stream, never a raw number. */
    seedLabel: string;
    flags: ETweenSequenceFlags;
}
/** Everything a step kind may read when it runs. */
export interface ITweenStepContext {
    /** Play handle, so the kind can correlate or cancel. */
    handle: string;
    /** Subject the bindings resolve against; '' = the spec's own. */
    subject: string;
    /** Which pass is running the step — a `NotIdempotent` kind never sees anything but
     *  `LiveForward`, because the player filters before it calls. */
    phase: ETweenCuePhase;
    /** Session ms this step landed on. */
    atMs: number;
    /** Amplitude for this play after the motion policy, 0..1+. */
    intensity: number;
    /** Seeded draws — the (pass, step, occurrence) drive stream, RESTORED to its derived
     *  snapshot before every fire. A seeded constant source, never an entropy source: a kind
     *  that draws sees the same numbers however many times a scrub re-crosses its edge. */
    stream: ITweenRngStream;
}
/**
 * A registered verb a step can invoke — `CueAudio`, `SetChannel`, `PushLayer`,
 * `PlaySpec`. Registered rather than imported so `orc.tweens` never learns what audio,
 * VFX or haptics are.
 */
export interface ITweenStepKind {
    id: string;
    flags: ETweenStepKindFlags;
    run(step: ITweenStepSpec, context: ITweenStepContext): void;
}
/** A named sequence factory — camera dollies, dice handling profiles, card juice. */
export interface ITweenRecipe {
    id: string;
    build(context: ITweenContext): ITweenSequenceSpec;
}
/**
 * The interpolation surface. Absent, core computes every value and raises `onValue`.
 *
 * A realizer carrying `OwnsInterpolation` must refuse any spec without `LocalOnly`:
 * once an outside library owns timing, the value trace stops matching across peers and
 * nothing detects it.
 */
export interface ITweenRealizer {
    id: string;
    flags: ETweenRealizerFlags;
    /** Hand a whole sequence over. Only legal for a `LocalOnly` spec. */
    begin(handle: string, spec: ITweenSequenceSpec, context: ITweenContext): void;
    /** Apply one resolved value — the path used when core interpolates. */
    apply(handle: string, binding: ITweenBinding, value: ITweenValue): void;
    /** Advance a realizer that runs its own loop. Ticked from `orc.time`, never from a
     *  platform frame callback the realizer owns. */
    advance(deltaMs: number): void;
    end(handle: string): void;
}
/**
 * A declared cue subscription. Cue names are a REGISTERED VOCABULARY, so the engine can
 * answer "who listens to `ambush.beat`?" — without it this becomes untraceable
 * indirection where a preset names a cue and the reader has to grep.
 */
export interface ITweenCueRegistration {
    /** Registered cue name — 'ambush.beat', 'veil.opaque', 'entrance.settled'. */
    name: string;
    /** Who declared it; the registry's answer to "who listens?". */
    ownerId: string;
    /**
     * Passes this subscriber honours.
     *
     * APPLIED by {@link ITweenEngine.subscribeCue}, which is the reason to prefer that over
     * a bare `onCue.subscribe`. `registerCueName` alone still only RECORDS it — that call
     * declares a name for traceability and hands back no handler to filter.
     */
    phases: ETweenCuePhaseFlags;
}
/** What a filtered cue subscriber receives. Same event the raw bus carries; the difference
 *  is that everything it does not honour has already been dropped. */
export type TTweenCueHandler = (event: ITweenCueEvent) => void;
/** One named instant on a cue track. */
export interface ITweenCueMark {
    /** Registered cue name — 'fireball.impact'. */
    name: string;
    /** Offset from the track's start, ms. */
    atMs: number;
}
/**
 * A BARE CUE TRACK: named markers at authored offsets and nothing else on the timeline.
 *
 * Exists because announcing stage boundaries is the single most common thing a surface
 * wants from this engine, and assembling an `ITweenSequenceSpec` for it means naming five
 * enums and three default consts at the call site — which the front is not allowed to do
 * (`docs/rules/code/frontend/core-boundary.md`) and which no caller should have to do
 * anyway. A visual effect that raises `cast`, `launch`, `impact`, `end` is FOUR NUMBERS AND
 * FOUR STRINGS, and this is that shape.
 *
 * It is a real sequence underneath — same compiler, same player, same phases — so a track
 * seeks, catches a late joiner up, and reverses exactly like anything else on the timeline.
 */
export interface ITweenCueTrack {
    /** Spec id, for traces and for `cueSubscribers` to be readable against. */
    id: string;
    /** Ordered or not — the compiler places each mark at its own absolute offset. */
    marks: ITweenCueMark[];
    /** Total track length, ms; 0 = the last mark's offset. A track longer than its last mark
     *  keeps its playback alive to that point, which is what lets `end` mean the end. */
    durationMs: number;
    /** Entry point in TOTAL play time, ms — a late joiner passes the elapsed flight time and
     *  receives everything it missed as `CatchUp`, exactly once. */
    startAtMs: number;
}
/** Per-play arguments. The spec is authored once; the context is what differs between
 *  two plays of it, which is why intensity lives here. */
export interface ITweenContext {
    /** What the bindings resolve against; '' = the spec's own subject. */
    subject: string;
    /** Amplitude for this play, 0..1+. 1 = authored. Steps flagged
     *  `ConstantIntensity` ignore it. */
    intensity: number;
    /** Clock domain for this play; usually the spec's own value passed back. */
    domain: TTweenTimeDomain;
    /** Extra seed salt, so two concurrent plays of one spec do not share a stream. */
    seedLabel: string;
    /** Start offset in ms, in TOTAL play time — decomposed into a pass index plus a
     *  pass-local offset, so a late joiner lands on the right pass and reproduces that
     *  pass's rolls. Contrast `ITweenPlayback.seek`, which is pass-local. */
    startAtMs: number;
    flags: ETweenContextFlags;
}
/** What `create` opens a builder with. */
export interface ITweenSequenceOptions {
    id: string;
    durationScale: number;
    loops: number;
    loopMode: ETweenLoopMode;
    domain: TTweenTimeDomain;
    seedLabel: string;
    flags: ETweenSequenceFlags;
}
/**
 * Imperative composition that still produces data. `build()` returns the same shape an
 * authored entry holds — if the two ever diverge, one of them is a second engine.
 */
export interface ITweenBuilder {
    /** After everything so far. */
    append(step: ITweenStepSpec): ITweenBuilder;
    /** Alongside the previous step. */
    join(step: ITweenStepSpec): ITweenBuilder;
    prepend(step: ITweenStepSpec): ITweenBuilder;
    insert(atMs: number, step: ITweenStepSpec): ITweenBuilder;
    /** Dead time, so the next append lands later. */
    appendInterval(durationMs: number): ITweenBuilder;
    /** A callback step. NOT serialisable: the builder mints a ref the service holds the
     *  function under, `payload.ref` carries it, and the entry is dropped when the play is
     *  killed. The built spec is forced `LocalOnly`, and the step is `NotIdempotent`. */
    appendCallback(run: TTweenCallback): ITweenBuilder;
    /**
     * A named marker at the cursor — the serialisable twin of `appendCallback`.
     *
     * A callback forces `LocalOnly` because a function cannot round-trip; a cue carries only
     * its name, so it survives serialisation and a peer that never saw the call site still
     * gets the marker. That is the whole reason to reach for this instead: the effect
     * ANNOUNCES and whoever cares decides, rather than the effect holding a closure that
     * only exists on one machine.
     */
    appendCue(name: string): ITweenBuilder;
    /** Name the current cursor position for `RelativeToLabel`. */
    label(name: string): ITweenBuilder;
    /** Recomputes `durationMs` and `HasIrreversibleSteps`. */
    build(): ITweenSequenceSpec;
}
export interface ITweenPlayEvent {
    handle: string;
    specId: string;
    /** Loop pass index; 0 = the first pass. */
    loop: number;
    /** Session ms this event landed on. */
    atMs: number;
    flags: ETweenPlaybackFlags;
}
export interface ITweenStepEvent {
    handle: string;
    specId: string;
    stepId: string;
    atMs: number;
    phase: ETweenCuePhase;
}
/** One entry of the value trace. Ordered, these are what a golden test compares
 *  byte-for-byte across runs and platforms. */
export interface ITweenValueEvent {
    handle: string;
    stepId: string;
    binding: ITweenBinding;
    value: ITweenValue;
    atMs: number;
}
/**
 * A named marker on the timeline carrying no command, no target and no knowledge of
 * what it means. The event law recursed onto a sequence: the producer announces and
 * whoever cares decides, so a cue with no subscriber is a no-op.
 */
export interface ITweenCueEvent {
    /** Registered cue name — 'ambush.beat', 'veil.opaque', 'entrance.settled'. */
    name: string;
    /** The pass that produced it. The engine reports rather than suppresses, because it
     *  cannot know which reaction is safe. */
    phase: ETweenCuePhase;
    /** Play handle, so a subscriber can correlate or cancel. */
    handle: string;
    /** Session ms this cue landed on. */
    atMs: number;
}
export interface ITweenPlayback {
    readonly handle: string;
    readonly specId: string;
    readonly flags: ETweenPlaybackFlags;
    /** Elapsed ms into the current pass. */
    readonly elapsedMs: number;
    /** Resolved length of one pass, ms. */
    readonly durationMs: number;
    /** Loop passes completed. */
    readonly loop: number;
    play(): void;
    pause(): void;
    resume(): void;
    reverse(): void;
    /** Jump to a point, in PASS-LOCAL ms, clamped to `[0, durationMs]` — seeking an
     *  infinite loop must not replay a thousand passes (a TOTAL-time entry point is
     *  `ITweenContext.startAtMs`). Yields the same values as playing to it, minus the
     *  steps that declared `NotIdempotent`. */
    seek(ms: number): void;
    restart(): void;
    skipToEnd(): void;
    kill(): void;
    readonly onStart: ITweenEvent<ITweenPlayEvent>;
    readonly onStep: ITweenEvent<ITweenStepEvent>;
    readonly onLoop: ITweenEvent<ITweenPlayEvent>;
    readonly onComplete: ITweenEvent<ITweenPlayEvent>;
    readonly onKill: ITweenEvent<ITweenPlayEvent>;
    /** Resolved values, when core is interpolating. */
    readonly onValue: ITweenEvent<ITweenValueEvent>;
}
export interface ITweenEngine {
    readonly flags: ETweenServiceFlags;
    /** One frame for every live playback. THE ENGINE HOLDS ZERO TIMERS: the host loop calls
     *  this right after `orc.time.advance`, and each playback then consumes
     *  `orc.time.delta` in its own domain. Never driven by a platform callback. */
    tick(): void;
    /** Build a sequence imperatively; `build()` returns a spec. */
    create(options: ITweenSequenceOptions): ITweenBuilder;
    /** Play an authored or built spec. Returns the play handle. */
    play(spec: ITweenSequenceSpec, context: ITweenContext): string;
    /** Play a registered recipe by id. Returns the play handle. */
    playRecipe(recipeId: string, context: ITweenContext): string;
    /** Play a bare {@link ITweenCueTrack} — named markers, nothing else. Returns the handle,
     *  so the caller can kill the track when whatever it narrates is torn down early. */
    playCueTrack(track: ITweenCueTrack): string;
    /** The live playback for a handle. An unknown or reaped handle answers an inert null
     *  playback (flags = `Killed`) rather than `undefined`. */
    get(handle: string): ITweenPlayback;
    kill(handle: string): void;
    /** Kill every non-persistent playback — board teardown, scene change. */
    killAll(): void;
    /** Live play handles — debugging and leak assertions. */
    handles(): string[];
    registerDrive(drive: ITweenDriveDefinition): TTweenUnregister;
    registerScope(resolver: ITweenScopeResolver): TTweenUnregister;
    registerStepKind(kind: ITweenStepKind): TTweenUnregister;
    registerRecipe(recipe: ITweenRecipe): TTweenUnregister;
    /** The interpolation surface. Absent = core computes every value. */
    registerRealizer(realizer: ITweenRealizer): TTweenUnregister;
    /** Declare a cue name this owner handles. Declaration ONLY — it filters nothing and
     *  delivers nothing; {@link ITweenEngine.subscribeCue} is the one that does both. */
    registerCueName(registration: ITweenCueRegistration): TTweenUnregister;
    /** Who listens to a cue name — the traceability the registry exists for. */
    cueSubscribers(name: string): ITweenCueRegistration[];
    /**
     * Subscribe to a cue name WITH the registration's phase mask applied.
     *
     * The door to prefer. `onCue` is the raw firehose: every name, every pass, to everybody,
     * because the engine reports and refuses to guess which reaction is safe. That leaves an
     * unguarded subscriber replaying an impact for a fireball that landed before it joined —
     * `phases` exists precisely to say "not that pass", and this is where saying it has an
     * effect. Also registers the name, so `cueSubscribers` still answers "who listens?".
     *
     * `registration.name` of `''` means every name, for the log-shaped subscribers that
     * genuinely want the lot but still care which pass produced it.
     */
    subscribeCue(registration: ITweenCueRegistration, handler: TTweenCueHandler): TTweenUnregister;
    /**
     * The phase mask a REACTION wants: `LiveForward` alone.
     *
     * Anything with a side effect the player can hear, feel or be charged for — a sound, a
     * haptic, a damage number — belongs here, because a scrub, a rewind and a late joiner's
     * catch-up must not re-fire it.
     *
     * A named value rather than a constant the caller composes, so a surface that may not
     * value-import core enums (the front) can still express the intent by handing this
     * straight back to {@link ITweenEngine.subscribeCue}.
     */
    readonly cuePhasesReaction: ETweenCuePhaseFlags;
    /**
     * The phase mask a DISPLAY wants: `LiveForward | CatchUp | Scrubbing`.
     *
     * Anything that must show the state the timeline is actually in wherever the playhead
     * lands — a subtitle, an on-screen log, a debug readout. Idempotent by construction, so
     * seeing a pass twice costs nothing. `Reversing` is left out: a display that reacts to a
     * rewind by re-announcing the beat reads as a stutter.
     */
    readonly cuePhasesDisplay: ETweenCuePhaseFlags;
    readonly onCue: ITweenEvent<ITweenCueEvent>;
}
/** Emits an `ITweenCueEvent` named by `ITweenPayload.ref`. Built in, because a cue is
 *  a timeline primitive rather than any one consumer's verb. */
export declare const TWEEN_STEP_KIND_CUE: string;
/** Dead time; occupies duration and does nothing. */
export declare const TWEEN_STEP_KIND_INTERVAL: string;
/** A builder callback. Never serialised; forces `LocalOnly` on the spec. */
export declare const TWEEN_STEP_KIND_CALLBACK: string;
/** Plays `ITweenPayload.sequences` — how sequences nest with no special case. */
export declare const TWEEN_STEP_KIND_SEQUENCE: string;
/** A holding pause — COMPILE-TIME GEOMETRY, never a runtime wait. The hold's position
 *  resolves normally; its EFFECTIVE time becomes the latest end among earlier-starting
 *  bounded steps that do not carry `ExcludeFromHoldingPauses`, and every step placed
 *  after it shifts by the difference (`compile/layout.ts`). Unbounded steps never gate
 *  a hold, so an ambient loop cannot park a barrier forever. */
export declare const TWEEN_STEP_KIND_HOLD: string;
/** Every channel inert. */
export declare const TWEEN_VALUE_ZERO: ITweenValue;
/** The ungated window. */
export declare const TWEEN_RANGE_ZERO: ITweenRangeF;
/** The identity remap — a 0→1 curve read as 0→1. */
export declare const TWEEN_RANGE_UNIT: ITweenRangeF;
export declare const TWEEN_CURVE_LINEAR: ITweenCurve;
/** Attack, sustain, decay — the shake envelope every consumer starts from. */
export declare const TWEEN_CURVE_SHAKE_ENVELOPE: ITweenCurve;
export declare const TWEEN_SPRING_CLAMP_OPEN: ITweenSpringClamp;
export declare const TWEEN_SPRING_DEFAULTS: ITweenSpring;
export declare const TWEEN_SHAKE_DEFAULTS: ITweenShake;
/** Fixed substep every incremental drive integrates on — the grid a drive divides
 *  `ITweenDriveSample.elapsedMs` by to count the substeps behind the cursor. 1/60 s, so
 *  30 and 144 fps integrate identically by construction. */
export declare const TWEEN_DRIVE_STEP_MS: number;
/** The zero scratch — what every occurrence's drive state starts from. */
export declare const TWEEN_DRIVE_STATE_ZERO: ITweenDriveState;
/** A drive that snaps. The base every other drive is spread from. */
export declare const TWEEN_DRIVE_INSTANT: ITweenDrive;
/** The play's own subject, its default property. */
export declare const TWEEN_BINDING_SUBJECT: ITweenBinding;
/** Fires once, immediately, always, at any intensity. */
export declare const TWEEN_STEP_TIMING_DEFAULTS: ITweenStepTiming;
/** Append at the cursor. */
export declare const TWEEN_POSITION_SEQUENTIAL: ITweenPosition;
export declare const TWEEN_PAYLOAD_EMPTY: ITweenPayload;
/** An enabled, instant, appended value tween on the subject. */
export declare const TWEEN_STEP_DEFAULTS: ITweenStepSpec;
export declare const TWEEN_SEQUENCE_DEFAULTS: ITweenSequenceSpec;
/** Full intensity, authored timing, from the top. */
export declare const TWEEN_CONTEXT_DEFAULTS: ITweenContext;
/** A one-shot, enabled, unscaled-tempo sequence opened on the Scaled clock. */
export declare const TWEEN_SEQUENCE_OPTIONS_DEFAULTS: ITweenSequenceOptions;
