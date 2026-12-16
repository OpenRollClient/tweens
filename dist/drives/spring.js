/**
 * The Spring drive — REACTIVE motion. Interruptible, no fixed landing, retargetable.
 *
 * Semi-implicit Euler on the damped harmonic oscillator, exactly as the plan states it:
 *
 *     ω = 2π · frequency
 *     a = −ω²·(x − target) − 2·damping·ω·v
 *     v += Δ·a
 *     x += Δ·v
 *
 * with `Δ` FIXED at `TWEEN_DRIVE_STEP_MS` (1/60 s). Integrating this equation at a variable
 * step makes stiffness drift with framerate — the same spring reads snappy at 144 Hz and
 * mushy at 30 — which is the entire reason `orc.time` owns a substep accumulator and the
 * player names one per (play, step), remainder carried, released on kill.
 *
 * THE SUBSTEP COUNT IS DERIVED FROM `elapsedMs`, NOT ACCUMULATED. `n = ⌊elapsed / Δ⌋`, and
 * the integration is replayed from the occurrence's start on every sample. That is not a
 * shortcut, it is the requirement:
 *
 *   - `ITweenDriveState` carries velocity but NO POSITION, so a drive cannot legally carry
 *     `x` between samples (reported as a contract gap). The only other place `x` could come
 *     from is `sample.current` — the live binding — and a spring built on that is a pure
 *     function of nothing: two peers whose realizers rounded differently diverge, and a seek
 *     produces a number the play never produced.
 *   - Replaying makes the spring a PURE FUNCTION OF (elapsed, seed, params), which is what
 *     keeps `seek(t)` byte-identical to playing to `t` — the guarantee the whole compile/run
 *     seam exists to buy, and one the drives are not allowed to opt out of.
 *   - It makes framerate independence EXACT rather than approximate: 16.67 ms frames and
 *     33.33 ms frames reach the same cursor with the same `n`, so they produce the same
 *     bits, not merely the same number to three decimals.
 *
 * THE CARRIED REMAINDER IS INTERPOLATED, not dropped: the integration stays on the 1/60 s
 * grid and the OUTPUT is blended toward the next substep by the fraction of a substep that
 * has elapsed. Without it the drive emits the same number for every frame inside one substep
 * — a 60 Hz staircase on a 144 Hz display, on the drive most likely to be moving something
 * large. The fraction is a function of elapsed like everything else, so nothing above loses
 * its exactness.
 *
 * The cost is bounded by SETTLING, not by window length: once the spring is inside its
 * settle band the loop stops early and reports the rest position, so a two-second window
 * around a 300 ms spring costs 18 substeps a frame, not 120. `TWEEN_SPRING_MAX_SUBSTEPS`
 * is the deterministic ceiling for the pathological case (a near-undamped spring in a long
 * window); it truncates identically on every peer.
 *
 * CLAMP BOUNCE REFLECTS (`|x − min| + min`) and inverts velocity, which is what makes
 * squash-and-stretch read as a physical impact instead of a clipped curve.
 *
 * COLOUR IS NOT SPRUNG. `ITweenDriveState` has velocity slots for a scalar and three vector
 * components and none for a colour, so a colour spring cannot be expressed; the colour
 * channel is not claimed and the resolver leaves it alone. Reported rather than faked —
 * lerping it would be a curve wearing a spring's name.
 */
import { driveOrigin } from './mode.js';
import { driveUnitRoll } from '../compile/rolls.js';
import { valueChannels } from '../math/value.js';
import { ETweenDrive, ETweenSpringClampFlags, ETweenSpringMove, ETweenValueChannelFlags, TWEEN_DRIVE_STEP_MS } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export const TWEEN_DRIVE_ID_SPRING = 'tween:spring';
/**
 * The deterministic ceiling on substeps replayed for one sample — 4096, about 68 s of
 * spring. Only a near-undamped spring in a very long window ever reaches it, and when one
 * does it truncates the same way on every peer rather than stalling a frame.
 */
export const TWEEN_SPRING_MAX_SUBSTEPS = 4096;
/** Inside this band the spring is done. Below the trace's 6-decimal quantisation, so
 *  stopping here is invisible in the output and saves the whole tail of the integration. */
