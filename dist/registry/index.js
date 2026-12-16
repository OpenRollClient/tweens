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
import { TWEEN_SCOPE_NULL } from './scope-null.js';
import { TWEEN_BUILTIN_DRIVES, TWEEN_DRIVE_NULL } from '../drives/index.js';
import { ETweenTimeDomain } from '../ports.js';
import { ETweenLoopMode, ETweenRealizerFlags, ETweenSequenceFlags, ETweenStepKindFlags } from '../types/index.js';
/** A kind id that resolves to nothing. Named so a step referencing a kind that was never
 *  registered is a silent no-op rather than a crash mid-transition. */
function runNothing() {
    // Intentionally empty — see above.
}
export const TWEEN_STEP_KIND_NULL = {
    id: '',
    flags: ETweenStepKindFlags.None,
    run: runNothing,
};
/** What an unknown recipe builds: nothing that plays. */
const TWEEN_RECIPE_EMPTY_SPEC = {
    id: '',
    steps: [],
    labels: [],
    durationMs: 0,
    durationScale: 1,
    loops: 0,
    loopMode: ETweenLoopMode.Restart,
    domain: ETweenTimeDomain.Scaled,
    seedLabel: '',
    flags: ETweenSequenceFlags.None,
};
function buildEmptyRecipe(_context) {
    return TWEEN_RECIPE_EMPTY_SPEC;
}
/** The inert recipe, returned for an unknown id so `playRecipe` has nothing to crash on. */
export const TWEEN_RECIPE_NULL = { id: '', build: buildEmptyRecipe };
/** The inert realizer. Core computes every value and raises `onValue`; nothing applies it. */
export const TWEEN_REALIZER_NULL = {
    id: '',
    flags: ETweenRealizerFlags.None,
    begin(_handle, _spec, _context) { },
    apply(_handle, _binding, _value) { },
    advance(_deltaMs) { },
    end(_handle) { },
};
export class TweenRegistries {
    _drivesByKind = new Map();
    _drivesById = new Map();
    _scopes = new Map();
    _kinds = new Map();
    _recipes = new Map();
    _cues = new Map();
    _realizer = TWEEN_REALIZER_NULL;
    constructor() {
        for (const drive of TWEEN_BUILTIN_DRIVES)
            this.registerDrive(drive);
    }
    // Drives
    registerDrive(drive) {
        const previousKind = this._drivesByKind.get(drive.kind);
        const previousId = this._drivesById.get(drive.id);
        this._drivesByKind.set(drive.kind, drive);
        this._drivesById.set(drive.id, drive);
        return () => {
            if (this._drivesByKind.get(drive.kind) === drive) {
                if (previousKind)
                    this._drivesByKind.set(drive.kind, previousKind);
                else
                    this._drivesByKind.delete(drive.kind);
            }
            if (this._drivesById.get(drive.id) === drive) {
                if (previousId)
                    this._drivesById.set(drive.id, previousId);
                else
                    this._drivesById.delete(drive.id);
            }
        };
    }
    drive(kind) {
        return this._drivesByKind.get(kind) ?? TWEEN_DRIVE_NULL;
    }
    /** Id lookup — how `ITweenDrive.driveId` reaches a registered custom drive. */
    driveById(id) {
        return this._drivesById.get(id) ?? TWEEN_DRIVE_NULL;
    }
    // Scopes
    registerScope(resolver) {
        const previous = this._scopes.get(resolver.id);
        this._scopes.set(resolver.id, resolver);
        return () => {
            if (this._scopes.get(resolver.id) !== resolver)
                return;
            if (previous)
                this._scopes.set(resolver.id, previous);
            else
                this._scopes.delete(resolver.id);
        };
    }
    scope(scopeId) {
        return this._scopes.get(scopeId) ?? TWEEN_SCOPE_NULL;
    }
    // Step kinds
    registerStepKind(kind) {
        const previous = this._kinds.get(kind.id);
        this._kinds.set(kind.id, kind);
        return () => {
            if (this._kinds.get(kind.id) !== kind)
                return;
            if (previous)
                this._kinds.set(kind.id, previous);
            else
                this._kinds.delete(kind.id);
        };
    }
    stepKind(kindId) {
        return this._kinds.get(kindId) ?? TWEEN_STEP_KIND_NULL;
    }
    // Recipes
    registerRecipe(recipe) {
        const previous = this._recipes.get(recipe.id);
        this._recipes.set(recipe.id, recipe);
        return () => {
            if (this._recipes.get(recipe.id) !== recipe)
                return;
            if (previous)
                this._recipes.set(recipe.id, previous);
            else
                this._recipes.delete(recipe.id);
        };
    }
    /** '' id when the recipe is unknown — the caller decides whether that is an error. */
    recipe(recipeId) {
        return this._recipes.get(recipeId) ?? TWEEN_RECIPE_NULL;
    }
    // Realizer
    registerRealizer(realizer) {
        const previous = this._realizer;
        this._realizer = realizer;
        return () => {
            if (this._realizer !== realizer)
                return;
            this._realizer = previous;
        };
    }
    get realizer() {
        return this._realizer;
    }
    /** 1 when a real realizer is attached — the service's `RealizerAttached` flag. */
    get realizerAttached() {
        return this._realizer === TWEEN_REALIZER_NULL ? 0 : 1;
    }
    // Cue names
    registerCueName(registration) {
        const list = this._cues.get(registration.name) ?? [];
        list.push(registration);
        this._cues.set(registration.name, list);
        return () => {
            const current = this._cues.get(registration.name);
            if (!current)
                return;
            const index = current.indexOf(registration);
            if (index >= 0)
                current.splice(index, 1);
            if (current.length === 0)
                this._cues.delete(registration.name);
        };
    }
    /** Who listens to a cue name — the traceability the registry exists for. A copy, so a
     *  caller cannot mutate the registry by holding the answer. */
    cueSubscribers(name) {
        return [...(this._cues.get(name) ?? [])];
    }
}
