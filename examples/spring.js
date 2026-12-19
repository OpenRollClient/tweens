import { createTimeline } from '../dist/browser.js'

export function setup(root, {ease='outElastic', speed=1, onUpdate}={}) {
  root.innerHTML = `<div style="width:100%;text-align:center">
    <svg viewBox="0 0 640 320" width="100%" aria-label="Elastic return" role="img">
      <path d="M80 160H560" stroke="#75899e" stroke-dasharray="2 7"/>
      <circle cx="420" cy="160" r="42" stroke="#ffd086" fill="none"/>
      <path stroke="#55e5df" stroke-width="3" fill="none"/>
      <circle cx="180" cy="160" r="23" fill="#69ffeb"/>
    </svg>
    <label>Target <input type="range" min="100" max="500" value="420"/></label>
  </div>`
  const input = root.querySelector('input')
  const [goal, bead] = root.querySelectorAll('circle')
  const coil = root.querySelectorAll('path')[1]
  const state = {t:0}
  let start = 180, end = 420, x = start
  function draw() {
    x = start + (end-start)*state.t
    goal.setAttribute('cx', end)
    bead.setAttribute('cx', x)
    let d = 'M40 160'
    for(let i=1;i<24;i++) d += ' L'+(40+i*(x-40)/24)+' '+(i%2 ? 144 : 176)
    coil.setAttribute('d', d+' L'+x+' 160')
    onUpdate?.()
  }
  const timeline = createTimeline({autoplay:false,onUpdate:draw})
    .add(state,{t:[0,1],duration:1700/speed,ease},0)
  input.oninput = () => {
    start = x
    end = input.valueAsNumber
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timeline.pause()
      timeline.seek(timeline.duration)
      draw()
    } else timeline.restart()
  }
  draw()
  return {timeline,dispose(){timeline.cancel();root.replaceChildren()}}
}
