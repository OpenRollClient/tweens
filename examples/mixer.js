import { createTimeline } from "../dist/browser.js";
export function setup(root, { ease = "inOutSine", speed = 1, onUpdate } = {}) {
  root.innerHTML = `
    <div style="width:100%"><svg style="max-height:350px" viewBox="0 0 640 460" width="100%" role="img" aria-label="Mixer sequencer">
      <rect width="640" height="460" rx="22" fill="#0b1020"/>
      <text x="32" y="42" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="20" font-weight="700">Mixer</text>
      <g stroke="#1e293b" stroke-width="2" stroke-linecap="round">
        <line x1="110" y1="160" x2="590" y2="160"/><line x1="110" y1="250" x2="590" y2="250"/><line x1="110" y1="340" x2="590" y2="340"/>
      </g>
      <g font-family="system-ui,sans-serif" font-size="13" font-weight="700">
        <text x="32" y="165" fill="#22d3ee">CYAN →</text>
        <text x="32" y="255" fill="#8b5cf6">VIOLET ←</text>
        <text x="32" y="345" fill="#f59e0b">AMBER →</text>
      </g>
      <g id="cyanHead" class="head cyan" data-reverse="false"><line y1="112" y2="382" stroke="#22d3ee" stroke-width="2" opacity=".4"/><circle cy="160" r="13" fill="#22d3ee"/></g>
      <g id="violetHead" class="head violet reverse" data-reverse="true"><line y1="112" y2="382" stroke="#8b5cf6" stroke-width="2" opacity=".4"/><circle cy="250" r="13" fill="#8b5cf6"/></g>
      <g id="amberHead" class="head amber" data-reverse="false"><line y1="112" y2="382" stroke="#f59e0b" stroke-width="2" opacity=".4"/><circle cy="340" r="13" fill="#f59e0b"/></g>
    </svg>
    <label for="overlap" style="display:flex;gap:10px;align-items:center;justify-content:center;margin-top:10px;font:600 14px system-ui,sans-serif">Overlap <input id="overlap" type="range" min="0" max="1" step="0.01" value="0.35"> <output id="overlapOut">35%</output></label></div>
  `;
  const overlapInput = root.querySelector("#overlap");
  const overlapOut = root.querySelector("#overlapOut");
  const heads = ["cyan", "violet", "amber"].map((name) => root.querySelector(`#${name}Head`));
  const state = { t: 0 };
  let overlap = Number(overlapInput.value);
  const draw = () => {
    const t = Math.min(1, Math.max(0, state.t));
    const gap = 1 - overlap;
    const phases = [0,1,2].map(i => Math.max(0,Math.min(1,t*(1+2*gap)-i*gap)));
    const dirs = [1, -1, 1];
    heads.forEach((head, i) => {
      const p = phases[i], x = dirs[i] === 1 ? 110 + p * 480 : 590 - p * 480;
      head.setAttribute("transform", `translate(${x} 0)`);
    });
  };
  overlapInput.addEventListener("input", () => { overlap = Number(overlapInput.value); overlapOut.textContent = `${Math.round(overlap * 100)}%`; draw(); onUpdate?.(); });
  const timeline = createTimeline({ autoplay: false, onUpdate() { draw(); onUpdate?.(); } }).add(state, { t: [0, 1], duration: 2700 / speed, ease }, 0);
  draw();
  return { timeline, dispose() { timeline.cancel(); root.innerHTML = ""; } };
}
