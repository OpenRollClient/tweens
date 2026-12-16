/**
 * The nesting split — ONE predicate, shared by the two sides that must never disagree.
 *
 * T3 flattens an inline nested sequence into the parent timeline, so a parent seek seeks
 * the child, a parent reverse reverses it, and a late joiner's catch-up covers it. But not
 * every child CAN be flattened: flattening is closed-form geometry, and two authored shapes
 * have none to offer —
 *
 *   - a container step with `repeats` would replay the child per occurrence, which is
 *     per-occurrence geometry the pass stream cannot key without a second pass ladder;
 *   - a child spec with `loops` re-rolls per child pass (and `-1` has no span at all), so
 *     it cannot occupy a fixed window inside the parent pass.
 *
 * Those keep the T1 path: an INDEPENDENT child play, spawned at the container's edge on
 * live forward playback only. Everything else inlines at compile.
 *
 * The compiler flattens exactly the children this predicate admits, and the `tween:sequence`
 * step kind spawns exactly the children it refuses (`registry/kinds.ts`). Because both
 * sides call THIS function, a child can never be both flattened and spawned (played twice)
 * or neither (silently dropped) — except the fail-closed drops the compiler records as
 * `ITweenNestingIssue` rows, which the kind must not resurrect and cannot: a depth or cycle
 * drop is admitted by the predicate, so the kind skips it too.
 */
import type { ITweenSequenceSpec, ITweenStepSpec } from '../types/index.js';
/**
 * How deep inline nesting may flatten. Depth 0 is the played spec itself; a child at depth
 * `TWEEN_MAX_NESTING + 1` is dropped with a `DepthExceeded` issue. The cap is also the
 * stack guard: a spec that nests itself by OBJECT reference under an anonymous id defeats
 * the id-based cycle check, and this bound is what turns that from a stack overflow into a
 * recorded issue.
 */
export declare const TWEEN_MAX_NESTING: number;
/**
 * 1 when this inline child compiles into the parent timeline, 0 when it stays an
 * independent child play at the container's edge.
 *
 * Deliberately blind to depth and cycles: those are properties of the whole flatten
 * RECURSION, not of one (container, child) pair, so they live with the compiler — which
 * records the drop instead of spawning a runaway play.
 */
export declare function flattensInline(container: ITweenStepSpec, child: ITweenSequenceSpec): number;
