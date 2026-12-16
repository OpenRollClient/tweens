/**
 * Runtime contracts for the player.
 *
 * PORTS, NOT A SERVICE. `player/` never imports `service/`: everything it needs — the
 * clock, the derived streams, the registry lookups, the cue sink — arrives through
 * `ITweenPlayPorts`. A playback is therefore constructible in a test with a handful of
 * stub functions, and the service stays a thin owner of handles rather than a god object
 * the player reaches back into.
 *
 * Every record below is a named interface with no optional fields, using `-1` and `''`
 * sentinels. That is not ceremony: `strict-interfaces`, `no-inline-types` and
 * `no-anonymous-object-types` apply to internal declarations and to type arguments, so
 * `Map<string, { … }>` is an error. The shape of this file is the house rules made visible.
 */
import type { ITweenStepRolls } from '../compile/types.js';
import type { ITweenRngNoise, ITweenRngSnapshot, ITweenRngStream, TTweenEventFactory, TTweenTimeDomain } from '../ports.js';
import type { ETweenCuePhase, ETweenDrive, ETweenServiceFlags, ETweenValueChannelFlags, ITweenBinding, ITweenCueEvent, ITweenDriveDefinition, ITweenDriveState, ITweenRealizer, ITweenScopeResolver, ITweenStepKind, ITweenValue } from '../types/index.js';
/** How a traversal came about. Feeds `ETweenCuePhase` and the `NotIdempotent` filter. */
export declare enum ETweenTraversal {
    /** Live playback moving the cursor forward. */
    LiveForward = 0,
    /** `seek`, `skipToEnd`, or any explicit jump. */
    Scrubbing = 1,
    /** The initial `startAtMs` decomposition — a late joiner catching up. */
    CatchUp = 2,
    /** Live playback with the cursor moving backwards. */
    Reversing = 3
}
/** Per-step state that survives a seek. The admission memo is what makes cooldown and
 *  `maxPlays` seekable: each is decided once, on first entry, and reused forever after. */
export interface ITweenStepRuntime {
    stepId: string;
    /** Lifetime admissions, for `maxPlays`. */
    playCount: number;
    /** TOTAL play time of the last admitted occurrence; -1 = never admitted. */
    lastAdmittedAtMs: number;
    /** Occurrence index -> 1 admitted / 0 refused. Cleared on pass entry, since rolls are
     *  re-taken per pass. */
    admissions: Map<number, number>;
    /** The binding's value at this step's FIRST EVALUATION — the base for `Relative` and
     *  the value `RestoreOnEnd` / `RestoreOnKill` put back. Captured lazily through the
     *  traversal overlay (see `_captureInitial`), never at admission: admission runs before
     *  the traversal's earlier values apply, and reading past them split seek from play. */
    initial: ITweenValue;
    /** 1 once `initial` has been captured. Re-armed to 0 on pass entry under
     *  `ETweenLoopMode.Continue` — the per-pass base re-read that makes the offset drift. */
    captured: number;
    /** The PLAY-origin value — what restore puts back. Captured alongside the FIRST
     *  `initial` and never re-armed, so a `Continue` loop still restores to where the play
     *  found the binding rather than to the final pass's drifted base. */
    origin: ITweenValue;
    /** 1 once `origin` has been captured. */
    originCaptured: number;
    /** Union of every channel this step's emissions claimed — the only channels restore is
     *  allowed to write back. */
    wroteChannels: ETweenValueChannelFlags;
    /** Occurrence the cached rolls belong to; -1 = none cached. */
    rollOccurrence: number;
    rolls: ITweenStepRolls;
    /** Occurrence the cached drive stream belongs to; -1 = none cached. */
    driveOccurrence: number;
    /** The stream handed to `ITweenDriveSample.stream`, restored to `driveSnapshot` before
     *  every `evaluate` — a seeded constant source, never an entropy source. */
    driveStream: ITweenRngStream;
    driveSnapshot: ITweenRngSnapshot;
    driveState: ITweenDriveState;
    /** Occurrence-local elapsed at the previous evaluate — what `ITweenDriveSample.deltaMs`
     *  is measured against. `TWEEN_NONE` (-1) = no previous sample; reset with the state on
     *  occurrence entry and on backward moves. */
    sampleAnchorMs: number;
}
/** One pending write, built before anything is emitted. */
export interface ITweenEmission {
    stepId: string;
    compiledIndex: number;
    occurrence: number;
    binding: ITweenBinding;
    value: ITweenValue;
    /** Pass-local instant this value belongs to. */
    atMs: number;
}
/** One pending edge fire — a step kind running, a cue, an `onStep`. */
export interface ITweenEdge {
    stepId: string;
    compiledIndex: number;
    occurrence: number;
    atMs: number;
    kindId: string;
    /** Cue name for `tween:cue` steps, '' otherwise. */
    cueName: string;
    phase: ETweenCuePhase;
}
/**
 * Everything the player is allowed to reach.
 *
 * Methods rather than fields throughout, so a stub is three closures and the player can
 * never accidentally hold a stale snapshot of a registry.
 */
export interface ITweenPlayPorts {
    event: TTweenEventFactory;
    /** Session ms — for the lifecycle events, never for the trace. */
    now(): number;
    /** Delta for the last advance in this play's domain. */
    delta(domain: TTweenTimeDomain): number;
    /** The root `tweens` stream. Derivation only — the player never draws from it. */
    root(): ITweenRngStream;
    noise(): ITweenRngNoise;
    drive(kind: ETweenDrive): ITweenDriveDefinition;
    /** Id dispatch, for a step whose `drive.driveId` names a registered custom drive. */
    driveById(id: string): ITweenDriveDefinition;
    scope(scopeId: string): ITweenScopeResolver;
    stepKind(kindId: string): ITweenStepKind;
    realizer(): ITweenRealizer;
    /** Raise a cue on the service-level `onCue`. */
    cue(event: ITweenCueEvent): void;
    serviceFlags(): ETweenServiceFlags;
}
