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
import { valueClone } from '../math/value.js';
import { TWEEN_VALUE_ZERO } from '../types/index.js';
function readZero(_binding) {
    // A fresh clone: handing out the shared constant would let one caller's mutation
    // silently redefine "zero" for the whole process.
    return valueClone(TWEEN_VALUE_ZERO);
}
function writeNowhere(_binding, _value) {
    // Headless: core still computes every value and raises `onValue`; nothing applies it.
}
export const TWEEN_SCOPE_NULL = {
    id: '',
    read: readZero,
    write: writeNowhere,
};
