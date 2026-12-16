/**
 * The five registries plus the cue-name registry.
 *
 * LOOKUP, NEVER ITERATION. Drives, scopes, step kinds, recipes and the realizer are
 * addressed by id (or by `ETweenDrive` for drives), and nothing walks a Map during
 * evaluation — so registration order cannot leak into a value trace. `cueSubscribers` is
 * the one iteration, and it is a debugging query that no evaluation path calls.
 *
 * Every `register*` returns a `TTweenUnregister` that RESTORES THE PREVIOUS OCCUPANT
 * rather than deleting the slot. That is what lets a domain temporarily replace a built-in
 * drive (a lab, a test) and put it back without knowing what was there.
 */
import type { ETweenDrive } from '../types/index.js';
import type { ITweenCueRegistration, ITweenDriveDefinition, ITweenRealizer, ITweenRecipe, ITweenScopeResolver, ITweenStepKind, TTweenUnregister } from '../types/index.js';
export declare const TWEEN_STEP_KIND_NULL: ITweenStepKind;
/** The inert recipe, returned for an unknown id so `playRecipe` has nothing to crash on. */
export declare const TWEEN_RECIPE_NULL: ITweenRecipe;
/** The inert realizer. Core computes every value and raises `onValue`; nothing applies it. */
export declare const TWEEN_REALIZER_NULL: ITweenRealizer;
export declare class TweenRegistries {
    private readonly _drivesByKind;
    private readonly _drivesById;
    private readonly _scopes;
    private readonly _kinds;
    private readonly _recipes;
    private readonly _cues;
    private _realizer;
    constructor();
    registerDrive(drive: ITweenDriveDefinition): TTweenUnregister;
    drive(kind: ETweenDrive): ITweenDriveDefinition;
    /** Id lookup — how `ITweenDrive.driveId` reaches a registered custom drive. */
    driveById(id: string): ITweenDriveDefinition;
    registerScope(resolver: ITweenScopeResolver): TTweenUnregister;
    scope(scopeId: string): ITweenScopeResolver;
    registerStepKind(kind: ITweenStepKind): TTweenUnregister;
    stepKind(kindId: string): ITweenStepKind;
    registerRecipe(recipe: ITweenRecipe): TTweenUnregister;
    /** '' id when the recipe is unknown — the caller decides whether that is an error. */
    recipe(recipeId: string): ITweenRecipe;
    registerRealizer(realizer: ITweenRealizer): TTweenUnregister;
    get realizer(): ITweenRealizer;
    /** 1 when a real realizer is attached — the service's `RealizerAttached` flag. */
    get realizerAttached(): number;
    registerCueName(registration: ITweenCueRegistration): TTweenUnregister;
    /** Who listens to a cue name — the traceability the registry exists for. A copy, so a
     *  caller cannot mutate the registry by holding the answer. */
    cueSubscribers(name: string): ITweenCueRegistration[];
}
