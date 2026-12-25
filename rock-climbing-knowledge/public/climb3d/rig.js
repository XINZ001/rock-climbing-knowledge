/* 攀岩 3D 组件（1/4）骨架与运动学：不依赖渲染，可单独在 node 里检查。沿用「Dyno 动作拆解」的骨架，
   新增：脚尖朝向 dirL/dirR、膝盖与手肘朝向 kneeL/kneeR、elbowL/elbowR（世界坐标）、绝对位置的悬空脚 {a:[x,y,z]}。
   坐标：x 向攀爬者右侧，y 向上，z 离墙向外；攀爬者面向 -z。单位：米、秒。 */
(() => {
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

/* 3x3 行主序矩阵 */
const M = {
  mul: (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return r; },
  vec: (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]],
  /* pitch 正 = 上身前倾（向墙），yaw 正 = 向左转，roll 正 = 向左倒；单位：度 */
  euler: (p, y, r) => {
    const cx = Math.cos(-p * RAD), sx = Math.sin(-p * RAD), cy = Math.cos(y * RAD), sy = Math.sin(y * RAD), cz = Math.cos(r * RAD), sz = Math.sin(r * RAD);
    return M.mul(M.mul([cy, 0, sy, 0, 1, 0, -sy, 0, cy], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]), [1, 0, 0, 0, cx, -sx, 0, sx, cx]);
  },
};

/* 身高 1.75 m 的体段尺寸与质量占比（Winter 人体测量比例） */
const BODY = { upper: .325, fore: .255, grip: .085, thigh: .43, shank: .425, footL: .165, footH: .06, hipW: .092, shW: .175 };
const G = 9.81;
/* 每个动作自己的岩壁角度：正 = 仰角，负 = 板岩；free = 屋檐、夹角、裂缝这类地形，只用绝对坐标 */
const env = { wall: 15, tan: Math.tan(15 * RAD), off: 0 };
const use = m => { env.wall = m.free ? 0 : m.wall === undefined ? 15 : m.wall; env.tan = Math.tan(env.wall * RAD); env.off = m.free ? -9 : 0; };
const wallZ = y => env.off + y * env.tan;
const hold = (x, y, d = .085) => [x, y, wallZ(y) + d];

function ik(a, target, l1, l2, pole) {
  let d = V.sub(target, a), L = V.len(d); const n = V.mul(d, 1 / (L || 1)), reach = (l1 + l2) * .998;
  const over = Math.max(0, L - reach); L = clamp(L, Math.abs(l1 - l2) + .02, reach);
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let p = V.sub(pole, V.mul(n, V.dot(pole, n))); p = V.norm(p);
  return { mid: V.add(V.mad(a, n, x), V.mul(p, h)), end: V.mad(a, n, L), over };
}
const angle = (a, b, c) => Math.acos(clamp(V.dot(V.norm(V.sub(a, b)), V.norm(V.sub(c, b))), -1, 1)) / RAD;

