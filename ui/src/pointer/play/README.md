# Pointer playback

Targets describe where to land. Playback controls the sequence and cancellation. Keep a failed or interrupted gesture separate from a successful landing.

[playback](playback.ts) · [targets](targets.ts)

## When an action takes effect

The stage draws the pointer. The location adapter reads the page. Playback owns the ordering.

1. Supersede an older action and register cancellation before waiting.
2. Reveal the target and resolve its location. Explain an absent or covered target.
3. For reduced motion, instant playback or a missing frame source, show a short highlight. Otherwise glide to the starting position and perform the motion.
4. Resolve the location again before pressing. If it moved, disappeared or became covered, report that outcome without drawing a press.
5. Check `stale` just before showing completion. A stale action reports `moved` without landing. Otherwise land at the press or highlight according to `landOn`.

A wait can hold the pointer in place until `until` settles. Recheck liveness after every wait and host callback, including the clock, frame and announcement callbacks. Stop or supersede the current motion immediately. A late animation frame must draw nothing. Remove the stop listener before awaiting the landing because cancellation cannot undo an accepted action.

When a host call throws, release the listener and frame, attempt to clear the stage and preserve the original error. Run `../play.test.ts` and `../play.held.test.ts`.
