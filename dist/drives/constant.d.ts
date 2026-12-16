/**
 * The Constant drive — hold a level for the whole window.
 *
 *   result = origin + (to − origin) · amplitude,  for every cursor inside the step
 *
 * It is deliberately the Curve drive with the shape pinned at 1: a level that OCCUPIES
 * DURATION. That is the difference from `Instant`, which is a snap at a single instant and
 * ignores `ETweenValueMode` entirely — the two agree on the number and disagree on what the
 * step means, which is the distinction the author is making when they pick one.
 *
 * What it is for: pinning a channel while something else runs (a light held on for 300 ms,
 * a bus ducked for the length of a cue), and as the base a `Relative` step offsets from.
 * Intensity still scales it like
 * everything else — a level is not an exemption.
 */
import type { ITweenDriveDefinition } from '../types/index.js';
/** Registered id. Public so a domain can deliberately replace the built-in. */
export declare const TWEEN_DRIVE_ID_CONSTANT: string;
export declare const TWEEN_DRIVE_CONSTANT_DEFINITION: ITweenDriveDefinition;
