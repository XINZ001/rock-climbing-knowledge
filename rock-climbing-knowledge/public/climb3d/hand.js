/* 攀岩 3D 组件：放大的右手，用来讲抓握。所有长度是真实尺寸的 8 倍（1 = 12.5 厘米）。
   手的坐标：U 手腕→手指，N 掌心朝外的方向，X 食指→小指。弯曲 = 从 U 往 N 转。
   姿势 {at 中指指腹放在哪, r [U 往墙倾, 左右转, 平面内转], f 四根手指各 [掌指, 近节, 远节] 弯曲度, ab 张开, th 拇指（见 thumb 和 fitThumb）, arm 前臂方向}
   其余手指的掌指关节自动微调，让指腹刚好贴到岩点表面。 */
(() => {
const K = 8, RAD = Math.PI / 180;
/* 掌指关节位置、三节长度、半径：食中无名小 */
const FN = [{ x: -.028, y: .09, l: [.043, .026, .021], r: [.0088, .0079, .0072] }, { x: -.0085, y: .093, l: [.047, .03, .022], r: [.009, .0082, .0075] }, { x: .011, y: .088, l: [.044, .028, .0215], r: [.0086, .0078, .0071] }, { x: .029, y: .079, l: [.035, .021, .019], r: [.0076, .0068, .0062] }].map(f => ({ x: f.x * K, y: f.y * K, l: f.l.map(v => v * K), r: f.r.map(v => v * K) }));
const TH = { x: -.024 * K, y: .022 * K, n: .01 * K, l: [.0375 * K, .0315 * K, .0215 * K], r: [.0122 * K, .0102 * K, .0092 * K] };
/* 关节活动范围（度）。拇指骨长按 MyoHand（OpenSim 人手绑定）35.9 / 31.1 / 23.7 毫米，放大到和这只手的四指同一比例，末节另有指尖圆头。
   拇指：掌骨外张约 60、往掌心前抬约 60（测角标准 60–70），掌骨自身旋转总共约 17（Cooney 1981），掌指关节弯 50–60，指间关节弯 80–90、反翘 5–20。
   四指：掌指弯 90，近节指间弯 100–115，远节指间弯 80–90；全捏握时末节会被压得反翘。 */
const LIM = { th: [[0, 62], [-5, 60], [-15, 15], [-10, 55], [-15, 80]], f: [[-20, 90], [0, 110], [-30, 80]] };

/* 岩点形状：表面距离 sd(p)，负 = 在里面 */
function poly(P, a, b) { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[j][0] - P[i][0], ey = P[j][1] - P[i][1], wx = a - P[i][0], wy = b - P[i][1], t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey))), bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const c1 = b >= P[i][1], c2 = b < P[j][1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d); }
const ext = (d, h) => Math.min(Math.max(d, h), 0) + Math.hypot(Math.max(d, 0), Math.max(h, 0));
const SD = {
  prof: (o, p) => ext(poly(o.pts, p[1], p[2]), Math.abs(p[0] - (o.x || 0)) - o.w) - (o.round || 0),
  col: (o, p) => ext(poly(o.pts, p[0], p[2]), Math.abs(p[1] - o.y) - o.h) - (o.round || 0),
  cyl: (o, p) => ext(Math.hypot(p[0], p[2] - o.z) - o.r, Math.abs(p[1] - o.y) - o.h),
  ball: (o, p) => { const q = [(p[0] - o.p[0]) / o.r[0], (p[1] - o.p[1]) / o.r[1], (p[2] - o.p[2]) / o.r[2]], k = Math.hypot(...q), g = Math.hypot(q[0] / o.r[0], q[1] / o.r[1], q[2] / o.r[2]); return k < 1e-6 ? -Math.min(...o.r) : k * (k - 1) / g; },
  box: (o, p) => { const q = [0, 1, 2].map(i => Math.abs(p[i] - o.p[i]) - o.box[i] / 2); return Math.min(Math.max(...q), 0) + Math.hypot(...q.map(x => Math.max(x, 0))); },
  /* 板上开一个扁圆洞 */
  hole: (o, p) => Math.max(p[2] - o.z, o.b - Math.hypot(Math.max(Math.abs(p[0] - (o.x || 0)) - (o.a - o.b), 0), p[1] - o.y)),
};
const sdf = (S, p) => { let d = S.noWall ? 9 : p[2]; for (const o of S) d = Math.min(d, SD[o.t](o, p)); return d; };

