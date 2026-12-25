/* 攀岩 3D 组件网页元素。用法：
     <script src="/climb3d/element.js"></script>
     <climb-move kp="kp-flagging"></climb-move>      按知识点显示（一个知识点可以有几种变体）
     <climb-move move="drop-knee"></climb-move>      只显示某一个动作
   其余文件和 three.min.js 会在组件快滚动到时才加载；颜色跟随网站的 --color-* 变量。 */
(() => {
if (customElements.get('climb-move')) return;
const C = window.Climb3D = window.Climb3D || {}, self = document.currentScript, base = self ? self.src.replace(/[^/]*$/, '') : '/climb3d/';
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = () => no(new Error('加载失败：' + src)); document.head.append(s); });
const FILES = ['hand', 'tracks', 'moves', 'moves-feet', 'moves-body', 'moves-dynamic', 'moves-terrain', 'moves-hands'];
let ready; const boot = () => ready = ready || (async () => {
  if (!window.THREE) await load(base + 'three.min.js');
  if (!C.rig) await load(base + 'rig.js'); if (!C.createView) await load(base + 'view.js');
  if (!C.moves) for (const f of FILES) await load(base + f + '.js');
  C.view = C.createView(window.THREE, C.rig);
})();

const VIEWS = [['auto', '自动'], ['back', '背面', 0, 6], ['side', '侧面', 88, 4], ['in', '墙内', 180, 4], ['top', '俯视', 25, 70]], SPEED = [.5, 1, .25];
const LIGHT = { bg: '#dde3d3', floor: '#b4bfa8', wall: '#86ab91', nut: '#4f7a5e', pad: '#a08c6c', ground: '#a9bfae' }, DARK = { dark: 1, bg: '#1b2420', floor: '#2c3a32', wall: '#4d7560', nut: '#2f4d3c', pad: '#6b5c45', ground: '#6d8a78' };
const CSS = `
:host{display:block;container-type:inline-size;color:var(--color-text-primary,#2f332f);font:15px/1.6 var(--font-sans,"PingFang SC","Microsoft YaHei",system-ui,sans-serif)}
*{box-sizing:border-box;min-width:0}
.box{border:1px solid var(--color-stone-border,#ded4c6);border-radius:12px;overflow:hidden;background:var(--color-stone-card,#fff)}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;min-height:44px;padding:0 12px;border-radius:9px;white-space:nowrap}
button:focus-visible,canvas:focus-visible,input:focus-visible{outline:3px solid var(--color-forest,#4a7c59);outline-offset:-3px}
[aria-pressed=true],[aria-current=true]{background:var(--color-forest,#4a7c59)!important;color:var(--color-stone-card,#fff)!important;font-weight:600}
.tabs{display:flex;gap:4px;padding:6px}.tabs button{flex:1;padding:0 4px}.tabs[hidden]{display:none}
.stage{position:relative;aspect-ratio:1/1;max-height:max(270px,calc(100svh - 400px));width:100%;background:#dde3d3}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab}
.msg{position:absolute;inset:0;display:grid;place-items:center;padding:20px;text-align:center;color:#2f332f}
.msg[hidden]{display:none}
.num{position:absolute;left:10px;top:10px;padding:3px 11px;border-radius:99px;background:var(--color-stone-card,#fff);font-size:14px;font-variant-numeric:tabular-nums}
.num::before{content:"";display:inline-block;width:9px;height:9px;border-radius:9px;margin-right:7px;background:#ff3d6e}.num.ok::before{background:#18a058}.num.plain::before{display:none}.num[hidden]{display:none}
.views{position:absolute;left:8px;right:8px;bottom:8px;display:flex;justify-content:center;gap:2px}
.views button{background:color-mix(in srgb,var(--color-stone-card,#fff) 88%,transparent);border-radius:0;padding:0 12px}.views button:first-child{border-radius:9px 0 0 9px}.views button:last-child{border-radius:0 9px 9px 0}
.ph{display:flex;gap:4px;padding:8px 8px 0}.ph button{flex:1;position:relative;overflow:hidden;padding:4px 2px 6px;font-size:14px;line-height:1.25;white-space:normal;text-wrap:balance;background:var(--color-stone-sidebar,#efe8dc)}
.ph i{position:absolute;left:0;bottom:0;height:4px;width:0;background:var(--color-amber,#c45b52)}
input{display:block;width:calc(100% - 16px);height:32px;margin:0 8px;accent-color:var(--color-forest,#4a7c59)}
.txt{padding:4px 14px 6px;min-height:7.6em}.txt p{margin:0 0 6px}.cue{font-size:16px}.err{font-size:14px;color:var(--color-text-secondary,#70736d)}
.bar{display:flex;gap:6px;padding:0 8px 8px}.bar button{flex:1;padding:0 4px;font-size:14px;background:var(--color-stone-sidebar,#efe8dc)}
@container (max-width:359px){.views button{padding:0 9px;font-size:14px}.ph button{font-size:13px}}`;
const HTML = `<style>${CSS}</style><div class="box"><div class="tabs" role="group" aria-label="变体" hidden></div>
<div class="stage"><canvas tabindex="0" role="img" aria-label="3D 动作演示，左右拖动可以旋转"></canvas><div class="msg">正在加载 3D 小人…</div><div class="num" hidden></div><div class="views" role="group" aria-label="视角"></div></div>
<div class="ph" role="group" aria-label="动作分段"></div><input type="range" min="0" max="1000" value="0" aria-label="动作进度">
<div class="txt"><p class="cue"></p><p class="err"></p></div>
<div class="bar"><button data-a="play"></button><button data-a="speed" aria-label="播放速度"></button><button data-a="loop" aria-pressed="false">循环本段</button><button data-a="mark" aria-pressed="true">辅助线</button></div></div>`;

