/**
 * `compilePass` — the COMPILE/RUN seam.
 *
 * Pure. No clock, no service, no I/O: it takes a spec, a context, a policy, a pass index
 * and an rng stream, and returns data. That is what lets `service/timeline.test.ts` assert
 * position, label, repeat and duration behaviour with no clock in the process at all.
 *
 * COMPILATION IS PER LOOP PASS, not per play, because rolls must be re-taken per pass —
 * a 50%-chance step in a looping ambient must fire roughly half the passes rather than
 * being decided once forever. That costs O(steps) allocation per pass, which is why the
 * `deterministic` fast path exists: when no roll in the sequence can change its geometry,
 * the caller may reuse the previous pass's timeline instead of recompiling.
 */
import type { ITweenSequenceSpec } from '../types/index.js';
import type { ITweenCompileInput, ITweenTimeline } from './types.js';
/**
 * 1 when no roll can change this sequence's geometry, so one compiled pass serves them
 * all. Only the duration roll is geometric — chance keeps its slot, and amplitude,
 * direction and spring rolls do not move a start time.
 *
 * FLATTENED CHILDREN COUNT: a duration roll inside an inline child moves the parent's own
 * geometry now, so the walk recurses through exactly the children the layout flattens —
 * an independent child play (loops, slug ref) rolls on its own timeline and stays out.
 */
export declare function isDeterministic(spec: ITweenSequenceSpec): number;
export declare function compilePass(input: ITweenCompileInput): ITweenTimeline;
