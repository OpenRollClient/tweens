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

## Reproduce the measurements

Run these commands in a checkout of this repository with Bun 1.4.5.

```sh
bun test scheduler.test.js
bun run profile-heap.js
```

The scheduler test starts 1,000 animations on one controlled frame queue. It cancels half after one second of simulated time, verifies their positions stay fixed and checks that exactly 500 completion callbacks fire. A separate test stops the particle workload from a progress callback and checks for leftover frames.

The heap probe exercises all four sizes twice, once through completion and once with cancellation after 60 measured frames. It samples the Bun JavaScript heap in bytes before setup, while active and after cleanup. It tracks every target through a weak reference. The final `remaining` count comes after all runs unwind and forced collection. Some objects can survive the earlier sample. The observer itself uses memory. This measures neither GPU memory nor browser frame rate.

In two local runs on Bun 1.4.5 under Linux, no targets remained at the final check. One completed 100K run measured 43.1 MB of live heap and a median manual seek of 5.89 ms. Results vary with machine load, runtime and collection timing.

### Timeline experiment

In an isolated prototype, grouping children by target shortened the search for an implicit start value during construction. Five fresh processes each built 100, 1,000 and 5,000 overlapping linear tracks on 250 targets and sampled eight times in both directions. All 30,000 target values matched the release. At 5,000 tracks the median build took 5.1 ms with the index and 45.3 ms in the release. Seek cost varied with workload. The release still traverses children in insertion order. Measure memory overhead and single-target scenes before adopting the index.

A packed phase buffer held 100,000 values in 800,000 bytes. Its final values matched individual linear seeks to within 0.000001. This experiment covers arithmetic only. It omits callbacks, cancellation and independent playback, so it cannot establish general animation throughput.
