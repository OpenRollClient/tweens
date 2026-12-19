import { createTimeline } from '../dist/browser.js'

export function setup(root, { ease = 'inOutSine', speed = 1, onUpdate } = {}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  root.innerHTML = `<svg viewBox="0 0 640 460" role="img" aria-label="A focus indicator with a stationary light pulse in reduced motion">
    <defs>
      <radialGradient id="beacon"><stop stop-color="#69ffeb" stop-opacity=".5"/><stop offset="1" stop-color="#69ffeb" stop-opacity="0"/></radialGradient>
    </defs>
    <g fill="none" stroke="#80b1c8" opacity=".35">
      <circle cx="320" cy="214" r="137" stroke-dasharray="1 6"/>
      <path d="M120 214H520M320 48V380"/>
      <circle cx="320" cy="214" r="100"/>
    </g>
    <g class="pulse" transform="translate(320 214)">
      <circle r="154" fill="url(#beacon)"/>
      <circle r="75" stroke="#66f5df" stroke-width="2" fill="none"/>
      <path d="M-27 0l19 19 37-39" fill="none" stroke="#ecfffa" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <text x="320" y="408" font-family="monospace" font-size="14" fill="#ace6df" text-anchor="middle" letter-spacing="3">${reduced ? 'REDUCED MOTION' : 'FOCUS PULSE'}</text>
  </svg>`
  const pulse = root.querySelector('.pulse')
  const state = { light: 0 }
  const timeline = createTimeline({ autoplay: false, onUpdate() {
    pulse.setAttribute('opacity', String(0.46 + 0.54 * state.light))
    const scale = reduced ? 1 : 0.82 + 0.18 * state.light
    pulse.setAttribute('transform', `translate(320 214) scale(${scale})`)
    onUpdate?.()
  } })
  timeline.add(state, { light: [0, 1], duration: 620 / speed, ease }, 0)
    .add(state, { light: [1, 0], duration: 940 / speed, ease }, 620 / speed)
  return { timeline, dispose() { timeline.cancel(); root.replaceChildren() } }
}
