export { ETweenContextFlags, ETweenCuePhase, ETweenCuePhaseFlags, ETweenDirectionCondition, ETweenDrive, ETweenEase, ETweenLoopMode, ETweenPlayDirection, ETweenPlaybackFlags, ETweenPositionMode, ETweenRealizerFlags, ETweenSequenceFlags, ETweenServiceFlags, ETweenShakeFlags, ETweenSpringClampFlags, ETweenSpringMove, ETweenStepFlags, ETweenStepKindFlags, ETweenValueChannelFlags, ETweenValueMode, TWEEN_BINDING_SUBJECT, TWEEN_CONTEXT_DEFAULTS, TWEEN_CURVE_LINEAR, TWEEN_CURVE_SHAKE_ENVELOPE, TWEEN_DRIVE_INSTANT, TWEEN_DRIVE_STATE_ZERO, TWEEN_DRIVE_STEP_MS, TWEEN_PAYLOAD_EMPTY, TWEEN_POSITION_SEQUENTIAL, TWEEN_RANGE_UNIT, TWEEN_RANGE_ZERO, TWEEN_SEQUENCE_DEFAULTS, TWEEN_SEQUENCE_OPTIONS_DEFAULTS, TWEEN_SHAKE_DEFAULTS, TWEEN_SPRING_CLAMP_OPEN, TWEEN_SPRING_DEFAULTS, TWEEN_STEP_DEFAULTS, TWEEN_STEP_KIND_CALLBACK, TWEEN_STEP_KIND_CUE, TWEEN_STEP_KIND_HOLD, TWEEN_STEP_KIND_INTERVAL, TWEEN_STEP_KIND_SEQUENCE, TWEEN_STEP_TIMING_DEFAULTS, TWEEN_VALUE_ZERO, } from './types/index.js';
export { ETweenTraceKind, TWEEN_TRACE_EMPTY, TWEEN_TRACE_ENTRY_EMPTY, TWEEN_TRACE_PRECISION } from './types/trace.js';
// The shaping math, exported because a consumer that only wants a curve should not have to
// stand up a playback to get one — Feels' authoring UI and the front's own easing helpers
// are both readers of exactly this and nothing else.
export { curveAt, curveShape, keysAt } from './math/curve.js';
export { easeAt } from './math/ease.js';
// The five built-in drive ids, so a domain can deliberately replace one, and Feel's tuned
// authored defaults to spread from.
export { TWEEN_DRIVE_ID_CONSTANT } from './drives/constant.js';
export { TWEEN_DRIVE_ID_CURVE } from './drives/curve.js';
export { TWEEN_CURVE_OUT_QUADRATIC, TWEEN_DRIVE_CONSTANT_DEFAULTS, TWEEN_DRIVE_CURVE_DEFAULTS, TWEEN_DRIVE_DEFAULT_DURATION_MS, TWEEN_DRIVE_SHAKE_DEFAULTS, TWEEN_DRIVE_SPRING_DEFAULTS, TWEEN_RANGE_RANDOM_DURATION, TWEEN_RANGE_RANDOM_OUTPUT, TWEEN_SHAKE_TUNED, } from './drives/defaults.js';
export { TWEEN_DRIVE_ID_INSTANT } from './drives/instant.js';
export { TWEEN_DRIVE_ID_SHAKE } from './drives/shake.js';
export { TWEEN_DRIVE_ID_SPRING, TWEEN_SPRING_MAX_SUBSTEPS } from './drives/spring.js';
export { TweenEngine, TWEEN_PLAYBACK_NULL } from './engine.js';
export { compilePass, isDeterministic } from './compile/index.js';
export { ETweenTimeDomain } from './ports.js';
