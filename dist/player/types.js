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
/** How a traversal came about. Feeds `ETweenCuePhase` and the `NotIdempotent` filter. */
export var ETweenTraversal;
(function (ETweenTraversal) {
    /** Live playback moving the cursor forward. */
    ETweenTraversal[ETweenTraversal["LiveForward"] = 0] = "LiveForward";
    /** `seek`, `skipToEnd`, or any explicit jump. */
    ETweenTraversal[ETweenTraversal["Scrubbing"] = 1] = "Scrubbing";
    /** The initial `startAtMs` decomposition — a late joiner catching up. */
    ETweenTraversal[ETweenTraversal["CatchUp"] = 2] = "CatchUp";
    /** Live playback with the cursor moving backwards. */
    ETweenTraversal[ETweenTraversal["Reversing"] = 3] = "Reversing";
})(ETweenTraversal || (ETweenTraversal = {}));
