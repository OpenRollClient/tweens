# @openrollclient/tweens

**A motion engine for games and interfaces.** Tween numeric properties on ordinary objects, scrub deterministic timelines, and follow a pointer with retargetable channels. Zero runtime dependencies, one shared frame loop, and a renderer-agnostic headless engine underneath.

## ▶ Live playground

### [Open the interactive playground →](https://openrollclient.github.io/tweens/)

Try eight live examples. Move a token, tilt a card, stagger a wave, trigger an impact, bend a flight path, retarget a spring, mix tracks or explore reduced motion. Scrub each timeline and copy the code behind the preview.

## [Run the particle benchmark](https://openrollclient.github.io/tweens/#performance)

Choose 100, 1K, 10K or 100K independent animations. Select **Run all sizes × 5** to rotate through all four sizes five times. Keep the tab visible and use **Save JSON** when finished. Stop cancels the current run and preserves completed samples. Each uses a real `animate()` handle on a shared clock. The playground reports local frame rate, median and P95 seek time, and the CPU cost of drawing the field. Switch between Canvas 2D, WebGL 2 and no drawing. Each run includes 12 warmup frames and 120 measured frames. Save JSON exports up to 60 runs with setup time, frame intervals and raw samples. Draw time measures CPU submission only.

[Timing code](benchmark.js) · [Particle field](particles.js) · [WebGL 2 renderer](webgl.js) · [Roadmap](ROADMAP.md)

## Install

```sh
bun add @openrollclient/tweens@0.2.0
```

## Browser motion

Import from `@openrollclient/tweens/browser`. Values live on your own numeric object; paint them to CSS, SVG, canvas, or a game loop in `onUpdate`.

```js
import { animate, createAnimatable, createTimeline } from '@openrollclient/tweens/browser'
```

### Animate a value

`animate(target, options)` tweens each numeric property (or `[from, to]` pair). Besides property values and `[from, to]` pairs, options accept `duration`, `delay`, `ease`, `loop`, `alternate`, `autoplay`, `onUpdate`, and `onComplete`. It returns a handle with `.duration`, `.currentTime`, `.play()`, `.pause()`, `.restart()`, `.seek(ms)`, `.cancel()`, and `.revert()`.

```js
import { animate } from '@openrollclient/tweens/browser'

const card = document.querySelector('.card')
const state = { lift: 0, glow: 0.2 }

const motion = animate(state, {
  lift: [0, 12],
  glow: [0.2, 1],
  duration: 1200,
  ease: 'inOutSine',
  loop: true,
  alternate: true,
  onUpdate: () => {
    card.style.translate = `0 ${-state.lift}px`
    card.style.setProperty('--glow', state.glow)
  },
})

// motion.pause(); motion.play(); motion.restart(); motion.cancel(); motion.revert()
```

Use `loop` and `alternate` for repeating yoyo motion, or `onComplete` for a one-shot sequence.

### Follow a pointer with retargetable channels

`createAnimatable(target, config)` returns one setter per numeric channel plus `.revert()`. Call a setter as `channel(value, duration?, ease?)`; every new call starts from the current animated value, so pointer input never snaps.

```js
import { createAnimatable } from '@openrollclient/tweens/browser'

const pad = document.querySelector('.pad')
const dot = pad.querySelector('.dot')
const pose = { x: 0, y: 0, squash: 1 }

const motion = createAnimatable(pose, {
  x: { duration: 150, ease: 'outQuad' },
  y: { duration: 150, ease: 'outQuad' },
  squash: { duration: 220, ease: 'outBack' },
})

function paint() {
  dot.style.transform = `translate(${pose.x}px, ${pose.y}px) scale(${pose.squash}, ${2 - pose.squash})`
  requestAnimationFrame(paint)
}
requestAnimationFrame(paint)

pad.addEventListener('pointermove', (event) => {
  const box = pad.getBoundingClientRect()
  motion.x(event.clientX - box.left, 150, 'outCubic')
  motion.y(event.clientY - box.top, 150, 'outCubic')
  motion.squash(1.08, 220, 'outBack')
})

pad.addEventListener('pointerleave', () => {
  motion.x(0)
  motion.y(0)
  motion.squash(1)
})

// motion.revert() stops every channel and restores the original numbers.
```

### Choreograph with timelines

`createTimeline({ autoplay: false, onUpdate })` accepts `.add(target, options, offsetMs)`. Each segment's `options` take numeric values or `[from, to]` pairs plus `duration`, `delay`, `ease`, `onUpdate`, and `onComplete`. Omit the offset to append, pass milliseconds for an absolute offset from the timeline start, or use `"<"` / `">"` for the previous segment's start or end.

