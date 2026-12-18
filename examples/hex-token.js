import { createTimeline } from '../dist/browser.js'

export function setup(root, { ease = 'outCubic', speed = 1, onUpdate } = {}) {
  root.innerHTML = `
    <svg class="hex-scene" viewBox="0 0 640 460" role="img" aria-label="A luminous hex token travelling between three waypoints while its shadow follows beneath it">
      <defs>
        <linearGradient id="hexFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#6ff7df"/>
          <stop offset=".48" stop-color="#8fe9ef"/>
          <stop offset=".74" stop-color="#b59cff"/>
          <stop offset="1" stop-color="#ffb14a"/>
        </linearGradient>
        <radialGradient id="padGlow">
          <stop offset="0" stop-color="#9dfbea" stop-opacity=".42"/>
          <stop offset="1" stop-color="#9dfbea" stop-opacity="0"/>
        </radialGradient>
        <filter id="hexGlow" x="-140%" y="-140%" width="380%" height="380%">
          <feGaussianBlur stdDeviation="10" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <g class="hex-guides" aria-hidden="true">
        <path class="hex-grid-line" d="M0 326H640M0 116H640M96 0V460M320 0V460M544 0V460"/>
        <path class="hex-route" d="M96 326 L320 326 L544 116 Z"/>
        <path class="hex-route hex-route--dash" d="M96 326 C 220 322, 250 140, 544 116"/>
        <circle cx="96" cy="326" r="46" fill="url(#padGlow)"/>
        <circle cx="320" cy="326" r="46" fill="url(#padGlow)"/>
        <circle cx="544" cy="116" r="46" fill="url(#padGlow)"/>
        <g class="hex-pad">
          <circle cx="96" cy="326" r="9"/><circle cx="320" cy="326" r="9"/><circle cx="544" cy="116" r="9"/>
          <path d="M87 326h18M96 317v18M311 326h18M320 317v18M535 116h18M544 107v18"/>
        </g>
      </g>
      <g class="hex-labels" aria-hidden="true">
        <text x="108" y="378" text-anchor="middle">START / 01</text>
        <text x="320" y="378" text-anchor="middle">RIDGE / 02</text>
        <text x="544" y="72" text-anchor="middle">APEX / 03</text>
        <text x="558" y="34" text-anchor="end">RELAY PATH</text>
        <text x="558" y="434" text-anchor="end">hex.token</text>
      </g>
      <ellipse class="hex-shadow" cx="96" cy="326" rx="44" ry="8"/>
      <g class="hex-float">
        <polygon class="hex-token" points=""/>
        <polygon class="hex-inner" points=""/>
        <circle class="hex-core" cx="96" cy="326" r="7"/>
        <circle class="hex-spark" cx="96" cy="326" r="2.5"/>
      </g>
      <g class="hex-readout" aria-hidden="true">
        <rect x="400" y="396" width="146" height="34" rx="17"/>
        <circle cx="419" cy="413" r="4"/>
        <text x="430" y="417" class="hex-readout-text">LIVE TWEEN</text>
      </g>
    </svg>`

  const hex = root.querySelector('.hex-token')
  const inner = root.querySelector('.hex-inner')
  const core = root.querySelector('.hex-core')
  const spark = root.querySelector('.hex-spark')
  const float = root.querySelector('.hex-float')
  const shadow = root.querySelector('.hex-shadow')
  const pose = { x: 96, y: 326, scale: .86, stretch: 1, lift: 0 }

  const polygon = (cx, cy, rx, ry, rotation = 0) => Array.from({ length: 6 }, (_, i) => {
    const angle = rotation + (Math.PI / 3) * i
    return `${(cx + Math.cos(angle) * rx).toFixed(2)},${(cy + Math.sin(angle) * ry).toFixed(2)}`
  }).join(' ')

  const draw = () => {
    const rx = 44 * pose.scale * pose.stretch
    const ry = 44 * pose.scale
    hex.setAttribute('points', polygon(pose.x, pose.y, rx, ry, Math.PI / 6))
    inner.setAttribute('points', polygon(pose.x, pose.y, rx * .58, ry * .58, Math.PI / 6))
    core.setAttribute('cx', pose.x.toFixed(2))
    core.setAttribute('cy', pose.y.toFixed(2))
    spark.setAttribute('cx', (pose.x - 9 * pose.scale).toFixed(2))
    spark.setAttribute('cy', (pose.y - 10 * pose.scale).toFixed(2))
    float.setAttribute('transform', `rotate(${(pose.stretch - 1) * 150} ${pose.x} ${pose.y})`)
    shadow.setAttribute('cx', (pose.x + pose.lift * 1.4).toFixed(2))
    shadow.setAttribute('cy', '334')
    shadow.setAttribute('rx', Math.max(12, 46 * pose.scale - pose.lift * 1.3).toFixed(2))
    shadow.setAttribute('ry', Math.max(3, 8 * pose.scale - pose.lift * .16).toFixed(2))
    shadow.setAttribute('opacity', Math.max(.1, .5 - pose.lift * .022).toFixed(3))
  }

  const ms = (value) => value / speed
  const timeline = createTimeline({
    autoplay: false,
    onUpdate: () => { draw(); onUpdate?.() },
  })

  timeline
    .add(pose, { x: [96, 320], stretch: [1, 1.14], scale: [.86, 1.02], duration: ms(520), ease }, 0)
    .add(pose, { x: [320, 544], y: [326, 116], scale: [1.02, .92], stretch: [1.14, 1.04], lift: [0, 18], duration: ms(600), ease }, ms(520))
    .add(pose, { x: [544, 96], y: [116, 326], scale: [.92, .86], stretch: [1.04, 1], lift: [18, 0], duration: ms(760), ease }, ms(1120))

  draw()
  return {
    timeline,
    dispose: () => {
      timeline.cancel()
      root.replaceChildren()
    },
  }
}
