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
import { ETweenTimeDomain } from '../ports.js';
// Sequence and step flags
export var ETweenLoopMode;
(function (ETweenLoopMode) {
    /** Snap back to the start and play forward again. */
    ETweenLoopMode[ETweenLoopMode["Restart"] = 0] = "Restart";
    /** Alternate forward and backward each pass. */
    ETweenLoopMode[ETweenLoopMode["PingPong"] = 1] = "PingPong";
    /** Keep the accumulated offset — a bob that drifts rather than resets. */
    ETweenLoopMode[ETweenLoopMode["Continue"] = 2] = "Continue";
})(ETweenLoopMode || (ETweenLoopMode = {}));
export var ETweenSequenceFlags;
(function (ETweenSequenceFlags) {
    ETweenSequenceFlags[ETweenSequenceFlags["None"] = 0] = "None";
    // lifecycle 0-9
    ETweenSequenceFlags[ETweenSequenceFlags["Enabled"] = 1] = "Enabled";
    /** **DECLARED, AND READ BY NOTHING TODAY.** It was written for Feels' entry loader to
     *  start flagged sequences when their owner attaches; F3a has now shipped and does not
     *  consume it — `FeelsService` starts a sequence when a caller PUSHES a layer, never
     *  because a spec asked to be started. `play()` itself never reads it either, by design:
     *  an explicit play always plays. Left in place because the bit is authored data with a
     *  stable meaning; named as inert here so the next reader does not assume a loader. */
    ETweenSequenceFlags[ETweenSequenceFlags["AutoPlay"] = 2] = "AutoPlay";
    /** Restore every touched value on kill. */
    ETweenSequenceFlags[ETweenSequenceFlags["RestoreOnKill"] = 4] = "RestoreOnKill";
    /** A new play may begin while one runs. */
    ETweenSequenceFlags[ETweenSequenceFlags["Reentrant"] = 8] = "Reentrant";
    // domain 10-29
    /** Flip direction each time the sequence completes. */
    ETweenSequenceFlags[ETweenSequenceFlags["AutoFlipDirection"] = 1024] = "AutoFlipDirection";
    /** Never replicated; a realizer may interpolate it locally. The anime adapter
     *  refuses any sequence WITHOUT this flag, in code rather than by convention. */
    ETweenSequenceFlags[ETweenSequenceFlags["LocalOnly"] = 2048] = "LocalOnly";
    /** Denormalised cache of "some step declares NotIdempotent". Recomputed on build;
     *  the player reads it to know a scrub needs the slow path. */
    ETweenSequenceFlags[ETweenSequenceFlags["HasIrreversibleSteps"] = 4096] = "HasIrreversibleSteps";
    // runtime 30
    ETweenSequenceFlags[ETweenSequenceFlags["IsDirty"] = 1073741824] = "IsDirty";
})(ETweenSequenceFlags || (ETweenSequenceFlags = {}));
export var ETweenPositionMode;
(function (ETweenPositionMode) {
    /** After everything so far (append). */
    ETweenPositionMode[ETweenPositionMode["Sequential"] = 0] = "Sequential";
    /** Alongside the previous step (join). */
    ETweenPositionMode[ETweenPositionMode["WithPrevious"] = 1] = "WithPrevious";
    /** At an absolute time. */
    ETweenPositionMode[ETweenPositionMode["Absolute"] = 2] = "Absolute";
    /** Relative to a named label. */
    ETweenPositionMode[ETweenPositionMode["RelativeToLabel"] = 3] = "RelativeToLabel";
})(ETweenPositionMode || (ETweenPositionMode = {}));
/** Which playback directions a step is allowed to fire in. */
export var ETweenDirectionCondition;
(function (ETweenDirectionCondition) {
    ETweenDirectionCondition[ETweenDirectionCondition["Always"] = 0] = "Always";
    ETweenDirectionCondition[ETweenDirectionCondition["ForwardOnly"] = 1] = "ForwardOnly";
    ETweenDirectionCondition[ETweenDirectionCondition["BackwardOnly"] = 2] = "BackwardOnly";
})(ETweenDirectionCondition || (ETweenDirectionCondition = {}));
/** Which way the step itself runs once it fires. */
export var ETweenPlayDirection;
(function (ETweenPlayDirection) {
    ETweenPlayDirection[ETweenPlayDirection["FollowSequence"] = 0] = "FollowSequence";
    ETweenPlayDirection[ETweenPlayDirection["OppositeSequence"] = 1] = "OppositeSequence";
    ETweenPlayDirection[ETweenPlayDirection["AlwaysNormal"] = 2] = "AlwaysNormal";
    ETweenPlayDirection[ETweenPlayDirection["AlwaysRewind"] = 3] = "AlwaysRewind";
})(ETweenPlayDirection || (ETweenPlayDirection = {}));
export var ETweenStepFlags;
(function (ETweenStepFlags) {
    ETweenStepFlags[ETweenStepFlags["None"] = 0] = "None";
    ETweenStepFlags[ETweenStepFlags["Enabled"] = 1] = "Enabled";
    /** Add to the current value instead of replacing it. */
    ETweenStepFlags[ETweenStepFlags["Relative"] = 2] = "Relative";
    /** Stack rather than restart on re-play. */
    ETweenStepFlags[ETweenStepFlags["Additive"] = 4] = "Additive";
    /** Ignore the play's intensity — a step that must land at full strength. */
    ETweenStepFlags[ETweenStepFlags["ConstantIntensity"] = 8] = "ConstantIntensity";
    /** A hold barrier (`TWEEN_STEP_KIND_HOLD`) releases without waiting on this step. */
    ETweenStepFlags[ETweenStepFlags["ExcludeFromHoldingPauses"] = 16] = "ExcludeFromHoldingPauses";
    ETweenStepFlags[ETweenStepFlags["ExcludeFromDuration"] = 32] = "ExcludeFromDuration";
    ETweenStepFlags[ETweenStepFlags["SurvivesKill"] = 64] = "SurvivesKill";
    ETweenStepFlags[ETweenStepFlags["RestoreOnEnd"] = 128] = "RestoreOnEnd";
    ETweenStepFlags[ETweenStepFlags["RandomizeOutput"] = 1024] = "RandomizeOutput";
    ETweenStepFlags[ETweenStepFlags["RandomizeDuration"] = 2048] = "RandomizeDuration";
    /** Side-effecting and NOT safe to re-run. The player skips it while scrubbing and
     *  fires it only on live forward playback — the engine cannot detect this itself,
     *  so an author who omits it gets a duplicate side effect on every seek. */
    ETweenStepFlags[ETweenStepFlags["NotIdempotent"] = 4096] = "NotIdempotent";
    ETweenStepFlags[ETweenStepFlags["IsDirty"] = 1073741824] = "IsDirty";
})(ETweenStepFlags || (ETweenStepFlags = {}));
// Drive flags
export var ETweenDrive;
(function (ETweenDrive) {
    ETweenDrive[ETweenDrive["Instant"] = 0] = "Instant";
    ETweenDrive[ETweenDrive["Constant"] = 1] = "Constant";
    ETweenDrive[ETweenDrive["Curve"] = 2] = "Curve";
    ETweenDrive[ETweenDrive["Spring"] = 3] = "Spring";
    ETweenDrive[ETweenDrive["Shake"] = 4] = "Shake";
})(ETweenDrive || (ETweenDrive = {}));
/** Animate a shape, snap, or drive toward a value from wherever it currently sits. */
export var ETweenValueMode;
(function (ETweenValueMode) {
    ETweenValueMode[ETweenValueMode["OverTime"] = 0] = "OverTime";
    ETweenValueMode[ETweenValueMode["Instant"] = 1] = "Instant";
    ETweenValueMode[ETweenValueMode["ToDestination"] = 2] = "ToDestination";
})(ETweenValueMode || (ETweenValueMode = {}));
/**
 * Feel's full easing table: `Linear`, `AntiLinear`, `AlmostIdentity`, plus in/out/inOut
 * for ten families — 33 shapes, then `Custom` for authored keyframes.
 *
 * (The plan says "32 values, plus Custom"; the real count is 33 + Custom = 34. The
 * table is the schema, so the number in prose is what was wrong.)
 */
