/* 攀岩 3D 组件（2/4）渲染：把 rig.js 算出的关节变成小人、岩壁和教学标注。
   一页里不管放多少个组件，都共用这一个 WebGL 画布，再把画面拷到各自的 2D 画布上。 */
(() => {
function createView(THREE, rig, glOpt) {
  const { V, M, RAD, HZ, BODY, env, wallZ, poseAt, velAt, comAt, smooth, track, angle } = rig, T = THREE, v3 = a => new T.Vector3(a[0], a[1], a[2]);
  const R = new T.WebGLRenderer(Object.assign({ antialias: true, alpha: false, preserveDrawingBuffer: true }, glOpt));
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .05, 40);
  const hemi = new T.HemisphereLight(0xffffff, 0xb9a6ff, .62), sun = new T.DirectionalLight(0xffffff, .72);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0012; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -2.2, near: .5, far: 9 });
  S.add(hemi, sun, sun.target);

  const ramp = new T.DataTexture(new Uint8Array([165, 165, 165, 215, 215, 215, 255, 255, 255]), 3, 1, T.RGBFormat);
  ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
  const toon = (c, o) => new T.MeshToonMaterial(Object.assign({ color: c, gradientMap: ramp }, o));
  const mat = { skin: toon(0xe9ac84), shirt: toon(0xfffaf0), short: toon(0x2b2550), shoe: toon(0xff6a3d), sole: toon(0x2b2550), hair: toon(0x2b2a30), hairIn: toon(0x1a191e), ink: new T.MeshBasicMaterial({ color: 0x241d42 }) };
  const outline = new T.ShaderMaterial({ side: T.BackSide, uniforms: { w: { value: .0055 }, c: { value: new T.Color(0x241d42) } }, vertexShader: 'uniform float w;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normalize(normal)*w,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' });

  /* 放样：沿 y 轴的一串椭圆截面。rows: [y, 半宽x, 半厚z, 前后偏移z] */
  function loft(rows, seg = 18) {
    const cap = (r, e, s) => [.35, .7, .92].map(k => { const c = Math.sqrt(1 - (1 - k) ** 2); return [r[0] + s * e * (1 - k), r[1] * c, r[2] * c, r[3] || 0]; });
    const a = rows[0], b = rows[rows.length - 1], ea = Math.min(a[1], a[2]), eb = Math.min(b[1], b[2]);
    const L = [[a[0] - ea, .001, .001, a[3] || 0], ...cap(a, ea, -1), ...rows, ...cap(b, eb, 1).reverse(), [b[0] + eb, .001, .001, b[3] || 0]];
    const p = [], ix = []; L.forEach(r => { for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2; p.push(Math.cos(t) * r[1], r[0], (r[3] || 0) + Math.sin(t) * r[2]); } });
    for (let j = 0; j < L.length - 1; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, a = j * seg + i, b = j * seg + k, c = a + seg, d = b + seg; ix.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  const man = new T.Group(); S.add(man);
  function part(geo, m, line = true, parent = man) { const g = new T.Group(), a = new T.Mesh(geo, m); a.castShadow = true; a.receiveShadow = false; g.add(a); if (line) g.add(new T.Mesh(geo, outline)); parent.add(g); return g; }
  const mx = new T.Matrix4();
  /* 把部件放到 a，y 轴沿 dir，z 轴尽量朝 front */
  function place(g, a, dir, front) { const y = V.norm(dir), x = V.norm(V.cross(y, front)), z = V.cross(x, y); mx.set(x[0], y[0], z[0], a[0], x[1], y[1], z[1], a[1], x[2], y[2], z[2], a[2], 0, 0, 0, 1); mx.decompose(g.position, g.quaternion, g.scale); }

  const B = BODY, U = B.upper, Fo = B.fore, Th = B.thigh, Sk = B.shank;
  const limbs = [0, 1].map(s => {
    const sg = s ? 1 : -1, o = {};
    o.upper = part(loft([[0, .05, .052], [U * .2, .05, .053], [U * .5, .043, .047], [U * .85, .036, .038], [U, .035, .036]]), mat.skin);
    o.fore = part(loft([[0, .035, .036], [Fo * .22, .043, .038], [Fo * .5, .037, .033], [Fo * .85, .027, .023], [Fo, .026, .021]]), mat.skin);
    o.thigh = part(loft([[0, .082, .088], [Th * .2, .083, .09], [Th * .5, .07, .077, .004], [Th * .82, .054, .058, .004], [Th, .05, .053, .004]]), mat.skin);
    o.shorts = part(loft([[-.01, .094, .1], [Th * .2, .095, .101], [Th * .44, .092, .097], [Th * .47, .088, .093]]), mat.short);
    o.shank = part(loft([[0, .049, .052, .002], [Sk * .12, .049, .053, -.004], [Sk * .3, .053, .06, -.014], [Sk * .55, .044, .049, -.01], [Sk * .85, .031, .034, -.002], [Sk, .032, .035]]), mat.skin);
    o.shoe = part(loft([[-.045, .03, .03, -.03], [0, .036, .043, -.022], [.05, .041, .036, -.034], [.11, .046, .027, -.042], [.16, .04, .02, -.047], [.195, .02, .012, -.05]]), mat.shoe);
    o.sole = part(loft([[-.04, .029, .006, -.06], [.05, .036, .006, -.066], [.12, .044, .006, -.066], [.175, .032, .006, -.062]]), mat.sole, false);
    o.hand = new T.Group(); man.add(o.hand);
    part(loft([[0, .026, .018], [.035, .037, .018], [.07, .038, .016], [.078, .037, .014]], 14), mat.skin, true, o.hand);
    o.fing = [-.028, -.0095, .0095, .028].map((x, i) => { const a = new T.Group(); a.position.set(x, .078, 0); o.hand.add(a); part(loft([[0, .0095, .0095], [.034, .009, .009]], 8), mat.skin, true, a); const b = new T.Group(); b.position.y = .036; a.add(b); part(loft([[0, .009, .009], [i === 0 || i === 3 ? .026 : .034, .0075, .0075]], 8), mat.skin, true, b); return [a, b]; });
    o.th = part(loft([[0, .012, .012], [.045, .009, .009]], 8), mat.skin, true, o.hand); /* 掌心朝向岩点时，大拇指在靠身体中线的一侧：右手在左边，左手在右边 */
    o.th.position.set(sg * .03, .022, .004); o.th.rotation.z = -sg * .75;
    return o;
  });

  /* 躯干：一整条跟着脊柱弯曲的筒，按高度分成短裤和背心 */
  const TR = [[0, -.105, .06, .055, 0], [0, -.075, .125, .092, -.008], [0, -.03, .155, .11, -.012], [0, .03, .152, .106, -.008], [0, .065, .142, .1, -.004], [0, .066, .143, .1, -.004], [1, .02, .134, .094, 0], [1, .09, .132, .092, .002], [1, .15, .142, .098, .004], [2, .05, .158, .106, .004], [2, .11, .168, .106, .002], [2, .165, .16, .098, -.002], [2, .205, .125, .078, -.006], [2, .235, .075, .058, -.006], [2, .25, .045, .045, 0]];
  const seg = 24;
  function tube(rows) { const ix = []; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < seg; i++) { const k = (i + 1) % seg, a = j * seg + i, b = j * seg + k; ix.push(a, b, a + seg, b, b + seg, a + seg); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(rows * seg * 3), 3)); g.setIndex(ix); return g; }
  const split = 5, gA = tube(split), gB = tube(TR.length - split); for (const [g, m] of [[gA, mat.short], [gB, mat.shirt]]) part(g, m).children.forEach(c => c.frustumCulled = false);
  function torso(J) {
    TR.forEach((r, j) => {
      const [o, M3] = r[0] === 0 ? [J.pel, J.Rp] : r[0] === 1 ? [J.lum, J.Rm] : [J.mid, J.Rc], g = j < split ? gA : gB, off = (j < split ? j : j - split) * seg, P = g.attributes.position;
      for (let i = 0; i < seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = .86, p = V.add(o, M.vec(M3, [Math.sign(c) * Math.abs(c) ** e * r[2], r[1], -r[4] - Math.sign(s) * Math.abs(s) ** e * r[3]])); P.setXYZ(off + i, p[0], p[1], p[2]); }
    });
    for (const g of [gA, gB]) { g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
  }
  const neck = part(loft([[-.03, .05, .05], [.05, .046, .048], [.1, .046, .05]]), mat.skin);
  const traps = [0, 1].map(() => part(loft([[0, .05, .048], [.07, .052, .046], [.12, .05, .046]]), mat.shirt));
  /* 头：局部 z 朝脸 */
  const head = new T.Group(); man.add(head);
  part(loft([[-.085, .034, .036, .034], [-.06, .05, .062, .022], [-.02, .068, .084, .006], [.03, .076, .094, -.002], [.07, .068, .084, -.006], [.095, .045, .056, -.008]], 22), mat.skin, true, head);
  for (const s of [-1, 1]) { const e = new T.Mesh(new T.SphereGeometry(.0095, 12, 10), mat.ink); e.scale.set(1, 1.35, .6); e.position.set(s * .028, .004, .0835); head.add(e); const ear = part(new T.SphereGeometry(.018, 12, 10), mat.skin, true, head); ear.scale.set(.5, 1, .8); ear.position.set(s * .073, -.002, -.004); }
  const nose = part(new T.SphereGeometry(.0105, 10, 8), mat.skin, false, head); nose.position.set(0, -.018, .09);
  /* 黑色毛茸茸的头发：一层底 + 几百根短毛，随头部速度晃动 */
  const hb = new T.Mesh(new T.SphereGeometry(1, 24, 18), mat.hairIn); hb.scale.set(.086, .088, .098); hb.position.set(0, .043, -.014); hb.castShadow = true; head.add(hb);
  const tuft = new T.ConeGeometry(.0105, .062, 5); tuft.translate(0, .024, 0); const spots = [];
  for (let i = 0; i < 620; i++) { const y = 1 - (i + .5) / 620 * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [Math.cos(a) * r, y, Math.sin(a) * r]; const low = d[2] > .15 ? .42 + d[2] * .12 : -.62 + (d[2] + 1) * .32; if (y > low) spots.push(d); }
  const hair = new T.InstancedMesh(tuft, mat.hair, spots.length); hair.castShadow = true; hair.frustumCulled = false; head.add(hair);
  const hM = new T.Matrix4(), hQ = new T.Quaternion(), up = new T.Vector3(0, 1, 0), hS = new T.Vector3();
  function comb(l) { spots.forEach((d, i) => { const n = Math.sin(i * 12.9) * .5 + .5, dir = new T.Vector3(d[0] + l[0] + Math.sin(i * 7.1) * .22, d[1] + l[1] - .12 + Math.cos(i * 3.3) * .15, d[2] + l[2] - .1).normalize(); hQ.setFromUnitVectors(up, dir); hS.set(1, .75 + n * .55, 1); hM.compose(new T.Vector3(d[0] * .08, .043 + d[1] * .082, -.014 + d[2] * .092), hQ, hS); hair.setMatrixAt(i, hM); }); hair.instanceMatrix.needsUpdate = true; }

  /* 场景 */
  const wallMat = new T.MeshToonMaterial({ color: 0xa996f5, gradientMap: ramp, transparent: true }), wall = new T.Mesh(new T.BoxGeometry(4.6, 3.5, .06), wallMat);
  wall.receiveShadow = true; S.add(wall);
  const setWall = () => { const r = env.wall * RAD, c = Math.cos(r), n = Math.sin(r); wall.rotation.x = r; wall.position.set(0, 1.25 + n * .03, 1.25 * env.tan - c * .03); };
  const tmat = new T.MeshBasicMaterial({ color: 0x7d68d6, transparent: true }), tnut = new T.InstancedMesh(new T.CircleGeometry(.013, 12), tmat, 200); { let n = 0; const m = new T.Matrix4(); for (let i = 0; i < 20; i++) for (let j = 0; j < 10; j++) { m.makeTranslation(-2.09 + i * .22, -1.55 + j * .34, .032); tnut.setMatrixAt(n++, m); } } wall.add(tnut);
  const floor = new T.Mesh(new T.PlaneGeometry(40, 40), toon(0x7a63d8)); floor.rotation.x = -Math.PI / 2; floor.position.y = -.36; floor.receiveShadow = true; S.add(floor);
  const matPad = new T.Mesh(new T.BoxGeometry(4.2, .2, 2.6), toon(0xff8a5c)); matPad.position.set(0, -.26, 1.15); matPad.receiveShadow = true; S.add(matPad);
  const HC = { start: 0xfffaf0, goal: 0xffd23c, foot: 0xfffaf0, mid: 0xff8fb8 }, cache = new Map(), volMat = new T.MeshToonMaterial({ color: 0x5f8f72, gradientMap: ramp }); let holds = null;
  /* 特殊地形：若干块 {box:[宽,高,厚] | ball:[半径x,y,z], p:位置, r:转角, n:朝向, vol:是否体积点}；镜头转到它背后时变透明 */
  function setTerrain(m, g) {
    g.userData.sides = [];
    for (const b of m.terrain || []) {
      const mt = (b.vol ? volMat : wallMat).clone(); mt.transparent = true; mt.userData.vol = b.vol;
      const o = b.ball ? new T.Mesh(new T.SphereGeometry(1, 32, 24), mt) : new T.Mesh(new T.BoxGeometry(...b.box), mt); if (b.ball) o.scale.set(...b.ball);
      o.position.set(...b.p); if (b.r) o.rotation.set(b.r[0] * RAD, b.r[1] * RAD, b.r[2] * RAD); o.receiveShadow = true; o.castShadow = !!b.vol; g.add(o);
      if (b.n || b.vol) g.userData.sides.push([mt, b.n || null]); else g.userData.sides.push([mt, null]);
    }
  }
  /* holds: [x, y, 类型, 半宽] 贴在岩壁上，或 {p, n, t, w, h, d, u} 放在任意位置；每个动作只建一次 */
  function setHolds(m) {
    if (holds) holds.visible = false; holds = cache.get(m.id); if (holds) { holds.visible = true; return; }
    holds = new T.Group(); S.add(holds); cache.set(m.id, holds); setTerrain(m, holds);
    for (const q of m.holds || []) {
      const free = !Array.isArray(q), [x, y, k, w0] = free ? [0, 0, q.t, q.w] : q, foot = k === 'foot', wide = w0 || (foot ? .06 : .09), hgt = free && q.h || (foot ? .035 : .055), dep = free && q.d || .1, g = new T.SphereGeometry(1, 26, 16), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); if (Z < 0) Z = 0; const w = 1 + .07 * Math.sin(X * 5 + y * 9) * (foot ? 0 : 1); if (Y > .35) Y = .35 + (Y - .35) * .25; p.setXYZ(i, X * wide * w, (Y - .5) * hgt * 1.5 * w, Z * dep); }
      g.computeVertexNormals(); const h = part(g, toon(HC[k]), true, holds); h.children[0].receiveShadow = true;
      if (free) { const n = V.norm(q.n || [0, 0, 1]), u0 = q.u || (Math.abs(n[1]) > .9 ? [0, 0, -1] : [0, 1, 0]), X = V.norm(V.cross(u0, n)), Y = V.cross(n, X); mx.set(X[0], Y[0], n[0], q.p[0], X[1], Y[1], n[1], q.p[1], X[2], Y[2], n[2], q.p[2], 0, 0, 0, 1); mx.decompose(h.position, h.quaternion, h.scale); }
      else { h.rotation.x = env.wall * RAD; h.position.set(x, y - (foot ? .002 : .012), wallZ(y) - .002); }
    }
  }
  /* 教学标注 */
  const over = (c, o = 1) => new T.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: o });
  const dot = (r, c, o) => { const d = new T.Mesh(new T.SphereGeometry(r, 16, 12), over(c)); d.renderOrder = o; S.add(d); return d; };
  const ring = dot(.036, 0xffffff, 11), comDot = dot(.026, 0xff3d6e, 12), endDot = dot(.022, 0xff3d6e, 12), line = new T.Mesh(new T.CylinderGeometry(.008, .008, 1, 10), over(0xff3d6e)); line.renderOrder = 10; S.add(line);
  const seg2 = (a, b, col) => { const d = V.sub(b, a), L = V.len(d) || .001; line.scale.y = L; line.position.copy(v3(V.lerp(a, b, .5))); line.quaternion.setFromUnitVectors(up, v3(V.norm(d))); for (const o of [line, comDot, endDot]) o.material.color.set(col); comDot.position.copy(v3(a)); ring.position.copy(v3(a)); endDot.position.copy(v3(b)); };
  const arrow = () => { const g = new T.Group(), a = new T.Mesh(new T.CylinderGeometry(.013, .013, 1, 10), over(0xffffff)), b = new T.Mesh(new T.ConeGeometry(.038, .085, 14), a.material); a.renderOrder = b.renderOrder = 13; g.add(a, b); S.add(g); g.set = (p, d, c, L = .24, k = 1) => { a.material.color.set(c); a.scale.set(k, L, k); b.scale.set(k, k, k); a.position.y = L / 2; b.position.y = L; g.position.copy(v3(p)); g.quaternion.setFromUnitVectors(up, v3(V.norm(d))); }; return g; };
  const ars = [0, 1, 2, 3, 4, 5].map(arrow), noShow = [wall, floor, matPad];
  const anchor = (J, k) => Array.isArray(k) ? k : k === 'com' ? J.com : k === 'pel' ? J.pel : k === 'back' ? V.add(J.mid, M.vec(J.Rm, [0, 0, .1])) : J.side[k[1] === 'R' ? 1 : 0][{ h: 'tip', f: 'ball', k: 'kn', a: 'an', e: 'el' }[k[0]]];
  const FOCUS = { hands: J => V.lerp(J.side[0].tip, J.side[1].tip, .5), feet: J => V.lerp(J.side[0].an, J.side[1].an, .5), hip: J => J.pel };
  let rw = 0, rh = 0, handView = null;

  const view = { canvas: R.domElement, kit: { T, S, V, M, RAD, mat, toon, part, loft, place, over, outline, ramp, wallMat, volMat, v3, ars, seg2, marks: [line, comDot, endDot, ring] },
    /* 自动镜头要推近的位置：'body' 或 'hands' 'feet' 'hip' 'hL' 'hR' 'fL' 'fR' */
    focus(m, t, k) { if (m.kind === 'hand' || !k || k === 'body') return m.center; const J = poseAt(m, t); return FOCUS[k] ? FOCUS[k](J) : anchor(J, k); },
    /* 配色由组件从网页的主题变量传进来，小人本身不变 */
    theme(p) { S.background = new T.Color(p.bg); floor.material.color.set(p.floor); wallMat.color.set(p.wall); volMat.color.set(p.wall).multiplyScalar(.74); for (const g of cache.values()) for (const [mt] of g.userData.sides) mt.color.copy(mt.userData.vol ? volMat.color : wallMat.color); tmat.color.set(p.nut); matPad.material.color.set(p.pad); hemi.color.set(0xffffff); hemi.groundColor.set(p.ground); hemi.intensity = p.dark ? .5 : .62; S.fog = new T.Fog(S.background, 7, 15); },
    /* 画一帧：m 动作，t 秒，c 镜头 {az, el, dist}，w×h 像素；返回画面在共用画布里的位置 */
    draw(m, t, c, focus, w, h, opt) {
      if (w > rw || h > rh) { rw = Math.max(rw, w); rh = Math.max(rh, h); R.setPixelRatio(1); R.setSize(rw, rh, false); }
      R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h); R.setScissorTest(true); cam.aspect = w / h; cam.updateProjectionMatrix();
      rig.use(m); const hand = m.kind === 'hand'; setHolds(m); man.visible = !hand; floor.visible = matPad.visible = !hand; wall.visible = !hand && !m.free; if (wall.visible) setWall(); if (handView) handView.group.visible = hand;
      if (hand) { handView = handView || window.Climb3D.createHand(view.kit); handView.group.visible = true; }
      sun.position.set(m.center[0] - 1.6, 4.1, 3.6); sun.target.position.set(...m.center);
      let J, g; if (hand) { J = handView.draw(m, t, opt); g = J.gauge; } else {
      J = poseAt(m, t); torso(J);
      const f = V.mul(M.vec(J.Rc, [0, 0, 1]), -1);
      J.side.forEach((o, s) => {
        const L = limbs[s], sg = s ? 1 : -1, hd = o.hd;
        place(L.upper, o.sh, V.sub(o.el, o.sh), f); place(L.fore, o.el, V.sub(o.wr, o.el), f);
        place(L.thigh, o.hip, V.sub(o.kn, o.hip), V.mul(V.sub(V.lerp(o.hip, o.an, .5), o.kn), -1)); place(L.shorts, o.hip, V.sub(o.kn, o.hip), V.mul(V.sub(V.lerp(o.hip, o.an, .5), o.kn), -1));
        place(L.shank, o.kn, V.sub(o.an, o.kn), V.mul(V.sub(V.lerp(o.hip, o.an, .5), o.kn), -1));
        place(L.shoe, o.an, o.fd, V.mul(o.sole, -1)); place(L.sole, o.an, o.fd, V.mul(o.sole, -1));
        place(L.hand, o.wr, hd, o.palm); const hq = J.q.hand[s], k = hq.curl === undefined ? .35 + smooth(hq.w) * .95 : hq.curl;
        L.fing.forEach(([a, b], i) => { a.rotation.x = k * .95 + i * .03; b.rotation.x = k * .9; });
        place(traps[s], V.add(J.ch, M.vec(J.Rc, [sg * .05, -.03, 0])), V.sub(o.sh, V.add(J.ch, M.vec(J.Rc, [sg * .05, -.03, 0]))), f);
      });
      place(neck, J.neck, V.sub(J.skull, J.neck), f);
      const hf = M.vec(J.Rh, [0, 0, -1]); place(head, J.head, M.vec(J.Rh, [0, 1, 0]), hf);
      const hv = velAt(m, Math.max(0, t - .05)), hu = M.vec(J.Rh, [0, 1, 0]), hx = V.cross(hu, hf); comb([-V.dot(hv, hx) * .32, -V.dot(hv, hu) * .32, -V.dot(hv, hf) * .32]);
      g = gauge(m, t, J); for (const o of [line, comDot, endDot, ring]) o.visible = opt.mark && !!g.a; if (g.a) seg2(g.a, g.b, g.ok ? 0x18a058 : 0xff3d6e);
      /* 发力箭头 [开始, 结束, 部位, 方向]：蓝 = 手拉，绿 = 脚和身体推 */
      const A = opt.mark ? (m.arrows || []).filter(x => t >= x[0] && t <= x[1]) : [];
      ars.forEach((a, i) => { const x = A[i]; a.visible = !!x; if (x) a.set(anchor(J, x[2]), x[3], x[2][0] === 'h' ? 0x1f7fe8 : 0x18a058, x[4]); }); }
      const cd = [Math.sin(c.az * RAD) * Math.cos(c.el * RAD), Math.sin(c.el * RAD), Math.cos(c.az * RAD) * Math.cos(c.el * RAD)];
      for (const [mt, n] of holds.userData.sides) { mt.opacity = n && V.dot(cd, V.norm(n)) < -.05 ? .16 : 1; mt.depthWrite = mt.opacity === 1; }
      const behind = Math.cos(c.az * RAD) < -.05; wallMat.opacity = tmat.opacity = behind ? .13 : opt.ghost ? .3 : 1; wallMat.depthWrite = !(behind || opt.ghost); 
      const tg = focus || m.center, D = c.dist * m.span * Math.max(1.02 / Math.tan(16 * RAD) / 2, .93 / Math.tan(16 * RAD) / 2 / cam.aspect), ca = Math.cos(c.el * RAD);
      cam.position.set(tg[0] + Math.sin(c.az * RAD) * ca * D, tg[1] + Math.sin(c.el * RAD) * D, tg[2] + Math.cos(c.az * RAD) * ca * D); cam.lookAt(tg[0], tg[1], tg[2]); R.render(S, cam); J.gauge = g; J.y0 = rh - h; return J;
    } };
  /* 每个动作只讲一个量。返回 {a, b} 画线，txt 显示在角上，ok 变绿 */
  function gauge(m, t, J) {
    const cm = x => Math.round(x * 100) + ' 厘米', G0 = m.gauge && m.gauge.split(':'), k = G0 && (!m.gaugeT || m.gaugeT.some(w => t >= w[0] && t <= w[1])) && G0[0], s = G0 && G0[1] === 'R' ? 1 : 0;
    if (k === 'stand') { const f = J.side[Math.round(track(m.stand, t))].ball, x = J.com[0] - f[0]; return { a: J.com, b: [J.com[0], f[1] - .02, J.com[2]], ok: Math.abs(x) < .06, txt: '重心偏离支撑脚 ' + cm(Math.abs(x)) }; }
    if (k === 'hip') { const r = env.wall * RAD, c = Math.cos(r), d = (J.pel[2] - wallZ(J.pel[1])) * c; return { a: J.pel, b: V.add(J.pel, V.mul([0, Math.sin(r), -c], d)), ok: d < .26, txt: '髋离墙 ' + cm(d) }; }
    if (k === 'over') { const y = m.stand === undefined ? 0 : J.side[Math.round(track(m.stand, t))].ball[1], f = V.lerp(J.side[0].ball, J.side[1].ball, m.stand === undefined ? .5 : Math.round(track(m.stand, t))), d = J.com[2] - f[2]; return { a: J.com, b: [J.com[0], f[1], J.com[2]], ok: d < .12, txt: d < 0 ? '重心已在脚正上方' : '重心在脚外侧 ' + cm(d) }; }
    if (k === 'arm') { const o = J.side[s], a = Math.round(angle(o.sh, o.el, o.wr)); return { a: o.sh, b: o.tip, ok: a > 145, txt: (s ? '右' : '左') + '肘 ' + a + '°' }; }
    if (k === 'heel') { const o = J.side[s], d = o.an[1] - .06 - o.ball[1]; return { a: V.add(o.an, V.mul(o.fd, -.04)), b: o.ball, ok: d < .035, txt: '脚跟比脚尖' + (d < 0 ? '低 ' : '高 ') + cm(Math.abs(d)) }; }
    if (k === 'diag') { const h = J.side[G0[1][0] === 'R' ? 1 : 0].tip, f = J.side[G0[1][1] === 'R' ? 1 : 0].ball, u = V.norm([h[0] - f[0], h[1] - f[1], 0]), d = Math.abs((J.com[0] - f[0]) * u[1] - (J.com[1] - f[1]) * u[0]); return { a: h, b: f, ok: d < .08, txt: '重心离手脚连线 ' + cm(d) }; }
    if (k === 'plumb') { const f = J.side[Math.round(track(m.stand, t))].ball, d = J.com[2] - f[2]; return { a: J.com, b: [J.com[0], f[1], J.com[2]], ok: Math.abs(d) < .08, txt: Math.abs(d) < .08 ? '重心在脚的正上方' : d < 0 ? '身体太贴墙，差 ' + cm(-d) : '身体太靠外，差 ' + cm(d) }; }
    if (k === 'speed') { const v = velAt(m, t)[1]; return { a: J.com, b: J.com, ok: Math.abs(v) < .25, txt: '重心上升速度 ' + v.toFixed(1) + ' 米/秒' }; }
    return { txt: '' };
  }
  return view;
}
if (typeof module !== 'undefined') module.exports = createView; else (window.Climb3D = window.Climb3D || {}).createView = createView;
})();
