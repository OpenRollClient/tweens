import { createAnimatable, createTimeline } from '../dist/browser.js'

export function setup(root, { ease = 'inOutSine', speed = 1, onUpdate } = {}) {
  root.innerHTML = `
    <div class="tilt-scene">
      <div class="tilt-halo" aria-hidden="true"></div>
      <div class="tilt-floor" aria-hidden="true"></div>
      <article class="tilt-card" aria-label="Kinetic Pass card. Move your pointer over it to tilt.">
        <div class="tilt-card-inner">
          <div class="tilt-card-top">
            <span>OPENROLL / MOTION PASS</span>
            <span class="tilt-live">LIVE</span>
          </div>
          <svg class="tilt-sigil" viewBox="0 0 180 180" aria-hidden="true">
            <circle cx="90" cy="90" r="66" fill="none" stroke="currentColor" stroke-width=".8" opacity=".28"/>
            <circle cx="90" cy="90" r="50" fill="none" stroke="currentColor" stroke-width=".8" opacity=".5" stroke-dasharray="2 5"/>
            <ellipse cx="90" cy="90" rx="76" ry="26" fill="none" stroke="#5cf5d8" stroke-width="1" transform="rotate(-28 90 90)"/>
            <ellipse cx="90" cy="90" rx="76" ry="26" fill="none" stroke="#b59cff" stroke-width="1" transform="rotate(32 90 90)"/>
            <ellipse cx="90" cy="90" rx="76" ry="26" fill="none" stroke="#ffb14a" stroke-width="1" transform="rotate(90 90 90)"/>
            <path d="M90 58 118 74v32l-28 16-28-16V74l28-16Z" fill="none" stroke="currentColor" stroke-width="1.3"/>
            <path d="M90 74 105 82.5v17L90 108l-15-8.5v-17L90 74Z" fill="currentColor" opacity=".9"/>
            <circle cx="166" cy="90" r="3" fill="#ffb14a"/>
            <circle cx="31" cy="53" r="2.5" fill="#5cf5d8"/>
          </svg>
          <div class="tilt-card-title">
            <span>KINETIC</span>
            <strong>Pass</strong>
          </div>
          <div class="tilt-card-bottom">
            <span>NO. 0042 / 0500</span>
            <span>ORBIT CLASS</span>
          </div>
        </div>
        <div class="tilt-sheen" aria-hidden="true"></div>
      </article>
      <p class="tilt-hint"><span class="tilt-hint-dot" aria-hidden="true"></span>Move your pointer over the card to tilt it</p>
    </div>`

  const card = root.querySelector('.tilt-card')
  const sheen = root.querySelector('.tilt-sheen')
  const pose = { rx: 0, ry: 0, lift: 0, glow: .25, sheen: 50, swayX: 0, swayY: 0 }

  const draw = () => {
    card.style.transform = `translate3d(${pose.swayX}px, ${(pose.swayY - pose.lift).toFixed(2)}px, 0) perspective(900px) rotateX(${pose.rx.toFixed(2)}deg) rotateY(${(pose.ry + pose.swayX * .28).toFixed(2)}deg)`
    card.style.setProperty('--glow', pose.glow.toFixed(3))
    sheen.style.opacity = (.12 + pose.glow * .55).toFixed(3)
    sheen.style.background = `radial-gradient(circle at ${pose.sheen.toFixed(1)}% 16%, rgba(255,255,255,.7), transparent 48%)`
  }

  const tilt = createAnimatable(pose, {
    rx: { duration: 200, ease: 'outCubic' },
    ry: { duration: 200, ease: 'outCubic' },
    lift: { duration: 220, ease: 'outCubic' },
    glow: { duration: 220, ease: 'outCubic' },
    sheen: { duration: 240, ease: 'outCubic' },
  })

  let inside = false
  let lastMove = 0
  let frame = 0
  const wake = () => {
    if (frame) return
    const step = () => {
      draw()
      if (inside || performance.now() - lastMove < 380) frame = requestAnimationFrame(step)
      else frame = 0
    }
    frame = requestAnimationFrame(step)
  }

  const onMove = (event) => {
    const box = card.getBoundingClientRect()
    const px = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))
    const py = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height))
    inside = true
    lastMove = performance.now()
    tilt.ry((px - .5) * 26, 200, 'outCubic')
    tilt.rx((.5 - py) * 22, 200, 'outCubic')
    tilt.lift(22, 220, 'outCubic')
    tilt.glow(1, 220, 'outCubic')
    tilt.sheen(px * 100, 240, 'outCubic')
    wake()
  }

  const onLeave = () => {
    inside = false
    lastMove = performance.now()
    tilt.rx(0)
    tilt.ry(0)
    tilt.lift(0)
    tilt.glow(.25)
    tilt.sheen(50)
    wake()
  }

  card.addEventListener('pointermove', onMove)
  card.addEventListener('pointerleave', onLeave)
  card.addEventListener('pointercancel', onLeave)

  const ms = (value) => value / speed
  const timeline = createTimeline({
    autoplay: false,
    onUpdate: () => { draw(); onUpdate?.() },
  })

  timeline
    .add(pose, { swayX: [0, -38], swayY: [0, -12], duration: ms(900), ease }, 0)
    .add(pose, { swayX: [-38, 38], swayY: [-12, 12], duration: ms(1400), ease }, ms(900))
    .add(pose, { swayX: [38, 0], swayY: [12, 0], duration: ms(900), ease }, ms(2300))

  draw()
  return {
    timeline,
    dispose: () => {
      timeline.cancel()
      if (frame) cancelAnimationFrame(frame)
      tilt.revert()
      card.removeEventListener('pointermove', onMove)
      card.removeEventListener('pointerleave', onLeave)
      card.removeEventListener('pointercancel', onLeave)
      root.replaceChildren()
    },
  }
}
