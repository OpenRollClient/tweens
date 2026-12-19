import { expect, test } from "bun:test";

test("scheduler batches RAF, cancels, and completes", async () => {
  const g = globalThis;
  const saved = [
    [g, "requestAnimationFrame", Object.getOwnPropertyDescriptor(g, "requestAnimationFrame")],
    [g, "cancelAnimationFrame", Object.getOwnPropertyDescriptor(g, "cancelAnimationFrame")],
    [performance, "now", Object.getOwnPropertyDescriptor(performance, "now")],
  ];
  let now = 0, nextId = 0, completed = 0;
  const rafs = new Map();
  g.requestAnimationFrame = cb => { const id = ++nextId; rafs.set(id, cb); return id; };
  g.cancelAnimationFrame = id => { rafs.delete(id); };
  Object.defineProperty(performance, "now", { configurable: true, value: () => now });
  try {
    const { animate } = await import("./dist/browser.js");
    const targets = Array.from({ length: 1000 }, () => ({ x: 0 }));
    const controls = targets.map(target => animate(target, { x: 1, duration: 10000, ease: "linear", onComplete: () => completed++ }));
    expect(rafs.size).toBe(1);
    const pump = to => { now = to; const queued = [...rafs.values()]; rafs.clear(); queued.forEach(cb => cb(now)); };
    pump(performance.now() + 1000);
    for (let i = 0; i < 1000; i += 2) controls[i].cancel();
    const cancelled = targets.filter((_, i) => i % 2 === 0);
    const frozen = cancelled.map(t => t.x);
    pump(performance.now() + 20000);
    expect(completed).toBe(500);
    expect(cancelled.map(t => t.x)).toEqual(frozen);
    expect(frozen.every(x => x === 0.1)).toBe(true);
    expect(targets.filter((_, i) => i % 2 === 1).every(t => t.x === 1)).toBe(true);
    expect(rafs.size).toBe(0);
  } finally {
    for (const [obj, key, desc] of saved) desc ? Object.defineProperty(obj, key, desc) : delete obj[key];
  }
});

test("stopping in a progress callback leaves no extra frame queued", async () => {
  const { measureTweens } = await import("./benchmark.js");
  const request = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
  const cancel = Object.getOwnPropertyDescriptor(globalThis, "cancelAnimationFrame");
  const queue = new Map();
  let id = 0;
  try {
    globalThis.requestAnimationFrame = cb => { queue.set(++id, cb); return id; };
    globalThis.cancelAnimationFrame = key => queue.delete(key);
    const job = new AbortController();
    const run = measureTweens(100, job.signal, stats => {
      if (stats.frames === 10) job.abort();
    });
    for (let frame = 0; frame < 22; frame++) {
      const callback = queue.get(id);
      queue.delete(id);
      callback(frame * 16);
    }
    await expect(run).rejects.toBe(job.signal.reason);
    expect(queue.size).toBe(0);
  } finally {
    for (const [name, descriptor] of [["requestAnimationFrame", request], ["cancelAnimationFrame", cancel]]) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});
