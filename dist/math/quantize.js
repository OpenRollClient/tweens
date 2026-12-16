/**
 * The ONE rounding function.
 *
 * Every number that reaches a trace row or a resolver write passes through here, and it
 * lives in its own file because this is the single point where cross-engine float noise
 * is erased. `Math.sin`, `Math.pow` and `Math.exp` are implementation-defined in
 * ECMAScript — two engines may disagree in the last bits — so the easings built on them
 * cannot be compared raw. Six decimals is far below anything a renderer can show and far
 * above anything an engine disagrees about.
 *
 * It also normalises `-0` to `0`: `JSON.stringify(-0)` is `"0"` but `Object.is(-0, 0)`
 * is false, so an unnormalised `-0` compares equal in a golden file and unequal in a
 * structural assertion. That is the kind of divergence that costs an afternoon.
 */
import { TWEEN_TRACE_PRECISION } from '../types/trace.js';
const FACTOR = 10 ** TWEEN_TRACE_PRECISION;
/** Round to `TWEEN_TRACE_PRECISION` decimals; non-finite inputs collapse to 0. */
export function quantize(value) {
    if (!Number.isFinite(value))
        return 0;
    const rounded = Math.round(value * FACTOR) / FACTOR;
    // `+ 0` turns -0 into 0 and leaves every other value alone.
    return rounded + 0;
}
