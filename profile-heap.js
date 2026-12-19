// Run in a fresh process with bun run profile-heap.js.
// A synthetic clock exercises manual seeks. No browser FPS is inferred.
import { heapStats } from 'bun:jsc'
import { measureTweens } from './benchmark.js'

const checks = []
let time = 0
globalThis.requestAnimationFrame = callback => setImmediate(() => callback(time += 16))
globalThis.cancelAnimationFrame = clearImmediate

function liveBytes() {
  Bun.gc(true)
  return heapStats().heapSize
}

async function profile(count, interrupt) {
  const control = new AbortController()
  const before = liveBytes()
  let active, refs, setupMs, samples
  try {
    const run = await measureTweens(count, control.signal, event => {
      if (event.ready) active = liveBytes()
      if (interrupt && event.frames === 60) control.abort()
    }, targets => {
      refs ??= targets.map(target => new WeakRef(target))
    })
    if (interrupt || run.seekMs.length !== 120) throw Error('Unexpected frame count')
    setupMs = run.setupMs
    samples = run.seekMs
  } catch (error) {
    if (!interrupt || error !== control.signal.reason) throw error
  }
  if (!refs || refs.length !== count) throw Error('Missing targets')
  for (let i = 0; i < 3; i++) {
    await Bun.sleep(1)
    Bun.gc(true)
  }
  const after = liveBytes()
  const retained = refs.reduce((n, ref) => n + Number(ref.deref() !== undefined), 0)
  console.log(JSON.stringify({ count, interrupt, before, active, after, retained, setupMs,
    medianSeekMs: samples?.toSorted((a,b) => a-b)[60] }))
  checks.push({ count, interrupt, refs })
}

for (const count of [100, 1000, 10000, 100000]) {
  await profile(count, false)
  await profile(count, true)
}

// Check again after all runs have unwound.
await Bun.sleep(10)
Bun.gc(true)
for (const { count, interrupt, refs } of checks) {
  const remaining = refs.filter(ref => ref.deref() !== undefined).length
  console.log(JSON.stringify({ count, interrupt, remaining }))
  if (remaining) process.exitCode = 1
}