const SETTLE_POSITION = 1e-7;
const SETTLE_VELOCITY = 1e-5;
const SECONDS_PER_MS = 0.001;
/**
 * The largest `ω·Δ` a fixed substep may be asked to integrate.
 *
 * Semi-implicit Euler on a harmonic oscillator is CONDITIONALLY STABLE: above `ω·Δ = 2` the
 * scheme amplifies rather than oscillates, and the amplification compounds every substep.
 * With `Δ = 1/60 s` that ceiling is about 19 Hz, and `ITweenSpring.frequency` is an authored
 * number in Hz with no stated ceiling anywhere in the contracts — so `frequency: 40`, which
 * reads like a perfectly ordinary "snappy" spring, diverged to ~1e69 within a single 900 ms
 * window and wrote that into the binding. Not a NaN, not a throw: a finite number that
 * survives `quantize` and reaches a realizer.
 *
 * 1.9 rather than 2 leaves the margin damping needs; the clamp turns "explodes" into "as
 * stiff as this substep can express", which is the only behaviour a caller can use. Raising
 * the real ceiling means a smaller `TWEEN_DRIVE_STEP_MS`, which is a contract change.
 */
const MAX_OMEGA_STEP = 1.9;
/** ω, clamped to what the fixed substep can integrate without amplifying. */
export function stableOmega(omega) {
    const limit = MAX_OMEGA_STEP / (TWEEN_DRIVE_STEP_MS * SECONDS_PER_MS);
    return omega > limit ? limit : omega;
}
/** Whole fixed substeps owed at this elapsed. The one counting rule; see the file header. */
export function springSubsteps(elapsedMs) {
    if (!(elapsedMs > 0))
        return 0;
    const owed = Math.floor(elapsedMs / TWEEN_DRIVE_STEP_MS);
    return owed > TWEEN_SPRING_MAX_SUBSTEPS ? TWEEN_SPRING_MAX_SUBSTEPS : owed;
}
/**
 * The part of a substep that has elapsed but not yet been integrated — 0..1.
 *
 * THE REMAINDER IS INTERPOLATED, NOT DISCARDED. Integrating only whole substeps pins the
 * output to a 60 Hz grid: on a 144 Hz display the spring would emit the same number for
 * three frames and then jump, which is a visible staircase on the one drive most likely to
 * be moving something large. Blending toward the next substep costs one extra iteration and
 * keeps the output CONTINUOUS in elapsed — and still exactly reproducible, because the
 * fraction is a function of elapsed like everything else here.
 *
 * At the substep ceiling the fraction is 0: a truncated integration has no next step to
 * blend toward, and inventing one would make the ceiling non-deterministic.
 */
export function springFraction(elapsedMs) {
    if (!(elapsedMs > 0))
        return 0;
    const exact = elapsedMs / TWEEN_DRIVE_STEP_MS;
    if (exact >= TWEEN_SPRING_MAX_SUBSTEPS)
        return 0;
    return exact - Math.floor(exact);
}
/** `MinIsInitial` / `MaxIsInitial` take the bound from the binding's start value, which is
 *  how "never go below where it was" is authored without knowing the number. */
function boundsFor(clamp, initial) {
    const bounceLower = (clamp.flags & ETweenSpringClampFlags.BounceMin) !== 0 ? 1 : 0;
    const bounceUpper = (clamp.flags & ETweenSpringClampFlags.BounceMax) !== 0 ? 1 : 0;
    return {
        min: (clamp.flags & ETweenSpringClampFlags.MinIsInitial) !== 0 ? initial : clamp.min,
        max: (clamp.flags & ETweenSpringClampFlags.MaxIsInitial) !== 0 ? initial : clamp.max,
        // A bounce bound is a bound: reflecting off something that is not enforced is nothing.
        lower: (clamp.flags & ETweenSpringClampFlags.ClampMin) !== 0 || bounceLower === 1 ? 1 : 0,
        upper: (clamp.flags & ETweenSpringClampFlags.ClampMax) !== 0 || bounceUpper === 1 ? 1 : 0,
        bounceLower,
        bounceUpper,
    };
}
/** Where the spring can actually come to rest — the target, pulled inside the bounds. */
function restingAt(target, bounds) {
    if (bounds.lower === 1 && target < bounds.min)
        return bounds.min;
    if (bounds.upper === 1 && target > bounds.max)
        return bounds.max;
    return target;
}
/** Reflect (`|x − min| + min`) or stick, per bound. Reflection inverts velocity — that is
 *  the difference between an impact and a clipped curve. */
