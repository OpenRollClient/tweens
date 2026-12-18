import { animate, createTimeline } from '../dist/browser.js'

export function setup(root, { ease = 'outCubic', speed = 1, onUpdate } = {}) {
  const impacts = [
    { x: 320, y: 230, at: 0, colors: ['#5cf5d8', '#b59cff', '#ffb14a'] },
    { x: 222, y: 162, at: 700, colors: ['#b59cff', '#ffb14a', '#5cf5d8'] },
    { x: 426, y: 288, at: 1400, colors: ['#ffb14a', '#5cf5d8', '#b59cff'] },
  ]
  const ringMarkup = impacts.map((impact) => impact.colors
    .map((color) => `<circle class="impact-ring" cx="${impact.x}" cy="${impact.y}" r="0" fill="none" stroke="${color}" opacity="0"/>`)
    .join('')).join('')
  const coreMarkup = impacts
    .map((impact) => `<circle class="impact-core" cx="${impact.x}" cy="${impact.y}" r="22" fill="url(#impactCoreGlow)" opacity="0"/>`)
    .join('')

  root.innerHTML = `
    <div class="rings-scene-wrap">
      <svg class="rings-scene" viewBox="0 0 640 460" role="img" aria-label="Three impacts send out overlapping rings of turquoise, lavender and amber light">
        <defs>
          <radialGradient id="impactCoreGlow">
            <stop offset="0" stop-color="#fff8e8" stop-opacity="1"/>
            <stop offset=".28" stop-color="#ffb14a" stop-opacity=".9"/>
            <stop offset="1" stop-color="#ffb14a" stop-opacity="0"/>
          </radialGradient>
          <filter id="ringBlur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="glow"/>
            <feMerge><feMergeNode in="glow"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <g class="rings-guides" aria-hidden="true">
          <circle cx="320" cy="230" r="64"/><circle cx="320" cy="230" r="146"/><circle cx="320" cy="230" r="214"/>
          <path d="M0 230H640M320 0V460M20 20l600 420M620 20 20 440"/>
          <path class="rings-ticks" d="M320 8v14M320 438v14M8 230h14M618 230h14"/>
        </g>
        <g class="rings-pulse">${ringMarkup}</g>
        <g class="rings-cores">${coreMarkup}</g>
        <g class="rings-live"></g>
        <g class="rings-labels" aria-hidden="true">
          <text x="436" y="34">IMPACT FIELD / 640 × 460</text>
          <text x="24" y="434">3 IMPULSES / 9 RINGS</text>
        </g>
      </svg>
      <p class="rings-hint"><span aria-hidden="true">✦</span> Click anywhere in the field to strike your own ring</p>
    </div>`

  const scene = root.querySelector('.rings-scene')
  const live = root.querySelector('.rings-live')
  const ringEls = [...root.querySelectorAll('.impact-ring')]
  const coreEls = [...root.querySelectorAll('.impact-core')]
  const rings = ringEls.map(() => ({ r: 0, alpha: 0, width: 0 }))
  const cores = impacts.map(() => ({ flash: 0 }))

  const draw = () => {
    rings.forEach((ring, i) => {
      const el = ringEls[i]
      el.setAttribute('r', Math.max(0, ring.r).toFixed(2))
      el.setAttribute('stroke-width', Math.max(.2, ring.width).toFixed(2))
      el.setAttribute('opacity', Math.max(0, ring.alpha).toFixed(3))
    })
    cores.forEach((core, i) => {
      coreEls[i].setAttribute('opacity', Math.max(0, core.flash).toFixed(3))
      coreEls[i].setAttribute('r', (14 + core.flash * 20).toFixed(2))
    })
  }

  const ms = (value) => value / speed
  const timeline = createTimeline({
    autoplay: false,
    onUpdate: () => { draw(); onUpdate?.() },
  })

  impacts.forEach((impact, h) => {
    impact.colors.forEach((_, ring) => {
      const start = ms(impact.at + ring * 95)
      timeline.add(rings[h * 3 + ring], {
        r: [10, 88 + ring * 24 + h * 7],
        alpha: [.95, 0],
        width: [5.5, .4],
        duration: ms(760 + ring * 70),
        ease,
      }, start)
    })
    timeline
      .add(cores[h], { flash: [0, 1], duration: ms(90), ease: 'outCubic' }, ms(impact.at))
      .add(cores[h], { flash: [1, 0], duration: ms(460), ease: 'outCubic' }, ms(impact.at + 90))
  })

  const pings = new Set()
  const onStrike = (event) => {
    const point = scene.createSVGPoint()
    point.x = event.clientX
    point.y = event.clientY
    const local = point.matrixTransform(scene.getScreenCTM().inverse())
    const ring = { r: 8, alpha: .95, width: 3.2 }
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    el.setAttribute('cx', local.x.toFixed(2))
    el.setAttribute('cy', local.y.toFixed(2))
    el.setAttribute('fill', 'none')
    el.setAttribute('stroke', '#fff4d6')
    el.setAttribute('filter', 'url(#ringBlur)')
    live.appendChild(el)
    const motion = animate(ring, {
      r: 122,
      alpha: 0,
      width: .5,
      duration: 680,
      ease: 'outCubic',
      onUpdate: () => {
        el.setAttribute('r', ring.r.toFixed(2))
        el.setAttribute('opacity', ring.alpha.toFixed(3))
        el.setAttribute('stroke-width', ring.width.toFixed(2))
      },
      onComplete: () => {
        el.remove()
        pings.delete(motion)
      },
    })
    pings.add(motion)
  }

  scene.addEventListener('pointerdown', onStrike)
  draw()
  return {
    timeline,
    dispose: () => {
      timeline.cancel()
      scene.removeEventListener('pointerdown', onStrike)
      pings.forEach((motion) => motion.cancel())
      pings.clear()
      root.replaceChildren()
    },
  }
}