/* 由姿态参数求全身关节；pelvis 位置反复修正，直到全身重心落在 com 上 */
function solve(q) {
  let pel = q.guess ? q.guess.slice() : V.add(q.com, [0, -.05, 0]), J;
  const Rp = M.euler(q.pitch, q.yaw, q.roll);
  const Rm = M.mul(Rp, M.euler(q.spine * .5, q.twist * .5, q.side * .5)), Rc = M.mul(Rp, M.euler(q.spine, q.twist, q.side));
  for (let it = 0; it < 14; it++) {
    J = { pull: [] };
    const lum = V.add(pel, M.vec(Rp, [0, .1, 0])), mid = V.add(lum, M.vec(Rm, [0, .17, 0])), ch = V.add(mid, M.vec(Rc, [0, .23, 0]));
    const neck = V.add(ch, M.vec(Rc, [0, .065, 0]));
    const side = [];
    for (const s of [0, 1]) {
      const sg = s ? 1 : -1, o = {};
      /* 手臂：上举时肩胛带跟着上提 */
      const h = q.hand[s], s0 = V.add(ch, M.vec(Rc, [sg * BODY.shW, -.015, 0])), dir = V.norm(V.sub(h.p, s0));
      const up = clamp(V.dot(dir, M.vec(Rc, [0, 1, 0])) + .25, 0, 1);
      o.sh = V.add(V.mad(s0, dir, .055 * up), M.vec(Rc, [-sg * .02 * up, 0, 0]));
      const hd = h.dir3 ? V.norm(h.dir3) : null; let wr = V.mad(h.p, hd || V.norm(V.sub(h.p, o.sh)), -BODY.grip); { const v = V.sub(wr, o.sh), n = V.len(v), k = .18; if (h.w < .99 && n < k) wr = V.mad(o.sh, v, k / (n || 1)); }
      let a, eb = h.pole[2], ew = h.world && h.world.slice(); if (ew) { let n = q.fixed ? 99 : 0; do { a = ik(o.sh, wr, BODY.upper, BODY.fore, ew); ew[2] += .06; } while (a.mid[2] - wallZ(a.mid[1]) < .05 && ++n < 60); } else do { a = ik(o.sh, wr, BODY.upper, BODY.fore, M.vec(Rc, [sg * h.pole[0], h.pole[1], eb])); eb += .06; } while (a.mid[2] - wallZ(a.mid[1]) < .05 && eb < 4);
      o.el = a.mid; o.wr = a.end; o.hd = hd || V.norm(V.sub(h.p, o.sh)); o.palm = h.palm3 || [0, 0, -1]; o.tip = V.mad(o.wr, o.hd, BODY.grip);
      if (h.w > .99 && a.over > 0) J.pull.push(V.mul(dir, a.over)); const na = .175 - V.len(V.sub(wr, o.sh)); if (h.w > .99 && na > 0) J.pull.push(V.mul(dir, -na)); /* 手肘最多弯到约 150 度，太近就把身体推开 */
      /* 腿：踩点时锁脚尖，腾空时由脚踝目标驱动 */
      const f = q.foot[s]; o.hip = V.add(pel, M.vec(Rp, [sg * BODY.hipW, -.03, 0]));
      const ch2 = Math.cos(f.heel * RAD), fd = f.toe3 ? V.norm(f.toe3) : f.dir === undefined ? V.norm([sg * .28, -Math.sin(f.heel * RAD), -ch2]) : [Math.sin(f.dir * RAD) * ch2, -Math.sin(f.heel * RAD), -Math.cos(f.dir * RAD) * ch2];
      const u0 = f.up3 || [0, 1, 0], upF = V.norm(V.sub(u0, V.mul(fd, V.dot(u0, fd))));
      /* 接触部位：前掌踩点、脚跟勾、脚背勾 */
      const ankC = f.kind === 'heel' ? V.add(V.mad(f.p, fd, .062), V.mul(upF, .045)) : f.kind === 'toe' ? V.add(V.mad(f.p, fd, -.15), V.mul(upF, .012)) : V.add(V.mad(f.p, fd, -BODY.footL), V.mul(upF, BODY.footH));
      let ank = V.lerp(f.p, ankC, f.w); { const v = V.sub(ank, o.hip), n = V.len(v), k = .24; if (f.w < .99 && n < k) ank = V.mad(o.hip, v, k / (n || 1)); }
      let k, sp = f.splay, kw = f.world && f.world.slice(); if (kw) { let n = q.fixed ? 99 : 0; do { k = ik(o.hip, ank, BODY.thigh, BODY.shank, kw); kw[2] += .06; } while (k.mid[2] - wallZ(k.mid[1]) < .065 && ++n < 60); } else do { k = ik(o.hip, ank, BODY.thigh, BODY.shank, M.vec(Rp, [sg * sp, .15, -1])); sp += .06; } while (k.mid[2] - wallZ(k.mid[1]) < .065 && sp < 4);
      o.kn = k.mid; o.an = k.end; if (f.w > .99 && k.over > 0) J.pull.push(V.mul(V.norm(V.sub(ank, o.hip)), k.over)); const nl = .235 - V.len(V.sub(ank, o.hip)); if (f.w > .99 && nl > 0) J.pull.push(V.mul(V.norm(V.sub(ank, o.hip)), -nl));
      const sh = V.norm(V.sub(o.an, o.kn)), fw = V.norm(V.sub(V.sub(o.kn, V.mul(V.add(o.hip, o.an), .5)), V.mul(sh, V.dot(V.sub(o.kn, V.mul(V.add(o.hip, o.an), .5)), sh))));
      const free = V.norm(V.add(V.mul(sh, Math.sin(f.toe * RAD)), V.mul(fw, Math.cos(f.toe * RAD))));
      o.fd = f.toe3 ? fd : V.norm(V.lerp(free, fd, f.w)); o.sole = f.toe3 ? V.mul(upF, -1) : V.norm(V.lerp(sh, V.mul(upF, -1), f.w));
      o.ball = V.add(V.mad(o.an, o.fd, BODY.footL), V.mul(V.norm(V.sub(o.sole, V.mul(o.fd, V.dot(o.sole, o.fd)))), BODY.footH));
      side[s] = o;
    }
    /* 头：看向目标点，限制在颈部活动范围内 */
    const inv = v => [Rc[0] * v[0] + Rc[3] * v[1] + Rc[6] * v[2], Rc[1] * v[0] + Rc[4] * v[1] + Rc[7] * v[2], Rc[2] * v[0] + Rc[5] * v[1] + Rc[8] * v[2]];
    const l = inv(V.norm(V.sub(q.look, V.add(neck, [0, .12, 0]))));
    const hp = clamp(-Math.asin(clamp(l[1], -1, 1)) / RAD, -48, 35), hy = clamp(Math.atan2(-l[0], Math.max(.05, -l[2])) / RAD, -55, 55);
    const Rh = M.mul(Rc, M.euler(hp, hy, 0)), Rn = M.mul(Rc, M.euler(hp * .5, hy * .4, 0));
    const skull = V.add(neck, M.vec(Rn, [0, .06, 0])), head = V.add(skull, M.vec(Rh, [0, .085, -.012]));
    const parts = [[head, .081], [V.lerp(pel, lum, .5), .142], [V.lerp(lum, mid, .6), .139], [V.lerp(mid, ch, .55), .216]];
    for (const o of side) parts.push([V.lerp(o.sh, o.el, .44), .028], [V.lerp(o.el, o.wr, .6), .022], [V.lerp(o.hip, o.kn, .433), .1], [V.lerp(o.kn, o.an, .433), .0465], [V.lerp(o.an, o.ball, .5), .0145]);
    let c = [0, 0, 0], m = 0; for (const [p, w] of parts) { c = V.mad(c, p, w); m += w; } c = V.mul(c, 1 / m);
    J.shoes = 0; Object.assign(J, { pel, lum, mid, ch, neck, skull, head, side, Rp, Rm, Rc, Rh, com: c });
    const e = V.sub(q.com, c); J.err = V.len(e); if (J.err < .0005) break; pel = V.add(pel, V.mul(e, 1.25));
  }
  return J;
}

