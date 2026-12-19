import { animate } from "./dist/browser.js";

const VALID_COUNTS = new Set([100, 1000, 10000, 100000]);
const DURATION = 10000;
const YIELD_EVERY = 2000;
const WARMUP_FRAMES = 12;
const MEASURED_FRAMES = 120;
const REPORT_EVERY = 10;
const TOLERANCE = 1e-6;
const TO = Object.freeze({ phase: 1 });

const now = () => globalThis.performance?.now?.() ?? Date.now();

function abortError(signal) {
  if (signal?.reason !== undefined) return signal.reason;
  const error = new Error("measureTweens aborted");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError(signal);
}

function yieldToHost() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function median(sorted) {
  if (sorted.length === 0) return 0;
  const middle = sorted.length >> 1;
  if (sorted.length % 2 === 1) return sorted[middle];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  const index = Math.max(0, Math.ceil(fraction * sorted.length) - 1);
  return sorted[index];
}

export async function measureTweens(count, signal, report, draw) {
  if (!VALID_COUNTS.has(count)) {
    throw new RangeError("count must be one of 100, 1000, 10000, or 100000");
  }
  throwIfAborted(signal);

  const drawFn = typeof draw === "function" ? draw : () => {};
  const reportFn = typeof report === "function" ? report : () => {};
  const setupStart = now();
  let setupMs = 0;
  const targets = new Array(count);
  const handles = new Array(count);
  const seekSamples = [];
  const drawMeasurements = [];
  const wallIntervals = [];
  let rafId;
  let startTimestamp = null;
  let previousWall = null;
  let measuredFrames = 0, totalFrames = 0;
  let stopped = false;

  const summarize = (frames) => {
    const sortedSeek = seekSamples.slice().sort((a, b) => a - b);
    const sortedDraw = drawMeasurements.slice().sort((a, b) => a - b);
    let intervalTotal = 0;
    for (let i = 0; i < wallIntervals.length; i += 1) {
      intervalTotal += wallIntervals[i];
    }
    const fps =
      wallIntervals.length > 0 && intervalTotal > 0
        ? (wallIntervals.length * 1000) / intervalTotal
        : 0;
    return {
      frames,
      fps,
      median: median(sortedSeek),
      p95: percentile(sortedSeek, 0.95),
      drawMs: median(sortedDraw),
    };
  };

  try {
    for (let i = 0; i < count; i += 1) {
      throwIfAborted(signal);
      const target = { phase: 0 };
      targets[i] = target;
      handles[i] = animate(target, {
        phase: TO.phase,
        duration: DURATION,
        ease: "linear",
        autoplay: false,
      });
      if ((i + 1) % YIELD_EVERY === 0 && i + 1 < count) {
        await yieldToHost();
        throwIfAborted(signal);
      }
    }
    throwIfAborted(signal);
    setupMs = now() - setupStart;
    reportFn({ ready: count });

    const sampleStep = Math.max(1, Math.floor(count / 16));
    const sampleIndices = [];
    for (let i = 0; i < count; i += sampleStep) sampleIndices.push(i);
    if (sampleIndices[sampleIndices.length - 1] !== count - 1) {
      sampleIndices.push(count - 1);
    }

    const verifySamples = (elapsed, all) => {
      for (let s = 0; s < (all ? count : sampleIndices.length); s += 1) {
        const i = all ? s : sampleIndices[s];
        const time = (elapsed + i * 137) % DURATION;
        const expected = time / DURATION;
        const phase = targets[i].phase;
        if (
          !Number.isFinite(phase) ||
          phase < 0 ||
          phase > 1 ||
          Math.abs(phase - expected) > TOLERANCE
        ) {
          throw new Error(
            `Unexpected phase for handle ${i} at ${time}ms: ` +
              `${phase} != ${expected}`
          );
        }
      }
    };

    await new Promise((resolve, reject) => {
      const onAbort = () => {
        stopped = true;
        if (rafId !== undefined && typeof globalThis.cancelAnimationFrame === "function") {
          globalThis.cancelAnimationFrame(rafId);
          rafId = undefined;
        }
        reject(abortError(signal));
      };

      if (signal?.addEventListener) {
        signal.addEventListener("abort", onAbort, { once: true });
      }

      const cleanupListener = () => {
        signal?.removeEventListener?.("abort", onAbort);
      };

      const fail = (error) => {
        stopped = true;
        cleanupListener();
        reject(error);
      };

      const frame = (timestamp) => {
        rafId = undefined;
        if (stopped) return;
        if (signal?.aborted) {
          onAbort();
          return;
        }

        try {
          const wallStart = now();
          const frameTimestamp =
            typeof timestamp === "number" && Number.isFinite(timestamp)
              ? timestamp
              : wallStart;
          if (startTimestamp === null) startTimestamp = frameTimestamp;
          const elapsed = frameTimestamp - startTimestamp;

          const interval = previousWall === null ? null : wallStart - previousWall;
          previousWall = wallStart;

          const seekStart = now();
          for (let i = 0; i < count; i += 1) {
            handles[i].seek((elapsed + i * 137) % DURATION, true);
          }
          const seekElapsed = now() - seekStart;

          const drawStart = now();
          drawFn(targets);
          const drawElapsed = now() - drawStart;

          verifySamples(elapsed, measuredFrames === MEASURED_FRAMES - 1);

          if (++totalFrames > WARMUP_FRAMES) {
            seekSamples.push(seekElapsed);
            drawMeasurements.push(drawElapsed);
            if (interval !== null) wallIntervals.push(interval);
            measuredFrames += 1;
            if (
              measuredFrames % REPORT_EVERY === 0 ||
              measuredFrames === MEASURED_FRAMES
            ) {
              reportFn(summarize(measuredFrames));
              if (stopped) return;
            }
          }

          if (measuredFrames >= MEASURED_FRAMES) {
            stopped = true;
            cleanupListener();
            resolve();
            return;
          }

          if (typeof globalThis.requestAnimationFrame !== "function") {
            throw new Error("requestAnimationFrame is not available");
          }
          rafId = globalThis.requestAnimationFrame(frame);
        } catch (error) {
          fail(error);
        }
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }
      if (typeof globalThis.requestAnimationFrame !== "function") {
        fail(new Error("requestAnimationFrame is not available"));
        return;
      }
      rafId = globalThis.requestAnimationFrame(frame);
    });
  } finally {
    stopped = true;
    if (rafId !== undefined && typeof globalThis.cancelAnimationFrame === "function") {
      globalThis.cancelAnimationFrame(rafId);
      rafId = undefined;
    }
    for (let i = 0; i < count; i += 1) {
      if (handles[i]) handles[i].cancel();
    }
    handles.length = 0;
    targets.length = 0;
  }

  return { ...summarize(measuredFrames), setupMs, intervalsMs: wallIntervals, seekMs: seekSamples, renderMs: drawMeasurements };
}