export var ETweenEase;
(function (ETweenEase) {
    ETweenEase[ETweenEase["Linear"] = 0] = "Linear";
    /** Linear read backwards — 1 → 0 over the same window. */
    ETweenEase[ETweenEase["AntiLinear"] = 1] = "AntiLinear";
    /** Almost the identity, with the corners rounded. Feel's `AlmostIdentity`. */
    ETweenEase[ETweenEase["AlmostIdentity"] = 2] = "AlmostIdentity";
    ETweenEase[ETweenEase["InQuadratic"] = 3] = "InQuadratic";
    ETweenEase[ETweenEase["OutQuadratic"] = 4] = "OutQuadratic";
    ETweenEase[ETweenEase["InOutQuadratic"] = 5] = "InOutQuadratic";
    ETweenEase[ETweenEase["InCubic"] = 6] = "InCubic";
    ETweenEase[ETweenEase["OutCubic"] = 7] = "OutCubic";
    ETweenEase[ETweenEase["InOutCubic"] = 8] = "InOutCubic";
    ETweenEase[ETweenEase["InQuartic"] = 9] = "InQuartic";
    ETweenEase[ETweenEase["OutQuartic"] = 10] = "OutQuartic";
    ETweenEase[ETweenEase["InOutQuartic"] = 11] = "InOutQuartic";
    ETweenEase[ETweenEase["InQuintic"] = 12] = "InQuintic";
    ETweenEase[ETweenEase["OutQuintic"] = 13] = "OutQuintic";
    ETweenEase[ETweenEase["InOutQuintic"] = 14] = "InOutQuintic";
    ETweenEase[ETweenEase["InSinusoidal"] = 15] = "InSinusoidal";
    ETweenEase[ETweenEase["OutSinusoidal"] = 16] = "OutSinusoidal";
    ETweenEase[ETweenEase["InOutSinusoidal"] = 17] = "InOutSinusoidal";
    ETweenEase[ETweenEase["InExponential"] = 18] = "InExponential";
    ETweenEase[ETweenEase["OutExponential"] = 19] = "OutExponential";
    ETweenEase[ETweenEase["InOutExponential"] = 20] = "InOutExponential";
    ETweenEase[ETweenEase["InCircular"] = 21] = "InCircular";
    ETweenEase[ETweenEase["OutCircular"] = 22] = "OutCircular";
    ETweenEase[ETweenEase["InOutCircular"] = 23] = "InOutCircular";
    ETweenEase[ETweenEase["InBounce"] = 24] = "InBounce";
    ETweenEase[ETweenEase["OutBounce"] = 25] = "OutBounce";
    ETweenEase[ETweenEase["InOutBounce"] = 26] = "InOutBounce";
    ETweenEase[ETweenEase["InElastic"] = 27] = "InElastic";
    ETweenEase[ETweenEase["OutElastic"] = 28] = "OutElastic";
    ETweenEase[ETweenEase["InOutElastic"] = 29] = "InOutElastic";
    ETweenEase[ETweenEase["InOverhead"] = 30] = "InOverhead";
    ETweenEase[ETweenEase["OutOverhead"] = 31] = "OutOverhead";
    ETweenEase[ETweenEase["InOutOverhead"] = 32] = "InOutOverhead";
    /** Evaluate `ITweenCurve.keys` instead of a built-in shape. */
    ETweenEase[ETweenEase["Custom"] = 33] = "Custom";
})(ETweenEase || (ETweenEase = {}));
/** How a spring is retargeted. Retargeting mid-flight is the point of a spring. */
export var ETweenSpringMove;
(function (ETweenSpringMove) {
    ETweenSpringMove[ETweenSpringMove["To"] = 0] = "To";
    ETweenSpringMove[ETweenSpringMove["Additive"] = 1] = "Additive";
    ETweenSpringMove[ETweenSpringMove["Subtractive"] = 2] = "Subtractive";
    ETweenSpringMove[ETweenSpringMove["Random"] = 3] = "Random";
    ETweenSpringMove[ETweenSpringMove["Bump"] = 4] = "Bump";
    ETweenSpringMove[ETweenSpringMove["BumpRandom"] = 5] = "BumpRandom";
    ETweenSpringMove[ETweenSpringMove["Instant"] = 6] = "Instant";
    /** Jump to the resting target and stop integrating. */
    ETweenSpringMove[ETweenSpringMove["Finish"] = 7] = "Finish";
})(ETweenSpringMove || (ETweenSpringMove = {}));
export var ETweenSpringClampFlags;
(function (ETweenSpringClampFlags) {
    ETweenSpringClampFlags[ETweenSpringClampFlags["None"] = 0] = "None";
    ETweenSpringClampFlags[ETweenSpringClampFlags["ClampMin"] = 1] = "ClampMin";
    ETweenSpringClampFlags[ETweenSpringClampFlags["ClampMax"] = 2] = "ClampMax";
    /** Reflect off the bound (`|x - min| + min`) rather than sticking to it. This is
     *  what makes squash-and-stretch read as impact instead of a clipped curve. */
    ETweenSpringClampFlags[ETweenSpringClampFlags["BounceMin"] = 4] = "BounceMin";
    ETweenSpringClampFlags[ETweenSpringClampFlags["BounceMax"] = 8] = "BounceMax";
    /** Take the bound from the binding's value when the step began. */
    ETweenSpringClampFlags[ETweenSpringClampFlags["MinIsInitial"] = 16] = "MinIsInitial";
    ETweenSpringClampFlags[ETweenSpringClampFlags["MaxIsInitial"] = 32] = "MaxIsInitial";
})(ETweenSpringClampFlags || (ETweenSpringClampFlags = {}));
export var ETweenShakeFlags;
(function (ETweenShakeFlags) {
    ETweenShakeFlags[ETweenShakeFlags["None"] = 0] = "None";
    /** Runs until stopped; ignores the drive duration. */
    ETweenShakeFlags[ETweenShakeFlags["Permanent"] = 1] = "Permanent";
    /** A new shake on the same binding may cut this one short. */
    ETweenShakeFlags[ETweenShakeFlags["Interruptible"] = 2] = "Interruptible";
    /** Pick a direction between `direction` and `altDirection` once, at build. */
    ETweenShakeFlags[ETweenShakeFlags["RandomizeDirection"] = 4] = "RandomizeDirection";
    /** Re-pick that direction on every play. */
    ETweenShakeFlags[ETweenShakeFlags["RandomizeDirectionPerPlay"] = 8] = "RandomizeDirectionPerPlay";
    /** Add per-axis noise between `noiseMin` and `noiseMax`. */
    ETweenShakeFlags[ETweenShakeFlags["AddDirectionalNoise"] = 16] = "AddDirectionalNoise";
})(ETweenShakeFlags || (ETweenShakeFlags = {}));
/** Which channels of an `ITweenValue` carry meaning. Inert channels hold zero. */
export var ETweenValueChannelFlags;
(function (ETweenValueChannelFlags) {
    ETweenValueChannelFlags[ETweenValueChannelFlags["None"] = 0] = "None";
    ETweenValueChannelFlags[ETweenValueChannelFlags["Scalar"] = 1] = "Scalar";
    ETweenValueChannelFlags[ETweenValueChannelFlags["Vector"] = 2] = "Vector";
    ETweenValueChannelFlags[ETweenValueChannelFlags["Color"] = 4] = "Color";
})(ETweenValueChannelFlags || (ETweenValueChannelFlags = {}));
// Cue flags
/** Which pass produced a cue. The engine reports; the subscriber decides. */
export var ETweenCuePhase;
(function (ETweenCuePhase) {
    /** Live, forward, first pass — the normal case. */
    ETweenCuePhase[ETweenCuePhase["LiveForward"] = 0] = "LiveForward";
    /** Produced while `seek()` traversed past it. */
    ETweenCuePhase[ETweenCuePhase["Scrubbing"] = 1] = "Scrubbing";
    /** A late joiner catching up to the current phase. */
    ETweenCuePhase[ETweenCuePhase["CatchUp"] = 2] = "CatchUp";
    /** Produced during `reverse()`. */
    ETweenCuePhase[ETweenCuePhase["Reversing"] = 3] = "Reversing";
})(ETweenCuePhase || (ETweenCuePhase = {}));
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
export var ETweenCuePhaseFlags;
(function (ETweenCuePhaseFlags) {
    ETweenCuePhaseFlags[ETweenCuePhaseFlags["None"] = 0] = "None";
    ETweenCuePhaseFlags[ETweenCuePhaseFlags["LiveForward"] = 1] = "LiveForward";
    ETweenCuePhaseFlags[ETweenCuePhaseFlags["Scrubbing"] = 2] = "Scrubbing";
    ETweenCuePhaseFlags[ETweenCuePhaseFlags["CatchUp"] = 4] = "CatchUp";
    ETweenCuePhaseFlags[ETweenCuePhaseFlags["Reversing"] = 8] = "Reversing";
})(ETweenCuePhaseFlags || (ETweenCuePhaseFlags = {}));
// Runtime flags
/** Live playback state. A flag set rather than four booleans, and rather than a
 *  single state enum, because Paused-while-Reversing is a real combination. */
