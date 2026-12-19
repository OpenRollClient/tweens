import { setup as focusDemo } from './examples/focus.js'
import { setup as mixerDemo } from './examples/mixer.js'
import { setup as springDemo } from './examples/spring.js'
import { setup as pathDemo } from './examples/path.js'
import { setup as hexToken } from './examples/hex-token.js'
import { setup as tiltCard } from './examples/tilt-card.js'
import { setup as quietWave } from './examples/wave.js'
import { setup as impactRings } from './examples/rings.js'

/* ────────────────────────────────────────────────────────────
   Demo registry
   ──────────────────────────────────────────────────────────── */

const DEMOS = [
  {
    id: 'hex',
    title: 'Relay token',
    file: 'examples/hex-token.js',
    setup: hexToken,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'outCubic',
    hint: 'A glowing hex token arcs between three waypoints while its ground shadow follows the lift.',
  },
  {
    id: 'tilt',
    title: 'Tilt pass',
    file: 'examples/tilt-card.js',
    setup: tiltCard,
    imports: "import { createAnimatable, createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'inOutSine',
    hint: 'The timeline sways the card; pointer movement retargets createAnimatable channels for tilt, lift and sheen.',
  },
  {
    id: 'wave',
    title: 'Quiet wave',
    file: 'examples/wave.js',
    setup: quietWave,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'outCubic',
    hint: 'Sixteen bars share one timeline. Each channel starts 52 ms after the one before it, then falls back.',
  },
  {
    id: 'rings',
    title: 'Impact rings',
    file: 'examples/rings.js',
    setup: impactRings,
    imports: "import { animate, createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'outCubic',
    hint: 'Three impacts layer expanding radius, fading alpha and thinning strokes. Click the field to strike your own ring.',
  },
  {
    id: 'path',
    title: 'Flight path',
    file: 'examples/path.js',
    setup: pathDemo,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'inOutCubic',
    hint: 'Drag the control point to bend the flight path, then scrub the same route backwards.',
  },
  {
    id: 'spring',
    title: 'Spring',
    file: 'examples/spring.js',
    setup: springDemo,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'outElastic',
    hint: 'Move the target to redirect the spring while it is still in motion.',
  },
  {
    id: 'mixer',
    title: 'Track mixer',
    file: 'examples/mixer.js',
    setup: mixerDemo,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'inOutSine',
    hint: 'Change the overlap, then seek through the three tracks.',
  },
  {
    id: 'focus',
    title: 'Focus pulse',
    file: 'examples/focus.js',
    setup: focusDemo,
    imports: "import { createTimeline } from '@openrollclient/tweens/browser'",
    defaultEase: 'inOutSine',
    hint: 'With reduced motion enabled, the indicator stays the same size. Press Play to see the light change.',
  },
]

const INVOCATION = "\n\nconst { timeline } = setup(document.querySelector('#stage-panel'), OPTIONS)\nif (!matchMedia('(prefers-reduced-motion: reduce)').matches) timeline.play()\n"

/* ────────────────────────────────────────────────────────────
   Elements & state
   ──────────────────────────────────────────────────────────── */

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => Array.from(document.querySelectorAll(selector))

const stageEl = $('#stage-panel')
const tabs = $$('.tab')
const scrubber = $('#scrubber')
const timecode = $('#timecode')
const playBtn = $('#play-toggle')
const playLabel = $('#play-label')
const replayBtn = $('#replay-btn')
const easeSelect = $('#ease-select')
const tempoSelect = $('#tempo-select')
const hintEl = $('#demo-hint')
const badgeText = $('#stage-badge-text')
const codeOutput = $('#code-output')
const codeTitle = $('#code-title')
const codeFile = $('#code-file')
const copyCodeBtn = $('#copy-code')
const toast = $('#toast')
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

let activeIndex = 0
let current = null
let playing = false
let userPaused = false
let studioInView = false
let pageVisible = !document.hidden
let reducedMotion = motionQuery.matches
let currentEase = DEMOS[0].defaultEase
let currentTempo = 1

/* ────────────────────────────────────────────────────────────
   Syntax highlighting for the live source
   ──────────────────────────────────────────────────────────── */

const KEYWORDS = new Set([
  'import', 'from', 'export', 'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'of', 'in',
  'new', 'true', 'false', 'null', 'undefined', 'typeof', 'this', 'while', 'do', 'switch', 'case', 'break',
  'continue', 'default', 'async', 'await', 'class', 'extends', 'void', 'delete', 'instanceof', 'try', 'catch',
  'finally', 'throw',
])

const TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|(\b(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b)|([A-Za-z_$][\w$]*)/g

const escapeHtml = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function highlight(source) {
  let out = ''
  let last = 0
  TOKEN_RE.lastIndex = 0
  let match
  while ((match = TOKEN_RE.exec(source)) !== null) {
    out += escapeHtml(source.slice(last, match.index))
    const [raw, comment, string, number, identifier] = match
    let cls = ''
    if (comment) cls = 'tok-c'
    else if (string) cls = 'tok-s'
    else if (number) cls = 'tok-n'
    else if (identifier && KEYWORDS.has(identifier)) cls = 'tok-k'
    else if (identifier && /^\s*\(/.test(source.slice(match.index + raw.length, match.index + raw.length + 4))) cls = 'tok-f'
    out += cls ? `<span class="${cls}">${escapeHtml(raw)}</span>` : escapeHtml(raw)
    last = match.index + raw.length
  }
  out += escapeHtml(source.slice(last))
  return out
}

function codeFor(demo) {
  return `${demo.imports}\n\n${demo.setup.toString()}${INVOCATION.replace('OPTIONS', JSON.stringify({ ease: currentEase, speed: currentTempo }))}`
}

function renderCode() {
  const demo = DEMOS[activeIndex]
  codeTitle.textContent = demo.title
  codeFile.textContent = demo.file
  codeOutput.innerHTML = highlight(codeFor(demo))
  const scroller = codeOutput.closest('.code-scroll')
  if (scroller) scroller.scrollTop = 0
}

/* ────────────────────────────────────────────────────────────
   Clipboard
   ──────────────────────────────────────────────────────────── */

let toastTimer = 0
function showToast(message) {
  toast.textContent = message
  toast.classList.add('is-visible')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2200)
}

const labelTimers = new WeakMap()
function flashButton(button, text) {
  const label = button.querySelector('.copy-label')
  if (!label) return
  const previous = label.textContent
  label.textContent = text
  button.classList.add('is-copied')
  window.clearTimeout(labelTimers.get(button))
  labelTimers.set(button, window.setTimeout(() => {
    label.textContent = previous
    button.classList.remove('is-copied')
  }, 1700))
}

function legacyCopy(text) {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '-1000px'
  area.style.opacity = '0'
  document.body.appendChild(area)
  let ok = false
  try {
    area.select()
    ok = document.execCommand('copy')
  } catch { ok = false }
  area.remove()
  return ok
}

async function copyText(text, button, message) {
  let copied = false
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      copied = true
    }
  } catch { copied = false }
  if (!copied) copied = legacyCopy(text)
  if (copied) {
    flashButton(button, 'Copied')
    showToast(message)
  } else {
    showToast('Copy unavailable — select the text and copy manually')
  }
}

/* ────────────────────────────────────────────────────────────
   Transport & playback
   ──────────────────────────────────────────────────────────── */

