# @openrollclient/tweens

`npm install @openrollclient/tweens`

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

Use `compilePass` to inspect the geometry of a sequence without running a clock or mounting a renderer. The supported imports are `@openrollclient/tweens`, `@openrollclient/tweens/compile`, `@openrollclient/tweens/engine`, and `@openrollclient/tweens/types`.

## Release archive

[Download the built npm archive](https://github.com/OpenRollClient/tweens/releases/tag/v0.1.0). Install the downloaded file with `npm install ./openrollclient-tweens-0.1.0.tgz`.