export var ETweenPlaybackFlags;
(function (ETweenPlaybackFlags) {
    ETweenPlaybackFlags[ETweenPlaybackFlags["None"] = 0] = "None";
    // lifecycle 0-9
    ETweenPlaybackFlags[ETweenPlaybackFlags["Playing"] = 1] = "Playing";
    ETweenPlaybackFlags[ETweenPlaybackFlags["Paused"] = 2] = "Paused";
    ETweenPlaybackFlags[ETweenPlaybackFlags["Completed"] = 4] = "Completed";
    ETweenPlaybackFlags[ETweenPlaybackFlags["Killed"] = 8] = "Killed";
    // domain 10-29
    ETweenPlaybackFlags[ETweenPlaybackFlags["Reversing"] = 1024] = "Reversing";
    ETweenPlaybackFlags[ETweenPlaybackFlags["Scrubbing"] = 2048] = "Scrubbing";
    /** RESERVED for a future runtime-gated kind. The shipped holding pause
     *  (`TWEEN_STEP_KIND_HOLD`) is compile-time geometry — the player never waits at a
     *  barrier, so nothing sets this yet. */
    ETweenPlaybackFlags[ETweenPlaybackFlags["Holding"] = 4096] = "Holding";
})(ETweenPlaybackFlags || (ETweenPlaybackFlags = {}));
/** What a registered step kind tells the player about itself. */
export var ETweenStepKindFlags;
(function (ETweenStepKindFlags) {
    ETweenStepKindFlags[ETweenStepKindFlags["None"] = 0] = "None";
    /** Causes a side effect; skipped while scrubbing or reversing. */
    ETweenStepKindFlags[ETweenStepKindFlags["NotIdempotent"] = 1] = "NotIdempotent";
    /** Refuses a step whose binding is empty. */
    ETweenStepKindFlags[ETweenStepKindFlags["RequiresBinding"] = 2] = "RequiresBinding";
    /** Reads `ITweenStepSpec.payload`; an empty payload is an authoring error. */
    ETweenStepKindFlags[ETweenStepKindFlags["RequiresPayload"] = 4] = "RequiresPayload";
    /** May contain nested sequences — a built sequence is itself a step kind. */
    ETweenStepKindFlags[ETweenStepKindFlags["Nestable"] = 8] = "Nestable";
})(ETweenStepKindFlags || (ETweenStepKindFlags = {}));
export var ETweenRealizerFlags;
(function (ETweenRealizerFlags) {
    ETweenRealizerFlags[ETweenRealizerFlags["None"] = 0] = "None";
    /** The realizer runs its own interpolation loop (the anime adapter). It must
     *  refuse any sequence without `LocalOnly`, or determinism is silently lost. */
    ETweenRealizerFlags[ETweenRealizerFlags["OwnsInterpolation"] = 1] = "OwnsInterpolation";
    /** **INERT.** Advertised by a realizer, read by nobody: the engine seeks by recomputing
     *  from the timeline (`seek` is closed-form), so it never asks whether a realizer could
     *  have done it instead. Declared for the adapter that will need to answer. */
    ETweenRealizerFlags[ETweenRealizerFlags["SupportsSeek"] = 2] = "SupportsSeek";
    /** **INERT**, for the same reason — reversing is a sign on the clock, not a request the
     *  realizer is consulted about. */
    ETweenRealizerFlags[ETweenRealizerFlags["SupportsReverse"] = 4] = "SupportsReverse";
})(ETweenRealizerFlags || (ETweenRealizerFlags = {}));
export var ETweenServiceFlags;
(function (ETweenServiceFlags) {
    ETweenServiceFlags[ETweenServiceFlags["None"] = 0] = "None";
    /** A realizer is attached; without one core still computes every value. */
    ETweenServiceFlags[ETweenServiceFlags["RealizerAttached"] = 1] = "RealizerAttached";
    /** Record the value trace of every play — golden tests, never production. */
    ETweenServiceFlags[ETweenServiceFlags["Tracing"] = 4] = "Tracing";
    /** Every playback is held; the clock still advances. */
    ETweenServiceFlags[ETweenServiceFlags["Suspended"] = 8] = "Suspended";
})(ETweenServiceFlags || (ETweenServiceFlags = {}));
/** Per-play overrides. Kept off the spec so one authored sequence serves every caller. */
export var ETweenContextFlags;
(function (ETweenContextFlags) {
    ETweenContextFlags[ETweenContextFlags["None"] = 0] = "None";
    /** Emit no cues for this play. */
    ETweenContextFlags[ETweenContextFlags["SuppressCues"] = 1] = "SuppressCues";
    /** Restore every touched value when the play ends, not only on kill. */
    ETweenContextFlags[ETweenContextFlags["RestoreOnEnd"] = 4] = "RestoreOnEnd";
    /** Force `LocalOnly` on this play even when the spec is replicable. */
    ETweenContextFlags[ETweenContextFlags["LocalOnly"] = 8] = "LocalOnly";
})(ETweenContextFlags || (ETweenContextFlags = {}));
// Reserved step-kind ids
/** Emits an `ITweenCueEvent` named by `ITweenPayload.ref`. Built in, because a cue is
 *  a timeline primitive rather than any one consumer's verb. */
