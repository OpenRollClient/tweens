/**
 * The headless resolver — what an unregistered `scopeId` resolves to.
 *
 * `ETweenStepFlags.Relative`, `Additive`, `RestoreOnEnd`, `SurvivesKill`,
 * `ETweenSequenceFlags.RestoreOnKill`, `ETweenValueMode.ToDestination` and the spring's
 * `MinIsInitial` / `MaxIsInitial` all need the binding's value at step start, which means
 * calling `read` for essentially every step. In the T1 headless case there is no realizer
 * and no resolver to call.
 *
 * A null object makes that an ORDINARY code path rather than a branch: "no realizer
 * registered" is production with one registration missing, which is exactly what the T1
 * done-when exercises. It also fixes what a headless golden trace of a `Relative` step
 * contains — the zero value, every channel inert.
 */
import type { ITweenScopeResolver } from '../types/index.js';
export declare const TWEEN_SCOPE_NULL: ITweenScopeResolver;
