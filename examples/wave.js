import { createTimeline } from '../dist/browser.js'

export function setup(root, { ease = 'outCubic', speed = 1, onUpdate } = {}) {
  const COUNT = 16
  const rise = 410 / speed
  const fall = 540 / speed
  const step = 52 / speed
  const barMarkup = Array.from({ length: COUNT }, (_, i) => `<i class="wave-bar" style="--i:${i}"></i>`).join('')
  root.innerHTML = `
    <div class="wave-scene">
      <div class="wave-head">
        <span>PHASE ARRAY / 16 CHANNELS</span>
        <span>OFFSET STEP ${Math.round(step)} ms</span>
      </div>
      <div class="wave-bars" role="img" aria-label="Sixteen luminous bars rising and falling in a staggered wave">
        ${barMarkup}
      </div>
      <div class="wave-axis" aria-hidden="true">
        <span>0 ms</span><span class="wave-axis-line"></span><span>${Math.round((COUNT - 1) * step + rise + fall)} ms</span>
      </div>
      <div class="wave-legend" aria-hidden="true">
        <span><i class="legend-dot legend-dot--turq"></i>rise / ${Math.round(rise)} ms</span>
        <span><i class="legend-dot legend-dot--lav"></i>fall / ${Math.round(fall)} ms</span>
        <span><i class="legend-dot legend-dot--amber"></i>offset / +${Math.round(step)} ms each</span>
      </div>
    </div>`

  const els = [...root.querySelectorAll('.wave-bar')]
  const bars = Array.from({ length: COUNT }, () => ({ y: 0, scale: 1, glow: .3 }))

  const draw = () => {
    bars.forEach((bar, i) => {
      const el = els[i]
      el.style.transform = `translate3d(0, ${bar.y.toFixed(2)}px, 0) scaleY(${bar.scale.toFixed(3)})`
      el.style.opacity = (.34 + bar.glow * .66).toFixed(3)
      el.style.setProperty('--heat', bar.glow.toFixed(3))
    })
  }

  const ms = (value) => value / speed
  const timeline = createTimeline({
    autoplay: false,
    onUpdate: () => { draw(); onUpdate?.() },
  })

  bars.forEach((bar, i) => {
    const lift = 48 + ((i * 7) % 5) * 9
    const grow = 1.16 + (i % 3) * .04
    timeline
      .add(bar, { y: [0, -lift], scale: [1, grow], glow: [.3, 1], duration: ms(410), ease }, ms(i * 52))
      .add(bar, { y: [-lift, 0], scale: [grow, 1], glow: [1, .3], duration: ms(540), ease }, ms(i * 52 + 410))
  })

  draw()
  return {
    timeline,
    dispose: () => {
      timeline.cancel()
      root.replaceChildren()
    },
  }
}