function applyBounds(axis, bounds) {
    if (bounds.lower === 1 && axis.position < bounds.min) {
        if (bounds.bounceLower === 1) {
            axis.position = Math.abs(axis.position - bounds.min) + bounds.min;
            axis.velocity = -axis.velocity;
        }
        else {
            axis.position = bounds.min;
            axis.velocity = 0;
        }
    }
    if (bounds.upper === 1 && axis.position > bounds.max) {
        if (bounds.bounceUpper === 1) {
            axis.position = bounds.max - Math.abs(axis.position - bounds.max);
            axis.velocity = -axis.velocity;
        }
        else {
            axis.position = bounds.max;
            axis.velocity = 0;
        }
    }
}
/**
 * Resolve `ETweenSpringMove` into a start, a target and an impulse.
 *
 * The BUMP modes are an impulse rather than a retarget: the spring rests where it is and is
 * kicked with `reach · ω`, which for a lightly damped spring peaks at about `reach` — so
 * "bump to 1.2" overshoots to roughly 1.2 and comes home, instead of arriving there and
 * staying. That is the squash-and-stretch shape, and it is why a bump needs no duration.
 */
function planAxis(input) {
    switch (input.move) {
        case ETweenSpringMove.Additive:
            return { start: input.initial, target: input.initial + input.reach, velocity: 0 };
        case ETweenSpringMove.Subtractive:
            return { start: input.initial, target: input.initial - input.reach, velocity: 0 };
        case ETweenSpringMove.Random:
            return { start: input.origin, target: input.origin + input.reach * input.random, velocity: 0 };
        case ETweenSpringMove.Bump:
            return { start: input.origin, target: input.origin, velocity: input.reach * input.omega };
        case ETweenSpringMove.BumpRandom:
            return { start: input.origin, target: input.origin, velocity: input.reach * input.random * input.omega };
        case ETweenSpringMove.Instant:
        case ETweenSpringMove.Finish:
        case ETweenSpringMove.To:
        default:
            return { start: input.origin, target: input.origin + input.reach, velocity: 0 };
    }
}
/** 1 when this mode consumes the seeded draw. Asked SEPARATELY from planning so the draw is
 *  taken exactly once per evaluate, for every axis, whatever the channel mask says. */
function movesRandomly(move) {
    return move === ETweenSpringMove.Random || move === ETweenSpringMove.BumpRandom ? 1 : 0;
}
/**
 * STABILITY. Semi-implicit Euler on this equation diverges once `ω·h` nears 2 — for the
 * 1/60 s substep that is roughly a 19 Hz spring, and a high damping ratio tightens the
 * bound further (the drag term is explicit in velocity). An author asking for a snappy
 * 40 Hz spring must get a stiff spring, not a position that runs to infinity and is then
 * collapsed to 0 by `quantize`.
 *
 * The fix is DETERMINISTIC MICRO-DIVISION: each fixed 1/60 s substep integrates in
 * `divisions` equal micro-steps, where `divisions` is a pure function of the spring's own
 * parameters — never of the frame, the elapsed or the cursor. The substep GRID is
 * unchanged (counting, settling and the remainder blend all stay per-1/60 s), so nothing
 * about seek == play or framerate independence moves; the division threshold of 1.5 keeps
 * every moderate spring (`rate·h ≤ 1.5`, e.g. 6 Hz at any ζ ≤ 1) at exactly 1 division,
 * bit-identical to the undivided integrator.
 */
function divisionsFor(omega, damping) {
    const rate = omega * (damping > 0.5 ? 2 * damping : 1);
    const perStep = rate * TWEEN_DRIVE_STEP_MS * SECONDS_PER_MS;
    return perStep > 1.5 ? Math.ceil(perStep / 1.5) : 1;
}
/** One fixed substep of semi-implicit Euler, bounds applied. Mutates, deliberately: this is
 *  the inner loop and it runs up to `TWEEN_SPRING_MAX_SUBSTEPS` times per sample. */