function formatTime(ms) {
  const total = Math.max(0, Math.round(ms / 10))
  const minutes = Math.floor(total / 6000)
  const seconds = Math.floor((total % 6000) / 100)
  const centis = total % 100
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`
}

function syncTransport() {
  if (!current) return
  const timeline = current.timeline
  const duration = Math.max(1, timeline.duration)
  const time = Math.min(duration, Math.max(0, timeline.currentTime))
  const progress = Math.min(100, Math.max(0, (time / duration) * 100))
  scrubber.max = String(timeline.duration)
  scrubber.value = String(time)
  scrubber.style.setProperty('--fill', `${progress.toFixed(2)}%`)
  scrubber.setAttribute('aria-valuetext', `${formatTime(time)} of ${formatTime(timeline.duration)}`)
  timecode.innerHTML = `${formatTime(time)} <span>/ ${formatTime(timeline.duration)}</span>`
  const ended = time >= timeline.duration
  playBtn.classList.toggle('is-playing', playing)
  playBtn.setAttribute('aria-pressed', String(playing))
  playLabel.textContent = playing ? 'Pause' : ended ? 'Replay' : 'Play'
}

function handleTimelineUpdate() {
  if (!current) return
  if (playing && current.timeline.currentTime >= current.timeline.duration) playing = false
  syncTransport()
}

function startPlayback(force = false) {
  if (!current) return
  if (reducedMotion && !force) return
  const timeline = current.timeline
  if (timeline.currentTime >= timeline.duration) timeline.seek(0)
  timeline.play()
  playing = true
  syncTransport()
}

function pausePlayback() {
  if (!current) return
  current.timeline.pause()
  playing = false
  syncTransport()
}

function syncPlaybackToVisibility() {
  if (!current) return
  const canRun = studioInView && pageVisible && !reducedMotion && !userPaused
  if (canRun) {
    if (!playing && current.timeline.currentTime < current.timeline.duration) startPlayback()
  } else if (!studioInView || !pageVisible) {
    if (playing) pausePlayback()
  }
}

function mountDemo() {
  if (current) {
    current.dispose()
    current = null
  }
  playing = false
  const demo = DEMOS[activeIndex]
  current = demo.setup(stageEl, {
    ease: currentEase,
    speed: currentTempo,
    onUpdate: handleTimelineUpdate,
  })
  const timeline = current.timeline

  // A representative frame for reduced-motion visitors; otherwise the
  // visibility observer starts playback when the studio scrolls into view.
  if (reducedMotion) timeline.seek(timeline.duration * 0.34)
  else timeline.seek(0)
  syncTransport()
}

function activateDemo(index, focusTab = false) {
  const next = Math.max(0, Math.min(DEMOS.length - 1, index))
  activeIndex = next
  tabs.forEach((tab, i) => {
    const selected = i === next
    tab.classList.toggle('is-active', selected)
    tab.setAttribute('aria-selected', String(selected))
    tab.tabIndex = selected ? 0 : -1
  })
  if (focusTab) tabs[next].focus()
  const demo = DEMOS[next]
  stageEl.setAttribute('aria-labelledby', `tab-${demo.id}`)
  badgeText.textContent = `RECIPE 0${next + 1} / LIVE`
  hintEl.textContent = demo.hint
  currentEase = demo.defaultEase
  currentTempo = 1
  easeSelect.value = currentEase
  tempoSelect.value = '1'
  userPaused = false
  mountDemo()
  renderCode()
  syncPlaybackToVisibility()
}

/* ────────────────────────────────────────────────────────────
   UI events
   ──────────────────────────────────────────────────────────── */

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => {
    if (index !== activeIndex) activateDemo(index)
  })
  tab.addEventListener('keydown', (event) => {
    let next = null
    if (event.key === 'ArrowRight') next = (index + 1) % DEMOS.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + DEMOS.length) % DEMOS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = DEMOS.length - 1
    if (next === null) return
    event.preventDefault()
    activateDemo(next, true)
  })
})

playBtn.addEventListener('click', () => {
  if (!current) return
  if (playing) {
    userPaused = true
    pausePlayback()
  } else {
    userPaused = false
    startPlayback(true)
  }
})

replayBtn.addEventListener('click', () => {
  if (!current) return
  userPaused = false
  playing = true
  current.timeline.restart()
  syncTransport()
})

scrubber.addEventListener('input', () => {
  if (!current) return
  if (playing) {
    current.timeline.pause()
    playing = false
  }
  userPaused = true
  current.timeline.seek(Number(scrubber.value))
  syncTransport()
})

easeSelect.addEventListener('change', () => {
  currentEase = easeSelect.value
  userPaused = false
  mountDemo()
  renderCode()
  syncPlaybackToVisibility()
})

tempoSelect.addEventListener('change', () => {
  currentTempo = Number(tempoSelect.value) || 1
  userPaused = false
  mountDemo()
  renderCode()
  syncPlaybackToVisibility()
})

document.addEventListener('keydown', (event) => {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (target.closest('input, select, textarea, button, a')) return
  if (event.key === ' ' && current && studioInView) {
    event.preventDefault()
    if (playing) { userPaused = true; pausePlayback() }
    else { userPaused = false; startPlayback(true) }
  }
})

$$('[data-copy-target]').forEach((button) => {
  button.addEventListener('click', () => {
    const source = document.getElementById(button.dataset.copyTarget)
    if (source) copyText(source.textContent.trim(), button, 'Install command copied')
  })
})

copyCodeBtn.addEventListener('click', () => {
  copyText(codeFor(DEMOS[activeIndex]), copyCodeBtn, `${DEMOS[activeIndex].title} source copied`)
})

motionQuery.addEventListener?.('change', (event) => {
  reducedMotion = event.matches
  if (reducedMotion) {
    userPaused = true
    if (current) {
      current.timeline.pause()
      playing = false
      current.timeline.seek(current.timeline.duration * 0.34)
      syncTransport()
    }
  } else {
    userPaused = false
    syncPlaybackToVisibility()
  }
  hero.sync()
})

document.addEventListener('visibilitychange', () => {
  pageVisible = !document.hidden
  syncPlaybackToVisibility()
  hero.sync()
})

const studioObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.target.id !== 'studio') continue
    studioInView = entry.isIntersecting
    syncPlaybackToVisibility()
  }
}, { threshold: 0.08 })
studioObserver.observe($('#studio'))

/* ────────────────────────────────────────────────────────────
   Hero: orbital ribbon sculpture on a single idle-aware canvas
   ──────────────────────────────────────────────────────────── */

function initHero() {
  const canvas = $('#sculpture')
  if (!canvas) return { sync() {} }
  const ctx = canvas.getContext('2d')
  if (!ctx) return { sync() {} }

  const TAU = Math.PI * 2
  let width = 0
  let height = 0
  let dpr = 1
  let raf = 0
  let running = false
  let last = 0
  let time = 0.62
  let heroInView = true
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, energy: 0 }

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
  const mix = (a, b, t) => a + (b - a) * t
  const wrap = (value) => ((value % 1) + 1) % 1

  function ink(u, alpha = 1) {
    const t = wrap(u)
    let hue, sat, light
    if (t < 0.5) {
      const k = t / 0.5
      hue = mix(174, 266, k)
      sat = mix(90, 82, k)
      light = mix(62, 74, k)
    } else {
      const k = (t - 0.5) / 0.5
      hue = mix(266, 392, k)
      sat = mix(82, 100, k)
      light = mix(74, 59, k)
    }
    return `hsla(${(hue % 360).toFixed(1)}, ${sat.toFixed(1)}%, ${light.toFixed(1)}%, ${alpha})`
  }

  canvas.tabIndex = 0

  function draw() {
    if (width < 2 || height < 2) return
    pointer.x += (pointer.tx - pointer.x) * 0.06
    pointer.y += (pointer.ty - pointer.y) * 0.06
    pointer.energy *= 0.94
    const bend = pointer.x * 0.64 + pointer.y * 0.2
    const energy = pointer.energy

    const cx = width * 0.5 + pointer.x * 22
    const cy = height * 0.49 + pointer.y * 15
    const R = Math.min(width * 0.415, height * 0.37) * (1 + energy * 0.035)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    // Soft atmosphere
    ctx.globalCompositeOperation = 'source-over'
    const aura = ctx.createRadialGradient(cx, cy, R * 0.04, cx, cy, R * 2.15)
    aura.addColorStop(0, `rgba(98, 114, 198, ${0.22 + energy * 0.07})`)
    aura.addColorStop(0.4, 'rgba(51, 91, 146, 0.12)')
    aura.addColorStop(1, 'rgba(7, 11, 18, 0)')
    ctx.fillStyle = aura
    ctx.fillRect(0, 0, width, height)

    const warmth = ctx.createRadialGradient(cx + R * 0.58, cy + R * 0.56, 0, cx + R * 0.58, cy + R * 0.56, R * 0.95)
    warmth.addColorStop(0, `rgba(255, 150, 62, ${0.12 + energy * 0.05})`)
    warmth.addColorStop(1, 'rgba(255, 150, 62, 0)')
    ctx.fillStyle = warmth
    ctx.fillRect(0, 0, width, height)

    const cool = ctx.createRadialGradient(cx - R * 0.62, cy - R * 0.45, 0, cx - R * 0.62, cy - R * 0.45, R * 0.85)
    cool.addColorStop(0, 'rgba(92, 245, 216, 0.09)')
    cool.addColorStop(1, 'rgba(92, 245, 216, 0)')
    ctx.fillStyle = cool
    ctx.fillRect(0, 0, width, height)

    // A point on ribbon k at angle u, with a small spread for parallel wires.
    const pointOn = (k, u, detail = 0) => {
      const spread = 1 + detail * 0.03
      const spin = time * 0.05 * (k % 2 === 0 ? 1 : -1) + k * 0.41 + Math.sin(time * 0.27 + k * 0.5) * 0.17 + bend * 0.24
      const a = R * (0.455 + k * 0.061 + 0.022 * Math.sin(time * 0.45 + k * 0.7)) * spread
      const b = R * (0.142 + k * 0.017 + 0.018 * Math.sin(time * 0.36 + k * 1.1)) * (1 + detail * 0.055)
      const twist = 0.43 * Math.sin(u * 2 + time * 0.62 + k * 0.58 + bend * 0.95)
      const ex = a * Math.cos(u)
      const ey = b * Math.sin(u) + R * 0.018 * Math.sin(u * 3 + time * 0.4 + k)
      const rot = spin + twist
      const rx = ex * Math.cos(rot) - ey * Math.sin(rot)
      const ry = ex * Math.sin(rot) + ey * Math.cos(rot)
      return {
        x: cx + rx * (1 + 0.05 * Math.cos(u + time * 0.25 + k)),
        y: cy + ry * 0.84 + rx * 0.045 * Math.sin(time * 0.2 + 0.4) - pointer.y * 7,
      }
    }

    ctx.globalCompositeOperation = 'lighter'

    // Orbit traces
    ctx.lineCap = 'round'
    for (let o = 0; o < 12; o++) {
      const rx = R * (0.62 + o * 0.06)
      const ry = rx * (0.24 + 0.035 * Math.sin(time * 0.2 + o))
      const start = time * 0.08 + o * 0.73
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(o * 1.13 + time * 0.032 * (o % 2 ? 1 : -1) + bend * 0.13)
      ctx.beginPath()
      ctx.ellipse(0, 0, rx, ry, 0, start, start + TAU * (0.6 + 0.16 * Math.sin(o + time * 0.15)))
      ctx.setLineDash([1.5, 7])
      ctx.lineWidth = 0.85
      ctx.strokeStyle = ink(o * 0.137 + time * 0.011, 0.2 + energy * 0.12)
      ctx.stroke()
      ctx.restore()
    }
    ctx.setLineDash([])

    // Outer instrument arcs
    for (let a = 0; a < 2; a++) {
      const radius = R * (1.16 + a * 0.12)
      ctx.beginPath()
      ctx.arc(cx, cy, radius, time * 0.05 + a * 1.8, time * 0.05 + a * 1.8 + Math.PI * (0.72 + a * 0.25))
      ctx.lineWidth = a === 0 ? 1 : 0.7
      ctx.strokeStyle = `rgba(184, 210, 240, ${0.2 - a * 0.07})`
      ctx.stroke()
      const tickAngle = time * 0.05 + a * 1.8 + Math.PI * (0.72 + a * 0.25)
      const tx = cx + Math.cos(tickAngle) * radius
      const ty = cy + Math.sin(tickAngle) * radius
      ctx.beginPath()
      ctx.arc(tx, ty, 1.8, 0, TAU)
      ctx.fillStyle = a === 0 ? '#ffb14a' : '#5cf5d8'
      ctx.fill()
    }

    // Ribbons: ten twisted elliptical wires, three fine filaments each.
    const RIBBONS = 10
    const LINES = 3
    const SEGMENTS = 132
    for (let k = 0; k < RIBBONS; k++) {
      for (let j = 0; j < LINES; j++) {
        const detail = j - 1
        const baseU = k * 0.103 + time * 0.014 + j * 0.06 + 0.075 * Math.sin(time * 0.17 + k * 0.3)
        const alpha = j === 1 ? 0.82 : j === 0 ? 0.48 : 0.6
        const grad = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R)
        grad.addColorStop(0, ink(baseU, alpha))
        grad.addColorStop(0.48, ink(baseU + 0.33, alpha))
        grad.addColorStop(1, ink(baseU + 0.66, alpha))
        ctx.beginPath()
        for (let i = 0; i <= SEGMENTS; i++) {
          const u = (i / SEGMENTS) * TAU + k * 0.31
          const p = pointOn(k, u, detail)
          if (i === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        }
        ctx.closePath()
        ctx.strokeStyle = grad
        ctx.lineWidth = j === 1 ? 1.18 : 0.64
        ctx.shadowBlur = j === 1 && k % 2 === 0 ? 13 : 0
        ctx.shadowColor = ink(baseU, 0.75)
        ctx.stroke()
      }
    }
    ctx.shadowBlur = 0

    // Pearl markers riding selected ribbons
    for (let p = 0; p < 11; p++) {
      const k = (p * 3 + 1) % RIBBONS
      const drift = (0.4 + (p % 3) * 0.11) * (p % 2 ? -1 : 1)
      const u = time * drift + p * 1.31 + bend * 0.35
      const pt = pointOn(k, u, (p % 3) - 1)
      const pearl = 2 + (p % 4 === 0 ? 1.7 : 0.2) + Math.sin(time * 1.4 + p) * 0.45
      const hueU = k * 0.103 + time * 0.014 + p * 0.06
      const haloRadius = 17 + pearl * 3.2
      const halo = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, haloRadius)
      halo.addColorStop(0, 'rgba(255,255,255,0.98)')
      halo.addColorStop(0.13, ink(hueU, 0.9))
      halo.addColorStop(0.4, ink(hueU, 0.28))
      halo.addColorStop(1, ink(hueU, 0))
      ctx.fillStyle = halo
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, haloRadius, 0, TAU)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pearl, 0, TAU)
      ctx.fill()
      if (p % 4 === 0) {
        ctx.beginPath()
        ctx.ellipse(pt.x, pt.y, pearl * 4.6, pearl * 1.8, time * 0.45 + p, 0, TAU)
        ctx.lineWidth = 0.8
        ctx.strokeStyle = ink(hueU, 0.52)
        ctx.stroke()
      }
    }

    // Center sight
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = 'rgba(214, 233, 255, 0.22)'
    ctx.lineWidth = 0.8
    ctx.beginPath()
    ctx.moveTo(cx - 7, cy)
    ctx.lineTo(cx + 7, cy)
    ctx.moveTo(cx, cy - 7)
    ctx.lineTo(cx, cy + 7)
    ctx.stroke()
  }

  function resize() {
    const rect = canvas.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    width = rect.width
    height = rect.height
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    draw()
  }

  function frame(now) {
    if (!running) return
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
    last = now
    time += dt
    draw()
    raf = requestAnimationFrame(frame)
  }

  function start() {
    if (running || reducedMotion || document.hidden || !heroInView) return
    running = true
    last = 0
    raf = requestAnimationFrame(frame)
  }

  function stop() {
    running = false
    if (raf) cancelAnimationFrame(raf)
    raf = 0
  }

  const onPointerMove = (event) => {
    if (reducedMotion) return
    const rect = canvas.getBoundingClientRect()
    pointer.tx = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1)
    pointer.ty = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1)
  }

  const onPointerDown = (event) => {
    if (reducedMotion) return
    pointer.energy = 1
    onPointerMove(event)
  }

  const onPointerLeave = () => {
    pointer.tx = 0
    pointer.ty = 0
  }

  const onKeyDown = (event) => {
    if (reducedMotion) return
    const step = 0.24
    let dx = 0
    let dy = 0
    if (event.key === 'ArrowLeft') dx = -step
    else if (event.key === 'ArrowRight') dx = step
    else if (event.key === 'ArrowUp') dy = -step
    else if (event.key === 'ArrowDown') dy = step
    else if (event.key === 'Escape' || event.key === '0') { pointer.tx = 0; pointer.ty = 0; return }
    else return
    event.preventDefault()
    pointer.tx = clamp(pointer.tx + dx, -1, 1)
    pointer.ty = clamp(pointer.ty + dy, -1, 1)
    pointer.energy = 0.7
  }

  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('pointercancel', onPointerLeave)
  canvas.addEventListener('keydown', onKeyDown)

  const art = $('#hero-art')
  const artObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      heroInView = entry.isIntersecting
      sync()
    }
  }, { threshold: 0.02 })
  if (art) artObserver.observe(art)

  const sizeObserver = new ResizeObserver(resize)
  sizeObserver.observe(canvas)

  function sync() {
    if (reducedMotion || document.hidden || !heroInView) {
      stop()
      if (!document.hidden && reducedMotion) draw()
    } else {
      start()
    }
  }

  resize()
  sync()
  return { sync, resize }
}

/* ────────────────────────────────────────────────────────────
   Boot
   ──────────────────────────────────────────────────────────── */

const yearEl = $('#year')
if (yearEl) yearEl.textContent = String(new Date().getFullYear())

const hero = initHero()

// Initial paint of the code pane and the first recipe.
tabs.forEach((tab, i) => {
  const selected = i === 0
  tab.classList.toggle('is-active', selected)
  tab.setAttribute('aria-selected', String(selected))
  tab.tabIndex = selected ? 0 : -1
})
renderCode()
stageEl.setAttribute('aria-labelledby', 'tab-hex')
badgeText.textContent = 'RECIPE 01 / LIVE'
hintEl.textContent = DEMOS[0].hint
easeSelect.value = currentEase
tempoSelect.value = '1'
mountDemo()

// If the studio is already in view on load the observer fires immediately;
// otherwise playback waits until the visitor scrolls to it.
window.requestAnimationFrame(() => syncPlaybackToVisibility())

import './particles.js'