```js
import { createTimeline } from '@openrollclient/tweens/browser'

const scene = document.querySelector('.scene')
const token = { x: 0, y: 0, lift: 0, scale: 1 }
const shadow = scene.querySelector('.shadow')

const timeline = createTimeline({
  autoplay: false,
  onUpdate: () => {
    scene.style.setProperty('--x', `${token.x}px`)
    scene.style.setProperty('--y', `${token.y}px`)
    scene.style.setProperty('--lift', token.lift)
    scene.style.setProperty('--scale', token.scale)
    shadow.style.opacity = String(0.5 - token.lift * 0.02)
  },
})

timeline
  .add(token, { x: [0, 240], scale: [1, 1.08], duration: 600, ease: 'outCubic' }, 0)
  .add(token, { x: [240, 480], y: [0, -120], lift: [0, 18], scale: [1.08, 0.94], duration: 700, ease: 'inOutCubic' }, 600)
  .add(token, { x: [480, 0], y: [-120, 0], lift: [18, 0], scale: [0.94, 1], duration: 900, ease: 'outBack' }, 1300)

scene.querySelector('button').addEventListener('click', () => timeline.restart())

// timeline.duration and timeline.currentTime are milliseconds.
// timeline.play(); timeline.pause(); timeline.restart(); timeline.seek(800); timeline.cancel()
```

The timeline is deterministic: `.seek(ms)` paints the exact pose for that instant, which is what powers the playground scrubber. `onUpdate` receives the timeline itself, so it can drive UI readouts too.

### Eases

Pass any built-in ease by name, a numeric factory string, or a custom `(t) => number`:

- Direct: `linear`, `inQuad`, `outQuad`, `inOutQuad`, `inCubic`, `outCubic`, `inOutCubic`, `inQuart`, `outQuart`, `inOutQuart`, `inQuint`, `outQuint`, `inOutQuint`, `inSine`, `outSine`, `inOutSine`, `inCirc`, `outCirc`, `inOutCirc`, `inExpo`, `outExpo`, `inOutExpo`, `inBounce`, `outBounce`, `inOutBounce`
- Factories: `inBack`, `outBack`, `inOutBack`, and `inElastic`, `outElastic`, `inOutElastic` (optionally parameterized, e.g. `'outElastic(1, 0.4)'`)

`eases` and `resolveEase` are exported from the browser entry as well.

### Live recipe source

The playground imports eight working modules and prints each `setup` function verbatim:

- [`examples/hex-token.js`](examples/hex-token.js) — traveling hex token with a lifting ground shadow
- [`examples/tilt-card.js`](examples/tilt-card.js) — pointer tilt built on `createAnimatable` and `createTimeline`
- [`examples/wave.js`](examples/wave.js) — sixteen staggered bar channels
- [`examples/rings.js`](examples/rings.js) — layered impact rings plus click-to-strike `animate()` pings

- [Flight path](examples/path.js) — Drag the control point to bend the flight path, then scrub the same route backwards.
- [Spring](examples/spring.js) — Move the target to redirect the spring while it is still in motion.
- [Track mixer](examples/mixer.js) — Change the overlap, then seek through the three tracks.
- [Focus pulse](examples/focus.js) — With reduced motion enabled, the indicator stays the same size. Press Play to see the light change.

## Headless sequences

A renderer-independent TypeScript engine for building, compiling, and playing tween sequences. The host supplies time and deterministic random streams. A registered scope reads and writes the values that the sequence animates.

```js
import { RngNoise, rngStream } from '@openrollclient/rng'
import {
  ETweenTimeDomain,
  ETweenValueChannelFlags,
  TWEEN_CONTEXT_DEFAULTS,
  TWEEN_CURVE_LINEAR,
  TWEEN_DRIVE_CURVE_DEFAULTS,
  TWEEN_SEQUENCE_OPTIONS_DEFAULTS,
  TWEEN_STEP_DEFAULTS,
  TWEEN_VALUE_ZERO,
  TweenEngine,
} from '@openrollclient/tweens'

const root = rngStream('tweens', 123)
const noise = new RngNoise(123)
let elapsedMs = 0
let deltaMs = 0
let opacity = TWEEN_VALUE_ZERO
const engine = new TweenEngine({
  now: () => elapsedMs,
  delta: () => deltaMs,
  root: () => root,
  noise: () => noise,
})

engine.registerScope({
  id: 'view',
  read: () => opacity,
  write: (_binding, value) => { opacity = value },
})

const domain = ETweenTimeDomain.Driven
const builder = engine.create({ ...TWEEN_SEQUENCE_OPTIONS_DEFAULTS, id: 'fade-in', domain })
builder.append({
  ...TWEEN_STEP_DEFAULTS,
  id: 'opacity',
  binding: { scopeId: 'view', selector: 'panel', property: 'opacity' },
  drive: {
    ...TWEEN_DRIVE_CURVE_DEFAULTS,
    curve: TWEEN_CURVE_LINEAR,
    to: { ...TWEEN_VALUE_ZERO, channels: ETweenValueChannelFlags.Scalar, scalar: 1 },
  },
})

engine.play(builder.build(), { ...TWEEN_CONTEXT_DEFAULTS, domain })
deltaMs = 100
elapsedMs += deltaMs
engine.tick()
console.log(opacity.scalar) // 0.5
```

The package has no runtime dependencies. The example uses `@openrollclient/rng` for its random-stream and noise ports. Any implementation of `ITweenEnginePorts` can supply those capabilities. The optional second constructor argument supplies an event factory for hosts that batch or log events.

Use `compilePass` from `@openrollclient/tweens/compile` to inspect the geometry of a sequence without running a clock or mounting a renderer.

[Run the scheduler and memory checks](ROADMAP.md#reproduce-the-measurements)
