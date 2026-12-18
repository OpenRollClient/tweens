import { measureTweens } from './benchmark.js'

const canvas = document.querySelector('#stars')
const ctx = canvas.getContext('2d', { alpha: false })
const { width, height } = canvas
const timing = document.querySelector('#timing')
const buttons = [...document.querySelectorAll('[data-count]')]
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

function draw(stars) {
  prepare(stars.length)
  rgba.set(backdrop)
  const size = stars.length <= 100 ? 6 : stars.length <= 1000 ? 3 : 2
  const brightness = stars.length === 100000 ? 0.25 : 0.78
  for (let k = 0; k < 4; k++) {
    const [red, green, blue] = palette[k]
    for (let i = k; i < stars.length; i += 4) {
      const angle = (stars[i].phase * 8192) & 8191
      const x = orbitX[i] * cos[angle] - orbitY[i] * sin[angle]
      const y = orbitX[i] * sin[angle] + orbitY[i] * cos[angle]
      const dx = width / 2 + 479 * x + 54 * y
      const dy = height / 2 + 179 * y - 101 * x + depth[i]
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

draw(Array.from({ length: 1000 }, (_, i) => ({phase: (i * 137 % 10000) / 10000})))
timing.textContent = 'Static preview · Choose a workload to start.'
function metrics({frames, fps, median, p95, drawMs, ready}) {
  timing.textContent = ready !== undefined ? `Preparing ${ready.toLocaleString()} tweens…` :
    `${frames}/120 frames · ${fps.toFixed(1)} FPS\nSeek median ${median.toFixed(3)} ms\nP95 ${p95.toFixed(3)} ms · Draw ${drawMs.toFixed(3)} ms`
}
stop.onclick = () => job?.abort()
document.addEventListener('visibilitychange', () => { if (document.hidden) job?.abort() })
for (const button of buttons) button.onclick = async () => {
  if (job) return
  const count = Number(button.dataset.count)
  timing.textContent = 'Preparing…'
  job = new AbortController()
  buttons.forEach(b => { b.disabled = true })
  button.classList.add('active')
  stop.disabled = false
  try {
    const result = await measureTweens(count, job.signal, metrics, draw)
    metrics(result)
    const row = document.querySelector('#run-' + count) || runs.insertRow()
    row.id = 'run-' + count
    row.replaceChildren()
    const {fps, median, p95, drawMs} = result
    for (const value of [count.toLocaleString(), fps.toFixed(1), ...[median,p95,drawMs].map(n => n.toFixed(3) + ' ms')]) {
      row.insertCell().textContent = value
    }
  } catch (error) {
    timing.textContent = job.signal.aborted ? 'Stopped. Choose a workload to restart.' : 'Test failed. ' + error.message
  } finally {
    buttons.forEach(b => { b.disabled = false })
    button.classList.remove('active')
    stop.disabled = true
    job = undefined
  }
}
