import { createTimeline } from "../dist/browser.js";

export function setup(root, { ease, speed = 1, onUpdate } = {}) {
  root.innerHTML = `
    <svg viewBox="0 0 640 460" width="100%" height="100%" style="display:block;touch-action:none;user-select:none" role="img" aria-label="Glowing amber comet on a quadratic cyan path">
      <defs>
        <filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <radialGradient id="comet"><stop offset="0" stop-color="#fffbe6"/><stop offset=".35" stop-color="#fdcf58"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="640" height="460" fill="#070b18" fill-opacity=".82"/>
      <ellipse cx="320" cy="240" rx="300" ry="190" fill="#111a33" opacity=".35"/>
      <path id="guides" fill="none" stroke="#a78bfa" stroke-width="2" stroke-dasharray="7 8" opacity=".75"/>
      <path id="track" fill="none" stroke="#22d3ee" stroke-width="4" stroke-linecap="round" filter="url(#glow)"/>
      <polyline id="tail" fill="none" stroke="#fb923c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow)" opacity=".65"/>
      <circle id="comet" r="14" fill="url(#comet)" filter="url(#glow)"/>
      <circle id="ctrl" r="9" fill="#8b5cf6" stroke="#ede9fe" stroke-width="2" filter="url(#glow)" tabindex="0" role="slider" aria-valuemin="12" aria-valuemax="628" aria-label="Curve control point" style="cursor:grab;outline:none"/>
    </svg>`;
  const svg = root.querySelector("svg"), track = root.querySelector("#track"), guides = root.querySelector("#guides");
  const tail = root.querySelector("#tail"), comet = root.querySelector("#comet"), ctrl = root.querySelector("#ctrl");
  const p0 = [80, 350], p1 = [320, 72], p2 = [560, 310], state = { t: 0 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const at = t => { const u = 1 - t; return [u*u*p0[0] + 2*u*t*p1[0] + t*t*p2[0], u*u*p0[1] + 2*u*t*p1[1] + t*t*p2[1]]; };
  function draw() {
    const t = clamp(state.t, 0, 1), [x, y] = at(t);
    track.setAttribute("d", `M ${p0[0]} ${p0[1]} Q ${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]}`);
    guides.setAttribute("d", `M ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]}`);
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push(at(Math.max(0, t - i * 0.015)).map(v => v.toFixed(1)).join(","));
    tail.setAttribute("points", pts.join(" "));
    comet.setAttribute("cx", x); comet.setAttribute("cy", y);
    ctrl.setAttribute("cx", p1[0]); ctrl.setAttribute("cy", p1[1]);
    ctrl.setAttribute("aria-valuenow", Math.round(p1[0])); ctrl.setAttribute("aria-valuetext", p1.map(Math.round).join(", "));
  }
  const move = (dx, dy) => { p1[0] = clamp(p1[0] + dx, 12, 628); p1[1] = clamp(p1[1] + dy, 12, 448); draw(); };
  ctrl.addEventListener("pointerdown", e => {
    e.preventDefault();
    ctrl.setPointerCapture?.(e.pointerId);
    ctrl.focus?.({ preventScroll: true });
    ctrl.style.cursor = "grabbing";
  });
  ctrl.addEventListener("pointermove", e => {
    if (!ctrl.hasPointerCapture?.(e.pointerId)) return;
    const r = svg.getBoundingClientRect();
    p1[0] = clamp((e.clientX - r.left) * 640 / r.width, 12, 628);
    p1[1] = clamp((e.clientY - r.top) * 460 / r.height, 12, 448);
    draw();
  });
  const release = e => { if (ctrl.hasPointerCapture?.(e.pointerId)) ctrl.releasePointerCapture?.(e.pointerId); ctrl.style.cursor = "grab"; };
  ctrl.addEventListener("pointerup", release);
  ctrl.addEventListener("pointercancel", release);
  ctrl.addEventListener("keydown", e => {
    const d = e.shiftKey ? 24 : 8;
    const keys = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    if (!keys[e.key]) return;
    e.preventDefault();
    move(...keys[e.key]);
  });
  const timeline = createTimeline({
    autoplay: false,
    onUpdate() { draw(); onUpdate?.(); }
  }).add(state, { t: [0, 1], duration: 2800 / speed, ease }, 0);
  draw();
  return { timeline, dispose() { timeline.cancel?.(); root.replaceChildren(); } };
}