function substepOnce(axis, motion, bounds) {
    for (let division = 0; division < motion.divisions; division += 1) {
        const acceleration = -motion.stiffness * (axis.position - motion.target) - motion.drag * axis.velocity;
        axis.velocity += motion.step * acceleration;
        axis.position += motion.step * axis.velocity;
        applyBounds(axis, bounds);
    }
}
/** The integration itself — the only loop in the engine that runs per sample. */
function integrate(plan, spring, bounds, omega, substeps, fraction) {
    const axis = { position: plan.start, velocity: plan.velocity, settled: 0 };
    const rest = restingAt(plan.target, bounds);
    // No restoring force is not a spring: with ω = 0 the equation integrates a constant
    // velocity forever, so a frequency of zero lands on the target and stops.
    if (!(omega > 0))
        return { position: rest, velocity: 0, settled: 1 };
    const damping = spring.damping > 0 ? spring.damping : 0;
    const divisions = divisionsFor(omega, damping);
    const motion = {
        target: plan.target,
        stiffness: omega * omega,
        drag: 2 * damping * omega,
        step: (TWEEN_DRIVE_STEP_MS * SECONDS_PER_MS) / divisions,
        divisions,
    };
    for (let index = 0; index < substeps; index += 1) {
        substepOnce(axis, motion, bounds);
        if (Math.abs(axis.position - rest) > SETTLE_POSITION || Math.abs(axis.velocity) > SETTLE_VELOCITY)
            continue;
        axis.position = rest;
        axis.velocity = 0;
        axis.settled = 1;
        return axis;
    }
    if (!(fraction > 0))
        return axis;
    // The carried remainder, blended toward the substep it has not reached yet — see
    // `springFraction`. The integration state stays on the grid; only the OUTPUT is smoothed.
    const next = { position: axis.position, velocity: axis.velocity, settled: 0 };
    substepOnce(next, motion, bounds);
    return {
        position: axis.position + (next.position - axis.position) * fraction,
        velocity: axis.velocity + (next.velocity - axis.velocity) * fraction,
        settled: 0,
    };
}
/** One axis end to end, including the two modes that never integrate at all. */
function solveAxis(input, spring, bounds, substeps, fraction) {
    const plan = planAxis(input);
    // `Instant` snaps to the raw target; `Finish` lands on the RESTING target, which is the
    // clamped one. They coincide unless a clamp is set, and that is the whole difference.
    if (input.move === ETweenSpringMove.Instant)
        return { position: plan.target, velocity: 0, settled: 1 };
    if (input.move === ETweenSpringMove.Finish)
        return { position: restingAt(plan.target, bounds), velocity: 0, settled: 1 };
    return integrate(plan, spring, bounds, input.omega, substeps, fraction);
}
function evaluateSpring(drive, sample) {
    const origin = driveOrigin(drive, sample);
    const omega = stableOmega(2 * Math.PI * (drive.spring.frequency > 0 ? drive.spring.frequency : 0));
    const substeps = springSubsteps(sample.elapsedMs);
    const fraction = springFraction(sample.elapsedMs);
    // ONE draw per evaluate, taken unconditionally so a mode change cannot shift what any
    // other step sees, and shared by every axis so one spring picks one random target.
    const random = movesRandomly(drive.springMove) === 1 ? driveUnitRoll(sample.stream) : 0;
    const live = valueChannels(origin, drive.to);
    const wantsScalar = (live & ETweenValueChannelFlags.Scalar) !== 0;
    const wantsVector = (live & ETweenValueChannelFlags.Vector) !== 0;
    const axisFor = (from, to, initial) => solveAxis({ move: drive.springMove, origin: from, initial, reach: (to - from) * sample.amplitude, omega, random }, drive.spring, boundsFor(drive.spring.clamp, initial), substeps, fraction);
    const held = (position) => ({ position, velocity: 0, settled: 1 });
    const scalar = wantsScalar ? axisFor(origin.scalar, drive.to.scalar, sample.initial.scalar) : held(origin.scalar);
    const x = wantsVector ? axisFor(origin.vector.x, drive.to.vector.x, sample.initial.vector.x) : held(origin.vector.x);
    const y = wantsVector ? axisFor(origin.vector.y, drive.to.vector.y, sample.initial.vector.y) : held(origin.vector.y);
    const z = wantsVector ? axisFor(origin.vector.z, drive.to.vector.z, sample.initial.vector.z) : held(origin.vector.z);
    // The scratch is a REPORT, not an input: the integration above never reads it, which is
    // what keeps the drive pure. A realizer or a test reads velocity to know a spring is still
    // alive, and `settled` is what a "wait until it stops" wants.
    sample.state.velocity = scalar.velocity;
    sample.state.velocityX = x.velocity;
    sample.state.velocityY = y.velocity;
    sample.state.velocityZ = z.velocity;
    sample.state.phase = substeps;
    sample.state.settled = scalar.settled === 1 && x.settled === 1 && y.settled === 1 && z.settled === 1 ? 1 : 0;
    return {
        // Colour is dropped deliberately — there is nowhere to keep its velocity.
        channels: live & (ETweenValueChannelFlags.Scalar | ETweenValueChannelFlags.Vector),
        scalar: scalar.position,
        vector: { x: x.position, y: y.position, z: z.position },
        color: { r: origin.color.r, g: origin.color.g, b: origin.color.b, a: origin.color.a },
    };
}
export const TWEEN_DRIVE_SPRING_DEFINITION = {
    id: TWEEN_DRIVE_ID_SPRING,
    kind: ETweenDrive.Spring,
    evaluate: evaluateSpring,
};