/* ---------- 时间线 ---------- */
/* 标量轨道：[[t, v], ...]，单调三次插值，避免过冲 */
function track(keys, t) {
  if (typeof keys === 'number') return keys;
  const n = keys.length; if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0; while (keys[i + 1][0] < t) i++;
  const sl = k => (keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]);
  const tan = k => { if (k <= 0 || k >= n - 1) return 0; const a = sl(k - 1), b = sl(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return keys[i][1] * (2 * u3 - 3 * u2 + 1) + tan(i) * h * (u3 - 2 * u2 + u) + keys[i + 1][1] * (3 * u2 - 2 * u3) + tan(i + 1) * h * (u3 - u2);
}
/* 手脚轨道：[t, 点]；点是固定岩点 {h:[x,y,z]} 或随重心移动的 {c:[dx,dy,dz]}（按摆荡角旋转） */
function limb(keys, t, at) {
  const n = keys.length; if (t <= keys[0][0]) return { p: at(keys[0][1]), w: keys[0][1].h ? 1 : 0, kind: keys[0][1].k }; if (t >= keys[n - 1][0]) return { p: at(keys[n - 1][1]), w: keys[n - 1][1].h ? 1 : 0, kind: keys[n - 1][1].k };
  let i = 0; while (keys[i + 1][0] < t) i++;
  const A = keys[i], B = keys[i + 1], a = at(A[1]), b = at(B[1]);
  if (A[1].h && B[1].h && V.len(V.sub(a, b)) < 1e-6) return { p: a, w: 1, kind: A[1].k };
  const h = B[0] - A[0], u = (t - A[0]) / h, u2 = u * u, u3 = u2 * u;
  const tan = k => { if (k <= 0 || k >= n - 1 || keys[k][1].h) return [0, 0, 0]; return V.mul(V.sub(at(keys[k + 1][1]), at(keys[k - 1][1])), h / (keys[k + 1][0] - keys[k - 1][0])); };
  let p = V.mul(a, 2 * u3 - 3 * u2 + 1); p = V.mad(p, tan(i), u3 - 2 * u2 + u); p = V.mad(p, b, 3 * u2 - 2 * u3); p = V.mad(p, tan(i + 1), u3 - u2);
  const wa = A[1].h ? 1 : 0, wb = B[1].h ? 1 : 0; return { p, w: wa + (wb - wa) * smooth(u), kind: A[1].h && B[1].h ? (u < .5 ? A[1].k : B[1].k) : A[1].h ? A[1].k : B[1].k };
}

/* 预计算重心：spline（发力）→ fly（抛体）→ hang（挂在手点上的受力摆） */
const HZ = 240;
function bake(m) {
  use(m);
  const N = Math.round(m.T * HZ), C = [], F = []; let p, v, t = 0;
  for (const s of m.com) {
    const end = Math.min(N, Math.round(s.to * HZ));
    if (s.keys) {
      const K = s.keys; if (K[0] === 0) K[0] = { t, p, v };
      while (C.length <= end) {
        const T = C.length / HZ; let i = 0; while (i < K.length - 2 && K[i + 1].t < T) i++;
        const a = K[i], b = K[i + 1], h = b.t - a.t, u = clamp((T - a.t) / h, 0, 1), u2 = u * u, u3 = u2 * u;
        let q = V.mul(a.p, 2 * u3 - 3 * u2 + 1); q = V.mad(q, a.v || [0, 0, 0], h * (u3 - 2 * u2 + u)); q = V.mad(q, b.p, 3 * u2 - 2 * u3); q = V.mad(q, b.v || [0, 0, 0], h * (u3 - u2));
        C.push(q); F.push(0);
      }
      const l = K[K.length - 1]; p = l.p.slice(); v = (l.v || [0, 0, 0]).slice(); t = l.t;
    } else if (s.fly) {
      const p0 = p, v0 = v, t0 = t;
      while (C.length <= end) { const d = C.length / HZ - t0; C.push([p0[0] + v0[0] * d, p0[1] + v0[1] * d - G * d * d / 2, p0[2] + v0[2] * d]); F.push(1); }
      const d = s.to - t0; p = [p0[0] + v0[0] * d, p0[1] + v0[1] * d - G * d * d / 2, p0[2] + v0[2] * d]; v = [v0[0], v0[1] - G * d, v0[2]]; t = s.to;
    } else {
      /* hang：手臂先屈后伸，用弹簧阻尼吸收冲击；set 之后身体主动收回到最终位置 */
      const { grip, L, set, rest } = s; const sub = 4, dt = 1 / HZ / sub;
      while (C.length <= end) {
        const T = C.length / HZ;
        for (let k = 0; k < sub; k++) {
          const r = V.sub(p, grip), l = V.len(r), n = V.mul(r, 1 / l), vr = V.dot(v, n);
          let a = [0, -G, 0];
          const ext = l - L, kf = ext > 0 ? -160 * ext - 16 * vr : (vr > 0 ? -(s.brake || 5) * vr : 0);
          a = V.mad(a, n, Math.min(0, kf)); a = V.mad(a, v, -(s.drag || .35));
          const w = smooth((T - set) / .7);
          a = V.lerp(a, V.add(V.mul(V.sub(rest, p), 38), V.mul(v, -10.5)), w);
          v = V.mad(v, a, dt); p = V.mad(p, v, dt);
        }
        C.push(p.slice()); F.push(0);
      }
      t = s.to;
    }
  }
  m.C = C; m.F = F; m.N = C.length - 1;
  /* 接触修正：手脚够不到固定点时，把重心平滑地拉回可达范围，保证不滑脱 */
  const st = 4, n = Math.floor(m.N / st);
  for (let pass = 0; pass < 7; pass++) {
    const D = []; for (let i = 0; i <= n; i++) { const J = poseAt(m, i * st / HZ); D.push([0, 1, 2].map(k => Math.max(0, ...J.pull.map(p => p[k])) + Math.min(0, ...J.pull.map(p => p[k])))); }
    if (D.every(d => V.len(d) < .002)) break;
    const W = 6, S = D.map((_, i) => { let a = [0, 0, 0], w = 0; for (let k = -W; k <= W; k++) { const g = Math.exp(-k * k / 14), d = D[clamp(i + k, 0, n)]; a = V.mad(a, d, g); w += g; } return V.mul(a, 1.15 / w); });
    const fl = i => { for (let k = -2; k <= 2; k++) if (F[clamp(i + k, 0, m.N)]) return 1; return 0; };
    for (let i = 0; i <= m.N; i++) { if (fl(i)) continue; const x = clamp(i / st, 0, n - .001), k = Math.floor(x); C[i] = V.add(C[i], V.lerp(S[k], S[k + 1], x - k)); }
  }
  return m;
}
function comAt(m, t) { const x = clamp(t * HZ, 0, m.N - .001), i = Math.floor(x); return V.lerp(m.C[i], m.C[i + 1], x - i); }
function velAt(m, t) { const h = 1 / HZ, a = clamp(t - h, 0, m.T), b = clamp(t + h, 0, m.T); return V.mul(V.sub(comAt(m, b), comAt(m, a)), 1 / (b - a)); }

/* 离线算好的微调（每秒 12 帧）：重心 3，骨盆和躯干 6，四肢悬空时的位置 12，脚的转角 6。用来让每个关节都留在人体范围内 */
function adjAt(m, t) { const A = m.adj; if (!A) return null; const u = clamp(t * 12, 0, A.length - 1), i = Math.min(A.length - 2, Math.floor(u)), f = u - i, a = A[Math.max(0, i - 1)], b = A[i], c = A[i + 1], d = A[Math.min(A.length - 1, i + 2)]; return b.map((y, k) => y + .5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * y + 4 * c[k] - d[k] + f * (3 * (y - c[k]) + d[k] - a[k])))); }
const turn = (v, r, n) => { const k = V.mul(r, 1 / n), c = Math.cos(n * RAD), s = Math.sin(n * RAD); return V.add(V.add(V.mul(v, c), V.mul(V.cross(k, v), s)), V.mul(k, V.dot(k, v) * (1 - c))); };
function poseAt(m, t) {
  use(m);
  const x = adjAt(m, t), fl = m.F && m.F[Math.min(m.N, Math.round(t * HZ))];
  const com = x && !fl ? V.add(comAt(m, t), [x[0], x[1], x[2]]) : comAt(m, t), sw = track(m.sway || 0, t), g = m.grip || [0, 9, 0];
  const d = V.sub(com, g), fz = Math.atan2(d[2], -d[1]) * sw, fx = Math.atan2(d[0], -d[1]) * sw;
  const R = M.euler(fz / RAD, 0, fx / RAD);
  const at = k => k.h || k.a || V.add(com, M.vec(R, k.c));
  const T = (k, dflt) => track(m[k] === undefined ? dflt : m[k], t);
  const W = k => m[k] && (typeof m[k][0] === 'number' ? m[k] : [0, 1, 2].map(i => track(m[k].map(e => [e[0], e[1][i]]), t)));
  const q = { com, fixed: m.fixed, pitch: T('pitch', 0) + fz / RAD, yaw: T('yaw', 0), roll: T('roll', 0) + fx / RAD, spine: T('spine', 0), twist: T('twist', 0), side: T('side', 0), look: V.lerp(m.look[0], m.look[1], smooth((t - m.lookT) / .5)), hand: [], foot: [] };
  for (const s of [0, 1]) {
    const h = limb(m.hand[s], t, at), f = limb(m.foot[s], t, at), sf = s ? 'R' : 'L', ov = k => m[k + sf] !== undefined ? k + sf : k;
    q.hand[s] = { p: h.p, w: h.w, pole: [T(ov('elOut'), .7), T(ov('elUp'), -.8), T(ov('elBack'), .45)], world: W('elbow' + sf), dir3: W('fing' + sf), palm3: W('palm' + sf), curl: m['curl' + sf] === undefined ? undefined : T('curl' + sf) };
    q.foot[s] = { p: f.p, w: f.w, kind: f.kind, toe3: W('toe' + sf), up3: W('up' + sf), heel: T(ov('heel'), 10), toe: T(ov('point'), 50), splay: T(ov('splay'), .5), dir: m['dir' + sf] === undefined ? undefined : T('dir' + sf), world: W('knee' + sf) };
  }
  if (x) { ['pitch', 'yaw', 'roll', 'spine', 'twist', 'side'].forEach((k, i) => { q[k] += x[3 + i]; });
    [...q.hand, ...q.foot].forEach((h, i) => { if (h.w < 1) h.p = V.mad(h.p, [x[9 + i * 3], x[10 + i * 3], x[11 + i * 3]], 1 - h.w); });
    q.foot.forEach((f, i) => { const r = [x[21 + i * 3], x[22 + i * 3], x[23 + i * 3]], n = V.len(r); if (n > .01 && f.toe3) { f.toe3 = turn(f.toe3, r, n); f.up3 = turn(f.up3 || [0, 1, 0], r, n); } }); }
  const J = solve(q); J.q = q; J.x = x; J.fly = m.F[Math.min(m.N, Math.round(t * HZ))]; return J;
}
const angles = J => J.side.map(o => ({ knee: angle(o.hip, o.kn, o.an), hip: angle(V.lerp(J.ch, J.mid, .3), o.hip, o.kn), elbow: angle(o.sh, o.el, o.wr) }));
const rig = { ik, angle, V, M, RAD, G, HZ, BODY, env, use, wallZ, hold, solve, bake, poseAt, comAt, velAt, angles, track, clamp, smooth };
if (typeof module !== 'undefined') module.exports = rig; else (window.Climb3D = window.Climb3D || {}).rig = rig;
})();