export const TWEEN_STEP_KIND_CUE = 'tween:cue';
/** Dead time; occupies duration and does nothing. */
export const TWEEN_STEP_KIND_INTERVAL = 'tween:interval';
/** A builder callback. Never serialised; forces `LocalOnly` on the spec. */
export const TWEEN_STEP_KIND_CALLBACK = 'tween:callback';
/** Plays `ITweenPayload.sequences` — how sequences nest with no special case. */
export const TWEEN_STEP_KIND_SEQUENCE = 'tween:sequence';
/** A holding pause — COMPILE-TIME GEOMETRY, never a runtime wait. The hold's position
 *  resolves normally; its EFFECTIVE time becomes the latest end among earlier-starting
 *  bounded steps that do not carry `ExcludeFromHoldingPauses`, and every step placed
 *  after it shifts by the difference (`compile/layout.ts`). Unbounded steps never gate
 *  a hold, so an ambient loop cannot park a barrier forever. */
export const TWEEN_STEP_KIND_HOLD = 'tween:hold';
// Inert defaults
//
// No field is optional, so every fat struct needs a spread-and-override base. These
// are the authored zero of each shape — declared in dependency order.
/** Every channel inert. */
export const TWEEN_VALUE_ZERO = {
    channels: ETweenValueChannelFlags.None,
    scalar: 0,
    vector: { x: 0, y: 0, z: 0 },
    color: { r: 0, g: 0, b: 0, a: 0 },
};
/** The ungated window. */
export const TWEEN_RANGE_ZERO = { min: 0, max: 0 };
/** The identity remap — a 0→1 curve read as 0→1. */
export const TWEEN_RANGE_UNIT = { min: 0, max: 1 };
export const TWEEN_CURVE_LINEAR = {
    ease: ETweenEase.Linear,
    keys: [],
    remap: TWEEN_RANGE_UNIT,
};
/** Attack, sustain, decay — the shake envelope every consumer starts from. */
export const TWEEN_CURVE_SHAKE_ENVELOPE = {
    ease: ETweenEase.Custom,
    keys: [
        { time: 0, value: 0, inTangent: 0, outTangent: 0 },
        { time: 0.3, value: 1, inTangent: 0, outTangent: 0 },
        { time: 1, value: 0, inTangent: 0, outTangent: 0 },
    ],
    remap: TWEEN_RANGE_UNIT,
};
export const TWEEN_SPRING_CLAMP_OPEN = {
    flags: ETweenSpringClampFlags.None,
    min: 0,
    max: 0,
};
export const TWEEN_SPRING_DEFAULTS = {
    damping: 0.4,
    frequency: 6,
    clamp: TWEEN_SPRING_CLAMP_OPEN,
};
export const TWEEN_SHAKE_DEFAULTS = {
    speed: 1,
    amplitude: 1,
    direction: { x: 0, y: 1, z: 0 },
    altDirection: { x: 0, y: -1, z: 0 },
    noiseMin: { x: -1, y: -1, z: -1 },
    noiseMax: { x: 1, y: 1, z: 1 },
    phaseOffset: 0,
    envelope: TWEEN_CURVE_SHAKE_ENVELOPE,
    flags: ETweenShakeFlags.None,
};
/** Fixed substep every incremental drive integrates on — the grid a drive divides
 *  `ITweenDriveSample.elapsedMs` by to count the substeps behind the cursor. 1/60 s, so
 *  30 and 144 fps integrate identically by construction. */