function makeRig(V) {
  const rx = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)], ry = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)], rz = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
  const frame = r => { const f = v => rz(ry(rx(v, -r[0] * RAD), r[1] * RAD), r[2] * RAD); return { X: f([1, 0, 0]), U: f([0, 1, 0]), N: f([0, 0, -1]) }; };
  const at = (F, W, x, u, n) => V.add(W, V.add(V.mul(F.X, x), V.add(V.mul(F.U, u), V.mul(F.N, n))));
  function finger(F, W, i, a, ab) {
    const f = FN[i], P = [at(F, W, f.x, f.y, .1 * (i === 0 || i === 3 ? 1 : .4) * .3)], c = Math.cos(ab * RAD), s = Math.sin(ab * RAD), U = V.add(V.mul(F.U, c), V.mul(F.X, s)), D = []; let th = 0;
    for (let j = 0; j < 3; j++) { th += a[j]; const d = V.add(V.mul(U, Math.cos(th * RAD)), V.mul(F.N, Math.sin(th * RAD))); D.push(d); P.push(V.mad(P[j], d, f.l[j])); }
    return { P, D, pad: V.mad(P[2], D[2], f.l[2] * .62) };
  }
  /* 拇指：角度 [掌骨往外张, 掌骨往掌心前面抬, 额外旋转, 掌指关节弯, 指间关节弯]，全部以度计。
     掌骨是鞍状关节：往掌心前面抬，指腹就跟着转向四指。这个联动（tw）由 MyoHand 的两根掌骨转轴拟合得到，不能随意转。
     两个弯曲关节在同一个平面里，指腹永远朝弯曲的方向，指甲在背面，所以不会折出人做不到的样子。 */
  const TL = LIM.th;
  function thumb(F, W, a) {
    const [o, p, , b, c] = a.map(x => x * RAD), w = (-16 - .23 * a[0] + 1.37 * a[1] + a[2]) * RAD, M = V.norm(V.add(V.mul(F.X, -Math.sin(o) * Math.cos(p)), V.add(V.mul(F.U, Math.cos(o) * Math.cos(p)), V.mul(F.N, Math.sin(p)))));
    const e1 = V.norm(V.sub(F.X, V.mul(M, V.dot(F.X, M)))), e2 = V.cross(e1, M), f = V.add(V.mul(e1, Math.cos(w)), V.mul(e2, Math.sin(w)));
    const P = [at(F, W, TH.x, TH.y, TH.n)], D = [], pads = []; [0, b, b + c].forEach((k, j) => { D.push(V.add(V.mul(M, Math.cos(k)), V.mul(f, Math.sin(k)))); pads.push(V.sub(V.mul(f, Math.cos(k)), V.mul(M, Math.sin(k)))); P.push(V.mad(P[j], D[j], TH.l[j])); });
    return { P, D, face: pads[2], pad: V.mad(P[2], D[2], TH.l[2] * .55) };
  }
  const grad = (S, p) => { const e = .004, d = sdf(S, p); return V.norm([0, 1, 2].map(j => { const a = p.slice(); a[j] += e; return (sdf(S, a) - d) / e; })); };
  const segD = (p, a, b) => { const d = V.sub(b, a), t = Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / V.dot(d, d))); return V.len(V.sub(p, V.mad(a, d, t))); };
  /* 拇指离掌心、其他手指还有多远（负 = 穿进去） */
  function clear(S, F, W, fing, h) {
    let own = 9, rock = 9; for (let j = 0; j < 3; j++) for (const u of j ? [.3, .6, .95] : [.6, .95]) {
      const p = V.mad(h.P[j], h.D[j], TH.l[j] * u), rr = j === 2 ? TH.r[2] : TH.r[j]; rock = Math.min(rock, sdf(S, p) - rr);
      if (!j) continue; for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) own = Math.min(own, segD(p, fing[i].P[k], fing[i].P[k + 1]) - rr - FN[i].r[k]);
      const v = V.sub(p, W), x = V.dot(v, F.X), y = V.dot(v, F.U), n = V.dot(v, F.N), hw = .2 + .15 * Math.min(1, Math.max(0, y / .5)), q = [Math.abs(x) - hw + .1, Math.abs(y - .36) - .3, Math.abs(n) - .03]; own = Math.min(own, Math.hypot(...q.map(k => Math.max(k, 0))) + Math.min(Math.max(...q), 0) - .1 - rr);
    }
    return { own, rock };
  }
  /* 求拇指角度。th.a 起始角度（也是自然姿势）；另外可选其一：
     on [x,y,z] 指腹贴住岩点表面、尽量靠近这一点；over i 从侧面压在第 i 根手指最前面一节上；wrap [i, j] 横着包住第 i 根手指第 j 节 */
  function fitThumb(S, F, W, fing, th) {
    const a0 = th.a, R = TH.r[2] * .98; let goal = null;
    if (th.over !== undefined || th.wrap) { const [i, j] = th.wrap || [th.over, 2], f = fing[i], top = V.norm(V.cross(F.X, f.D[j])), up = th.wrap ? top : V.norm(V.sub(top, V.mul(F.X, .9))); goal = { p: V.mad(V.mad(f.P[j], f.D[j], FN[i].l[j] * .5), up, FN[i].r[j] + R), n: up }; }
    if (th.rel) goal = { p: at(F, W, ...th.rel), n: V.mul(F.N, 1) };
    const cost = a => {
      const h = thumb(F, W, a), g = clear(S, F, W, fing, h); let c = 0;
      a.forEach((x, k) => { c += ((x - a0[k]) / (goal || th.on ? [30, 30, 12, 28, 30] : [14, 14, 12, 20, 20])[k]) ** 2; });
      c += (Math.min(0, g.rock + .006) / .008) ** 2 + (Math.min(0, g.own + .012) / .01) ** 2;
      if (th.on) { const n = grad(S, h.pad); c += ((sdf(S, h.pad) - R) / .008) ** 2 + (V.len(V.sub(h.pad, th.on)) / .12) ** 2 + ((1 + V.dot(n, h.face)) / .06) ** 2; }
      else if (goal) c += (V.len(V.sub(h.pad, goal.p)) / .03) ** 2 + ((1 + V.dot(goal.n, h.face)) / .15) ** 2;
      return c;
    };
    let best = null, bc = 1e9; for (const o of [[0, 0, 0, 0, 0], [15, 0, 0, 0, 0], [-15, 15, 0, 0, 0], [0, 25, 0, 0, 0], [20, 20, 0, 10, 10], [0, 15, 0, 15, 15], [0, -15, 0, -15, -10]]) {
      let a = a0.map((x, k) => Math.max(TL[k][0], Math.min(TL[k][1], x + o[k]))), c = cost(a);
      for (let st = 14; st > .15; st *= .6) for (let n = 0; n < 25; n++) { let ok = false; for (const d of [[1, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 0, 1, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1], [1, 0, 0, 1, 0], [1, 0, 0, -1, 0], [0, 1, 0, 1, 0], [0, 1, 0, -1, 0], [0, 0, 0, 1, -1], [0, 1, 1, 0, 0], [0, 1, -1, 0, 0]]) for (const z of [st, -st]) { const b = a.map((x, k) => Math.max(TL[k][0], Math.min(TL[k][1], x + d[k] * z))), e = cost(b); if (e < c - 1e-6) { a = b; c = e; ok = true; } } if (!ok) break; }
      if (c < bc) { bc = c; best = a; }
    }
    return best;
  }
  /* 求一个姿势：先由中指指腹定手腕，再让其余手指贴上去 */
  function solve(S, q) {
    const F = frame(q.r), A = (Array.isArray(q.f[0]) ? q.f : [0, 1, 2, 3].map(() => q.f)).map(a => a.slice()), ab = q.ab || [-3, 0, 3, 7], lead = q.lead === undefined ? 1 : q.lead;
    let W = q.W; const wrist = a => { const o = finger(F, [0, 0, 0], lead, a, ab[lead]); return V.sub(q.at, o.pad); }; if (!W) W = wrist(A[lead]);
    /* 每根手指在写好的角度附近找最合适的弯度：指腹贴住表面，各节不穿进岩点 */
    const fit = (i, w) => {
      const f = FN[i], a0 = A[i].slice(), cost = a => { const h = finger(F, w ? w(a) : W, i, a, ab[i]), g = w ? 0 : sdf(S, h.pad) - f.r[2]; let c = (g / .012) ** 2 + (q.lvl && !w ? ((h.pad[1] - q.at[1]) / .015) ** 2 + (h.D[2][1] > .45 ? 9 : 0) : 0); for (let j = 0; j < 3; j++) for (const u of [.3, .65, 1]) { const e = Math.min(0, sdf(S, V.mad(h.P[j], h.D[j], f.l[j] * u * (j === 2 ? .85 : 1))) - f.r[j] + .008); c += (e / .012) ** 2; } return c + ((a[0] - a0[0]) / 22) ** 2 + ((a[1] - a0[1]) / 14) ** 2 + ((a[2] - a0[2]) / 14) ** 2; };
      let a = a0.slice(), c = cost(a); for (let st = 16; st > .4; st *= .6) for (let n = 0; n < 12; n++) { let ok = false; for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, -1, 0], [1, 1, 0], [0, 1, -1], [1, 0, -1]]) for (const s of [st, -st]) { const b = a.map((x, k) => x + d[k] * s); if (b.some((x, k) => x < LIM.f[k][0] || x > LIM.f[k][1])) continue; const e = cost(b); if (e < c - 1e-6) { a = b; c = e; ok = true; } } if (!ok) break; }
      A[i] = a;
    };
    if (!q.W && !(q.free && q.free.includes(lead))) { fit(lead, wrist); W = wrist(A[lead]); }
    for (let i = 0; i < 4; i++) if (!(q.free && q.free.includes(i)) && (i !== lead || q.W)) fit(i);
    const fing = A.map((a, i) => finger(F, W, i, a, ab[i]));
    return { W, r: q.r, A, ab, th: fitThumb(S, F, W, fing, q.th), arm: q.arm || [0, -1, .12] };
  }
  const mix = (a, b, u) => typeof a === 'number' ? a + (b - a) * u : a.map((x, i) => mix(x, b[i], u));
  function pose(m, t) {
    const L = m.keys; let i = 0; while (i < L.length - 2 && L[i + 1][0] <= t) i++; const [t0, a] = L[i], [t1, b] = L[Math.min(i + 1, L.length - 1)]; let u = Math.max(0, Math.min(1, (t - t0) / ((t1 - t0) || 1))); u = u * u * (3 - 2 * u);
    const q = {}; for (const k of ['W', 'r', 'A', 'ab', 'th', 'arm']) q[k] = mix(a[k], b[k], u);
    const F = frame(q.r), fing = q.A.map((x, j) => finger(F, q.W, j, x, q.ab[j]));
    return { ...q, F, fing, ta: q.th, th: thumb(F, q.W, q.th), arm: V.norm(q.arm) };
  }
  return { frame, at, finger, thumb, clear, solve, pose };
}

