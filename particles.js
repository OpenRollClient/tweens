import { measureTweens } from './benchmark.js'

import { createField } from './webgl.js'
const renderer = document.querySelector('#renderer')
const gpuCanvas = document.querySelector('#gl-stars')
const save = document.querySelector('#export-runs')
const history = []
let gpu
save.onclick = () => {
  const data = { version: '0.2.0', warmupFrames: 12, runs: history }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type:'application/json' }))
  link.download = 'tweens-0.2.0-results.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const canvas = document.querySelector('#stars')
const ctx = canvas.getContext('2d', { alpha: false })
const { width, height } = canvas
const timing = document.querySelector('#timing')
const buttons = [...document.querySelectorAll('[data-count]')]
const suite = document.querySelector('#suite')
const stop = document.querySelector('#stop-test')
const runs = document.querySelector('#runs')
let job

const pixels = ctx.createImageData(width, height)
const rgba = pixels.data
const palette = [[96,245,220],[118,150,255],[255,171,118],[184,135,255]]
const backdrop = new Uint8ClampedArray(rgba.length)
for (let i = 0; i < backdrop.length; i += 4) {
  backdrop[i] = 6
  backdrop[i+1] = 9
  backdrop[i+2] = 22
  backdrop[i+3] = 255
}

// Cache the fixed orbit geometry. Each handle still supplies its own angle.
const orbitX = new Float32Array(100000)
const orbitY = new Float32Array(100000)
const depth = new Float32Array(100000)
const sin = new Float32Array(8192)
const cos = new Float32Array(8192)
for (let j = 0; j < sin.length; j++) {
  sin[j] = Math.sin(j * Math.PI * 2 / sin.length)
  cos[j] = Math.cos(j * Math.PI * 2 / sin.length)
}
let built = 0
function prepare(count) {
  for (let i = built; i < count; i++) {
    const radius = Math.sqrt((i * 0.618033989) % 1)
    const angle = (Math.sin(i * 41.1) * 0.043 - (i * 137 % 10000) / 10000) * Math.PI * 2 + radius * 5 + (i % 4) * Math.PI / 2
    orbitX[i] = radius * Math.cos(angle)
    orbitY[i] = radius * Math.sin(angle)
    depth[i] = Math.sin(i * 7.21) * 12
  }
  built = Math.max(count, built)
}

const xy = new Float32Array(200000)
function draw(stars) {
  prepare(stars.length)
  for (let i = 0; i < stars.length; i++) {
    const angle = (stars[i].phase * 8192) & 8191
    const x = orbitX[i] * cos[angle] - orbitY[i] * sin[angle]
    const y = orbitX[i] * sin[angle] + orbitY[i] * cos[angle]
    const dx = width / 2 + 479 * x + 54 * y
    const dy = height / 2 + 179 * y - 101 * x + depth[i]
    xy[2 * i] = dx
    xy[2 * i + 1] = dy
  }
  const size = stars.length <= 100 ? 6 : stars.length <= 1000 ? 3 : 2
  const brightness = stars.length === 100000 ? 0.25 : 0.78
  if (renderer.value === 'webgl') return gpu(xy, stars.length, size, brightness)
  rgba.set(backdrop)
  for (let k = 0; k < 4; k++) {
    const [red, green, blue] = palette[k]
    for (let i = k; i < stars.length; i += 4) {
      const dx = xy[2 * i], dy = xy[2 * i + 1]
      for (let row = 0; row < size; row++) {
        let offset = (((dy | 0) + row) * width + (dx | 0)) * 4
        for (let col = 0; col < size; col++, offset += 4) {
          rgba[offset] += red * brightness
          rgba[offset+1] += green * brightness
          rgba[offset+2] += blue * brightness
        }
      }
    }
  }
  ctx.putImageData(pixels, 0, 0)
}

const preview = Array.from({ length: 1000 }, (_, i) => ({phase: (i * 137 % 10000) / 10000}))
function chooseRenderer() {
  if (renderer.value === 'webgl' && !gpu) {
    try { gpu = createField(gpuCanvas) } catch (error) {
      renderer.value = 'canvas'
      timing.textContent = 'WebGL 2 unavailable. Canvas 2D selected.'
    }
  }
  canvas.hidden = renderer.value !== 'canvas'
  gpuCanvas.hidden = renderer.value !== 'webgl'
}
renderer.onchange = () => {
  timing.textContent = renderer.value === 'headless' ? 'Only tween updates will run.' : 'Preview · Pick a count to start.'
  chooseRenderer()
  if (renderer.value !== 'headless') draw(preview)
}
renderer.value = 'canvas'
draw(preview)
timing.textContent = 'Static preview · Choose a workload to start.'
function metrics({frames, fps, median, p95, drawMs, ready}) {
  timing.textContent = ready !== undefined ? `Preparing ${ready.toLocaleString()} tweens…` :
    `${frames}/120 frames · ${fps.toFixed(1)} FPS\nSeek median ${median.toFixed(3)} ms\nP95 ${p95.toFixed(3)} ms · Draw ${drawMs.toFixed(3)} ms`
}
stop.onclick = () => job?.abort()
document.addEventListener('visibilitychange', () => { if (document.hidden) job?.abort() })
for (const button of [...buttons, suite]) button.onclick = async () => {
  if (job) return
  const counts = button === suite
    ? Array.from({ length: 5 }, () => buttons.map(b => Number(b.dataset.count))).flat()
    : [Number(button.dataset.count)]
  suite.disabled = true
  timing.textContent = 'Preparing…'
  renderer.disabled = true
  const mode = renderer.value
  job = new AbortController()
  buttons.forEach(b => { b.disabled = true })
  button.classList.add('active')
  stop.disabled = false
  try {
    for (const [index, count] of counts.entries()) {
      const report = data => {
        metrics(data)
        if (button === suite) timing.textContent = 'Run ' + (index + 1) + '/20 · ' + count.toLocaleString() + ' tweens · ' + timing.textContent
      }
      const result = await measureTweens(count, job.signal, report, mode === 'headless' ? undefined : draw)
      report(result)
      history.push({ renderer:mode, count, ...result })
      if (history.length > 60) history.shift()
      save.disabled = false
      const row = document.querySelector('#run-' + mode + count) || runs.insertRow()
      row.id = 'run-' + mode + count
      row.replaceChildren()
      const {fps, median, p95, drawMs} = result
      for (const value of [renderer.selectedOptions[0].text, count.toLocaleString(), fps.toFixed(1), ...[median,p95,drawMs].map(n => n.toFixed(3) + ' ms')]) {
        row.insertCell().textContent = value
      }
    }
    if (button === suite) timing.textContent = '20 runs complete. Save JSON to keep every sample.'
  } catch (error) {
    timing.textContent = job.signal.aborted ? 'Stopped. Choose a workload to restart.' : 'Test failed. ' + error.message
  } finally {
    buttons.forEach(b => { b.disabled = false })
    button.classList.remove('active')
    suite.disabled = false
    stop.disabled = true
    renderer.disabled = false
    job = undefined
  }
}
