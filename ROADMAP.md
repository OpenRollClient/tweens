# Tweens roadmap

The gallery includes all five examples below. Device profiling and further optimization remain open. The [playground](https://openrollclient.github.io/tweens/) shows what works today.

## 1. Measure motion at scale

The particle field uses one manually clocked animation per star. Run 100, 1,000, 10,000 and 100,000 stars in a visible tab. Each run warms up for 12 frames, then collects 120 frames. It measures updating numeric values separately from submitting canvas draws.

- Repeat each workload five times on a laptop and a lower-powered phone. Record browser, OS, display refresh rate and power mode with the median and slowest run.
- [x] Add a JSON export with the package version, setup time, frame intervals, median and P95 seek cost, and canvas submission cost. Include no persistent device identifiers.
- [x] Add a headless run with the same clock and a no-op renderer. Verify the final state of every channel against a deterministic fixture before accepting a speedup.

## 2. Reduce cost where measurements show it matters

- Profile object allocation and garbage collection during setup, repeated seeking and cancellation. Verify that stopping a 100K run releases its targets.
- Test indexed lookup for timelines with many independent targets and overlapping keyframes. Measure construction separately from playback. Preserve seek order and implicit start values.
- Prototype a packed numeric batch API only if per-handle overhead dominates. Keep the current API available. Publish throughput and memory results alongside correctness fixtures.
- Keep manual clock results separate from automatic playback. Measure the shared scheduler with real starts, interrupts and completion callbacks.

## 3. Expand the examples

| Example | What to try | Acceptance check |
| --- | --- | --- |
| Path editor | Drag waypoints and seek through a curved flight | Seeking backwards returns the object to the same point |
| Spring controls | Retarget a draggable handle mid-flight | No position jump on release or reversal |
| Sequence mixer | Offset, overlap and reverse tracks | Two plays from the same time produce identical values |
| Canvas and WebGL particles | Switch the renderer under one clock | Both renderers receive the same sampled coordinates |
| Reduced motion | Swap large movement for a short emphasis | No autoplay when reduced motion is requested |

Each example should include a copyable setup, accessible controls, disposal on navigation and a small test for the behavior it teaches.