export const TWEEN_DRIVE_STEP_MS = 1000 / 60;
/** The zero scratch — what every occurrence's drive state starts from. */
export const TWEEN_DRIVE_STATE_ZERO = {
    velocity: 0,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    phase: 0,
    settled: 0,
};
/** A drive that snaps. The base every other drive is spread from. */
export const TWEEN_DRIVE_INSTANT = {
    kind: ETweenDrive.Instant,
    driveId: '',
    valueMode: ETweenValueMode.Instant,
    durationMs: 0,
    from: TWEEN_VALUE_ZERO,
    to: TWEEN_VALUE_ZERO,
    curve: TWEEN_CURVE_LINEAR,
    spring: TWEEN_SPRING_DEFAULTS,
    springMove: ETweenSpringMove.To,
    shake: TWEEN_SHAKE_DEFAULTS,
    randomAmplitude: TWEEN_RANGE_ZERO,
};
/** The play's own subject, its default property. */
export const TWEEN_BINDING_SUBJECT = {
    scopeId: '',
    selector: '',
    property: '',
};
/** Fires once, immediately, always, at any intensity. */
export const TWEEN_STEP_TIMING_DEFAULTS = {
    delayMs: 0,
    cooldownMs: 0,
    repeats: 0,
    repeatGapMs: 0,
    maxPlays: 0,
    directionCondition: ETweenDirectionCondition.Always,
    playDirection: ETweenPlayDirection.FollowSequence,
    intensityGate: TWEEN_RANGE_ZERO,
    randomDurationScale: TWEEN_RANGE_ZERO,
    chance: 100,
    domain: ETweenTimeDomain.Scaled,
};
/** Append at the cursor. */
export const TWEEN_POSITION_SEQUENTIAL = {
    mode: ETweenPositionMode.Sequential,
    offsetMs: 0,
    label: '',
};
export const TWEEN_PAYLOAD_EMPTY = {
    ref: '',
    numbers: [],
    texts: [],
    value: TWEEN_VALUE_ZERO,
    sequences: [],
};
/** An enabled, instant, appended value tween on the subject. */
export const TWEEN_STEP_DEFAULTS = {
    id: '',
    kindId: '',
    binding: TWEEN_BINDING_SUBJECT,
    drive: TWEEN_DRIVE_INSTANT,
    timing: TWEEN_STEP_TIMING_DEFAULTS,
    at: TWEEN_POSITION_SEQUENTIAL,
    payload: TWEEN_PAYLOAD_EMPTY,
    flags: ETweenStepFlags.Enabled,
};
export const TWEEN_SEQUENCE_DEFAULTS = {
    id: '',
    steps: [],
    labels: [],
    durationMs: 0,
    durationScale: 1,
    loops: 0,
    loopMode: ETweenLoopMode.Restart,
    domain: ETweenTimeDomain.Scaled,
    seedLabel: '',
    flags: ETweenSequenceFlags.Enabled,
};
/** Full intensity, authored timing, from the top. */
export const TWEEN_CONTEXT_DEFAULTS = {
    subject: '',
    intensity: 1,
    domain: ETweenTimeDomain.Scaled,
    seedLabel: '',
    startAtMs: 0,
    flags: ETweenContextFlags.None,
};
/** A one-shot, enabled, unscaled-tempo sequence opened on the Scaled clock. */
export const TWEEN_SEQUENCE_OPTIONS_DEFAULTS = {
    id: '',
    durationScale: 1,
    loops: 0,
    loopMode: ETweenLoopMode.Restart,
    domain: ETweenTimeDomain.Scaled,
    seedLabel: '',
    flags: ETweenSequenceFlags.Enabled,
};