/* 把写好的关键帧算成可以插值的姿势；同一个动作只算一次 */
function prepare(m, V) {
  if (m.keys) return m; m.shape.noWall = m.noWall; const R = makeRig(V), got = {}; for (const k in m.poses) got[k] = R.solve(m.shape, m.poses[k]);
  m.keys = m.k.map(([t, n, off, open]) => { const p = got[n], o = off || [0, 0, 0], g = open === undefined ? 1 : open; return [t, { ...p, W: V.add(p.W, o), A: p.A.map(a => [a[0] * (g < 1 ? .55 + .45 * g : 1), a[1] * g, a[2] * g]), th: [Math.min(LIM.th[0][1], p.th[0] + 22 * (1 - g)), p.th[1], p.th[2], p.th[3] * g, p.th[4] * g] }]; });
  m.R = R; return m;
}

function createHand(kit) {
  const { T, S, V, mat, toon, part, loft, place, wallMat, ars, seg2, marks } = kit, group = new T.Group(); S.add(group);
  const hand = new T.Group(); group.add(hand); const v3 = a => new T.Vector3(...a), P = (g, m, l) => part(g, m, l !== false, hand);
  const seg = (L, a, b, bulge = 1.04) => loft([[0, a, a], [L * .3, a * bulge, a * bulge], [L * .75, b, b], [L, b, b]], 16);
  const F = FN.map(f => ({ s: [seg(f.l[0], f.r[0] * 1.06, f.r[1] * 1.04), seg(f.l[1], f.r[1] * 1.04, f.r[2] * 1.02), loft([[0, f.r[2], f.r[2]], [f.l[2] * .45, f.r[2] * 1.04, f.r[2] * 1.06], [f.l[2] * .82, f.r[2] * .82, f.r[2] * .8]], 16)].map(g => P(g, mat.skin)), nail: P(new T.SphereGeometry(1, 14, 10), toon(0xf6cdb2), false), r: f.r, l: f.l }));
  F.forEach(f => f.nail.children[0].scale.set(f.r[2] * .72, f.l[2] * .34, f.r[2] * .3));
  const palm = P(loft([[0, .2, .145], [.18, .25, .15], [.42, .325, .14], [.62, .35, .12], [.7, .33, .1]], 26), mat.skin), wrist = P(loft([[-.05, .19, .135], [.25, .2, .14], [.75, .255, .19], [1.15, .285, .215]], 24), mat.skin);
  const kn = FN.map(f => P(new T.SphereGeometry(f.r[0] * 1.16, 16, 12), mat.skin, false)), mound = P(new T.SphereGeometry(1, 20, 14), mat.skin, false); mound.children[0].scale.set(.13, .2, .12);
  const th = [seg(TH.l[0], TH.r[0] * 1.15, TH.r[1] * 1.05), seg(TH.l[1], TH.r[1] * 1.05, TH.r[2] * 1.05), loft([[0, TH.r[2], TH.r[2]], [TH.l[2] * .5, TH.r[2] * 1.12, TH.r[2] * .98], [TH.l[2] * .84, TH.r[2] * .86, TH.r[2] * .74]], 16)].map(g => P(g, mat.skin)), tn = P(new T.SphereGeometry(1, 14, 10), toon(0xf6cdb2), false); tn.children[0].scale.set(TH.r[2] * .75, TH.l[2] * .34, TH.r[2] * .3);
  const band = toon(0x18a058), bands = FN.map(f => P(loft([[0, f.r[0] * 1.22, f.r[0] * 1.22], [f.l[0] * .3, f.r[0] * 1.2, f.r[0] * 1.2]], 18), band));
  const wall = new T.Mesh(new T.BoxGeometry(3.4, 3.4, .1), wallMat); wall.position.set(0, 1.15, -.05); wall.receiveShadow = true; group.add(wall);
  const cache = {}, HC = toon(0xfffaf0), HM = () => { const c = HC.clone(); c.transparent = true; return c; };
  function shape(m) {
    if (cache[m.id]) return cache[m.id]; const g = new T.Group();
    for (const o of m.shape) {
      const mt = o.wall ? wallMat : HM(), poly2 = (pts, d) => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 20 }); }; let q;
      if (o.t === 'prof') { q = part(poly2(o.pts.map(([y, z]) => [-z, y]), o.w * 2), mt, true, g); q.rotation.y = Math.PI / 2; q.position.x = (o.x || 0) - o.w; }
      else if (o.t === 'col') { q = part(poly2(o.pts.map(([x, z]) => [x, -z]), o.h * 2), mt, true, g); q.rotation.x = -Math.PI / 2; q.position.y = o.y - o.h; }
      else if (o.t === 'cyl') { q = part(new T.CylinderGeometry(o.r, o.r, o.h * 2, 40), mt, true, g); q.position.set(0, o.y, o.z); }
      else if (o.t === 'ball') { q = part(new T.SphereGeometry(1, 44, 30), mt, false, g); q.scale.set(...o.r); q.position.set(...o.p); }
      else if (o.t === 'box') { q = part(new T.BoxGeometry(...o.box), mt, true, g); q.position.set(...o.p); if (o.ghost) { mt.opacity = .28; mt.depthWrite = false; q.children.length = 1; } }
      else if (o.t === 'hole') { const s = new T.Shape(), W = o.pw || .95, H = o.ph || .62; s.moveTo(-W, o.y - H); s.lineTo(W, o.y - H); s.lineTo(W, o.y + H); s.lineTo(-W, o.y + H); const h = new T.Path(), c = o.a - o.b, x = o.x || 0; h.absarc(x + c, o.y, o.b, -Math.PI / 2, Math.PI / 2, false); h.absarc(x - c, o.y, o.b, Math.PI / 2, Math.PI * 1.5, false); s.holes.push(h); q = part(new T.ExtrudeGeometry(s, { depth: o.z - .01, bevelEnabled: false, curveSegments: 20 }), mt, true, g); }
      q.children.forEach(c => { c.receiveShadow = true; });
    }
    group.add(g); return (cache[m.id] = g);
  }
  const green = new T.Color(0x18a058), amber = new T.Color(0xf0a020), red = new T.Color(0xe5383b);
  return { group, draw(m, t, opt) {
    prepare(m, V); for (const k in cache) cache[k].visible = false; shape(m).visible = true; wall.visible = !m.noWall;
    const J = m.R.pose(m, t), dors = V.mul(J.F.N, -1);
    place(palm, J.W, J.F.U, dors); place(wrist, V.mad(J.W, J.F.U, .05), J.arm, dors);
    mound.position.copy(v3(V.lerp(J.th.P[0], J.th.P[1], .32))); mound.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v3(J.th.D[0]));
    J.fing.forEach((f, i) => { const back = j => V.norm(V.sub(V.mul(J.F.N, -1), V.mul(f.D[j], -V.dot(J.F.N, f.D[j])))), b0 = V.cross(V.cross(J.F.N, J.F.U), [0, 0, 0]); for (let j = 0; j < 3; j++) place(F[i].s[j], f.P[j], f.D[j], J.F.X); kn[i].position.copy(v3(f.P[0])); const up = V.norm(V.cross(f.D[2], J.F.X)), n = V.mad(V.mad(f.P[2], f.D[2], F[i].l[2] * .66), up, -F[i].r[2] * .86); place(F[i].nail, n, f.D[2], up); place(bands[i], V.mad(f.P[0], f.D[0], F[i].l[0] * .42), f.D[0], J.F.X); bands[i].visible = !!(opt.mark && m.load); });
    const H = J.th, back = V.mul(H.face, -1); for (let j = 0; j < 3; j++) place(th[j], H.P[j], H.D[j], back); place(tn, V.mad(V.mad(H.P[2], H.D[2], TH.l[2] * .62), back, TH.r[2] * .82), H.D[2], back);
    let L = null; if (m.load) { const a = m.load; L = window.Climb3D.rig.track(a, t); band.color.copy(L < .7 ? green.clone().lerp(amber, Math.max(0, (L - .5) / .2)) : amber.clone().lerp(red, Math.min(1, (L - .7) / .3))); }
    const pip = Math.round(J.A[1][1]), on = opt.mark ? (m.arrows || []).filter(x => t >= x[0] && t <= x[1]) : [];
    ars.forEach((a, i) => { const x = on[i]; a.visible = !!x; if (x) a.set(Array.isArray(x[2]) ? x[2] : x[2] === 'th' ? H.pad : x[2] === 'palm' ? V.mad(J.W, J.F.U, .4) : J.fing[+x[2][1]].pad, x[3], x[5] || 0x1f7fe8, x[4] || .42, 1.5); });
    marks.forEach(o => { o.visible = false; });
    J.gauge = { txt: m.txt ? m.txt(pip, L, t) : '' }; return J;
  } };
}
const out = { createHand, prepare, makeRig, sdf, FN, TH, K, LIM };
if (typeof module !== 'undefined' && typeof window === 'undefined') module.exports = out; else Object.assign(window.Climb3D = window.Climb3D || {}, { createHand, handKit: out });
})();