const shown = new Set(); let last = 0, raf = 0;
const loop = now => { raf = shown.size ? requestAnimationFrame(loop) : 0; const dt = Math.min(.05, (now - last) / 1000); last = now; for (const e of shown) e.tick(dt); };
const wake = () => { if (!raf && shown.size) { last = performance.now(); raf = requestAnimationFrame(loop); } };

class ClimbMove extends HTMLElement {
  static get observedAttributes() { return ['kp', 'move']; }
  attributeChangedCallback() { if (this.live) this.setup(); }
  connectedCallback() {
    if (!this.shadowRoot) {
      const r = this.attachShadow({ mode: 'open' }); r.innerHTML = HTML; const q = s => r.querySelector(s);
      Object.assign(this, { q, cv: q('canvas'), t: 0, sp: 0, seg: false, mark: true, vw: 'auto', cam: null, wait: 0, on: !matchMedia('(prefers-reduced-motion:reduce)').matches });
      q('.views').innerHTML = VIEWS.map(v => `<button data-v="${v[0]}">${v[1]}</button>`).join(''); this.bind();
    }
    this.near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.near.disconnect(); boot().then(() => this.start(), e => this.fail(e)); } }, { rootMargin: '600px' }); this.near.observe(this);
  }
  disconnectedCallback() { shown.delete(this); for (const o of [this.near, this.io, this.ro, this.mo]) o && o.disconnect(); this.live = false; }
  fail(e) { console.error(e); const m = this.q('.msg'); m.hidden = false; m.textContent = '这台设备打不开 3D 画面，可以先看文字和插图。'; }
  start() {
    if (!this.isConnected || this.live) return;
    try { this.live = true; this.setup(); } catch (e) { return this.fail(e); }
    this.ro = new ResizeObserver(() => { this.dirty = true; }); this.ro.observe(this.cv);
    this.mo = new MutationObserver(() => { this.pal = null; this.dirty = true; }); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    this.io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { shown.add(this); this.pal = null; this.dirty = true; wake(); } else shown.delete(this); }, { threshold: .15 }); this.io.observe(this.q('.stage'));
  }
  setup() {
    const ids = this.getAttribute('move') ? [this.getAttribute('move')] : C.moves.KP[this.getAttribute('kp')] || [];
    if (!ids.length) { this.hidden = true; return; } this.hidden = false; this.ids = ids; const tb = this.q('.tabs'); tb.hidden = ids.length < 2;
    tb.innerHTML = ids.map(id => `<button data-m="${id}">${C.moves.name(id)}</button>`).join(''); this.pick(ids[0]); this.q('.msg').hidden = true;
  }
  pick(id) {
    this.m = C.moves.get(id); this.t = 0; this.wait = 0; this.now = -1; this.cam = this.tg = null;
    this.q('.ph').innerHTML = this.m.phases.map((p, i) => `<button data-i="${i}">${p.name}<i></i></button>`).join(''); this.ui();
  }
  ui() {
    const a = (s, f) => this.shadowRoot.querySelectorAll(s).forEach(b => b.setAttribute('aria-pressed', f(b)));
    a('.tabs button', b => b.dataset.m === this.m.id); a('.views button', b => b.dataset.v === this.vw); a('[data-a=loop]', () => this.seg); a('[data-a=mark]', () => this.mark);
    this.q('[data-a=play]').textContent = this.on ? '暂停' : '播放'; this.q('[data-a=speed]').textContent = SPEED[this.sp] + ' 倍'; this.dirty = true;
  }
  phase() { let i = 0; this.m.phases.forEach((p, k) => { if (this.t >= p.t0 - 1e-4) i = k; }); return i; }
  end(i) { return i + 1 < this.m.phases.length ? this.m.phases[i + 1].t0 : this.m.T; }
  bind() {
    const r = this.shadowRoot, cv = this.cv;
    r.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !this.live) return; const d = b.dataset;
      if (d.m) this.pick(d.m); else if (d.v) { this.vw = d.v; } else if (d.i) { this.t = this.m.phases[d.i].t0; this.wait = 0; }
      else if (d.a === 'play') this.on = !this.on; else if (d.a === 'speed') this.sp = (this.sp + 1) % SPEED.length; else if (d.a === 'loop') { this.seg = !this.seg; if (this.seg) this.on = true; } else if (d.a === 'mark') this.mark = !this.mark;
      this.ui();
    });
    this.q('input').addEventListener('input', e => { if (!this.live) return; this.on = false; this.t = Math.min(e.target.value / 1000 * this.m.T, this.m.T - .001); this.ui(); });
    let g = null; cv.addEventListener('pointerdown', e => { g = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!g || !this.cam) return; const x = e.clientX - g[0], y = e.clientY - g[1]; if (this.vw !== 'free' && Math.abs(x) + Math.abs(y) < 5) return; g = [e.clientX, e.clientY]; this.turn(-x * .45, y * .35); });
    for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => { g = null; });
    cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, 6], ArrowDown: [0, -6] }[e.key]; if (k && this.cam) { e.preventDefault(); this.turn(...k); } else if (e.key === ' ') { e.preventDefault(); this.q('[data-a=play]').click(); } });
  }
  turn(a, b) { const c = this.cam; c.az += a; c.el = Math.max(-12, Math.min(80, c.el + b)); if (this.vw !== 'free') { this.vw = 'free'; this.ui(); } this.dirty = true; }
  palette() { const v = getComputedStyle(this).getPropertyValue('--color-stone-card').trim() || '#fff', x = document.createElement('canvas').getContext('2d'); x.fillStyle = v; const h = x.fillStyle, n = parseInt(h.slice(1), 16); return h[0] === '#' && ((n >> 16) * 3 + (n >> 8 & 255) * 6 + (n & 255)) / 10 < 110 ? DARK : LIGHT; }
  tick(dt) {
    if (!this.live || (!this.on && !this.dirty)) return; const m = this.m;
    if (this.on) {
      const i = this.phase(), a = this.seg ? m.phases[i].t0 : 0, b = (this.seg ? this.end(i) : m.T) - .001;
      if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.t = a; } } else { this.t += dt * SPEED[this.sp]; if (this.t >= b) { this.t = b; this.wait = .5; } }
    }
    this.draw(dt);
  }
  draw(dt) {
    const m = this.m, i = this.phase(), p = m.phases[i], V = VIEWS.find(v => v[0] === this.vw), fit = 1.0;
    const want = this.vw === 'free' ? { az: this.cam.az, el: this.cam.el, dist: 1 } : this.vw === 'auto' ? { az: p.cam[0], el: p.cam[1], dist: p.cam[2] } : { az: V[2], el: V[3], dist: 1 };
    if (!this.cam) this.cam = { ...want }; const c = this.cam, k = this.on || dt ? 1 - Math.exp(-dt * 4) : 1, da = ((want.az - c.az + 540) % 360 + 360) % 360 - 180;
    c.az += da * k; c.el += (want.el - c.el) * k; c.dist += (want.dist * fit - c.dist) * k;
    this.dirty = Math.abs(da) > .1 || Math.abs(want.el - c.el) > .1 || Math.abs(want.dist - c.dist) > .003;
    const cv = this.cv, r = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * r)), h = Math.max(1, Math.round(cv.clientHeight * r)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    this.pal = this.pal || this.palette(); if (C.view.pal !== this.pal) { C.view.theme(this.pal); C.view.pal = this.pal; }
    const fk = this.vw === 'auto' ? p.cam[3] : 'body', ft = C.view.focus(m, this.t, fk); this.tg = this.tg ? this.tg.map((x, i) => x + (ft[i] - x) * k) : ft; if (this.tg.some((x, i) => Math.abs(x - ft[i]) > .003)) this.dirty = true;
    const J = C.view.draw(m, this.t, c, this.tg, w, h, { mark: this.mark }); cv.getContext('2d').drawImage(C.view.canvas, 0, J.y0, w, h, 0, 0, w, h);
    if (this.now !== i) { this.now = i; this.q('.cue').textContent = p.cue; this.q('.err').textContent = '常见错误：' + p.err; this.shadowRoot.querySelectorAll('.ph button').forEach((b, j) => b.setAttribute('aria-current', j === i)); }
    this.shadowRoot.querySelectorAll('.ph i').forEach((e, j) => { e.style.width = (j < i ? 100 : j > i ? 0 : (this.t - p.t0) / (this.end(i) - p.t0) * 100) + '%'; });
    const s = this.q('input'); if (this.on || this.shadowRoot.activeElement !== s) s.value = this.t / m.T * 1000;
    const n = this.q('.num'); n.hidden = !this.mark; n.classList.toggle('ok', !!J.gauge.ok); n.classList.toggle('plain', J.gauge.ok === undefined); /* 没有达标判断的读数（手部）不显示圆点 */ const x = J.gauge.txt; if (!x) n.hidden = true; if (n.textContent !== x) n.textContent = x;
  }
}
customElements.define('climb-move', ClimbMove);
})();
