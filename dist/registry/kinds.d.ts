/**
 * The five built-in step kinds.
 *
 * They are built in rather than registered by a consumer because each is a TIMELINE
 * primitive rather than any one domain's verb: a cue names a moment, an interval occupies
 * one, a callback is what an imperative builder produces, a nested sequence is how
 * composition works, and a hold is where the compiler parks a barrier. Everything else —
 * `CueAudio`, `SetChannel`, `PushLayer` — is a domain registration, which is exactly why
 * `orc.tweens` never learns what audio or VFX are.
 *
 * `tween:cue` is the important one. A cue carries no command, no target and no knowledge
 * of what it means: the producer announces and whoever cares decides, so a cue with no
 * subscriber is a no-op. That is the event law recursed onto a sequence.
 */
import type { ITweenContext, ITweenCueEvent, ITweenStepKind, ITweenSequenceSpec, TTweenCallback } from '../types/index.js';
/** What the built-in kinds need from the service, injected so `registry/` never imports it. */
export interface ITweenKindPorts {
    cue(event: ITweenCueEvent): void;
    /** Builder-registered callbacks, addressed by the ref the builder minted. */
    callback(ref: string): TTweenCallback;
    /** Start a nested sequence as an independent child play. */
    playNested(spec: ITweenSequenceSpec, context: ITweenContext): string;
    /** Play a registered recipe by id as an independent child play — the slug path a
     *  `tween:sequence` step takes when its payload references rather than inlines. */
    playNestedRecipe(recipeId: string, context: ITweenContext): string;
    /** The context a nested play inherits — subject, intensity, domain, policy. */
    nestedContext(handle: string): ITweenContext;
}
export declare function buildBuiltinStepKinds(ports: ITweenKindPorts): ITweenStepKind[];
