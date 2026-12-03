/* Hẻm thu nhỏ 3D ở đầu trang: một góc hẻm Sài Gòn buổi sáng trên một khối nhựa đường lơ lửng, bốn quán và bốn món ăn bay lơ lửng.
   - Buổi sáng là mặc định: nắng sớm chiếu xiên, dây đèn đã tắt, sương sớm tan dần lúc mở màn. Thêm ?dem vào địa chỉ để xem lại bản đêm.
   - Dựng bằng Three.js (assets/vendor/three.min.js, giấy phép MIT) như một mô hình thu nhỏ chụp bằng máy ảnh thật:
     đồ ăn, xe Cub, xe bánh mì, máy lạnh, hộp điện kế là mô hình quét từ đồ thật (canh3d.js tải và sửa); tường, mặt đường
     dùng ảnh vật liệu thật; ánh sáng môi trường HDRI; hậu kỳ quầng sáng, nhòe tilt-shift, tông phim, hạt nhiễu, mưa phùn.
     Mở bằng file:// hay chưa tải xong thì mọi thứ vẫn có bản dựng bằng code thay thế.
   - Chỉ bật khi máy đủ sức: có WebGL, không bật tiết kiệm dữ liệu, không quá ít lõi hay bộ nhớ. Không đủ thì giữ
     dây đèn và bốn biển treo vẽ bằng SVG như cũ. Thêm ?no3d vào địa chỉ để tắt hẳn (an toàn khi trình chiếu).
   - Kéo để xoay quanh hẻm; bấm ghim hay món ăn thì máy quay bay tới, món phóng to xoay dưới đèn, kèm thẻ món
     có "Món trước / Món sau" như một thực đơn 3D. Esc hoặc "Về toàn cảnh" để quay lại.
   - Cuộn xuống: máy quay hạ thấp rồi lao vào con hẻm sau lưng các quán, nối sang phần "Đứng giữa hẻm".
   - Bật giảm chuyển động: món đứng yên, máy quay chuyển ngay, không lao theo cuộn, không lắc theo chuột. */
(function () {
  'use strict';
  const hero = document.getElementById('dau-hem');
  const host = document.getElementById('hero-3d');
  const T = window.THREE;
  if (!hero || !host || !T) return;
  const qs = new URLSearchParams(location.search);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const SANG = !qs.has('dem');

  function capable() {
    if (qs.has('no3d')) return false;
    const c = navigator.connection; if (c && c.saveData) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return false;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 3) return false;
    try { const cv = document.createElement('canvas'); return !!(cv.getContext('webgl2') || cv.getContext('webgl')); } catch (e) { return false; }
  }
  if (!capable()) return;
  const C3 = window.Canh3D && window.Canh3D.ok ? window.Canh3D : null;

  const canvas = host.querySelector('.h3-canvas');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: !coarse, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { return; }
  const SHADOWS = !coarse;
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = SANG ? 1.0 : 1.25;
  // nền cảnh: buổi sáng là màn sương nắng cùng màu tường của trang, cảnh liền với trang
  renderer.setClearColor(SANG ? 0xd9ecdf : 0x0d0f12, 1);
  renderer.shadowMap.enabled = SHADOWS;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(SANG ? 0xd9ecdf : 0x0d0f12, SANG ? .011 : .038);
  const camera = new T.PerspectiveCamera(30, 1, .1, 90);
  // hậu kỳ như máy ảnh: vẽ vào ảnh dải động cao, quầng sáng quanh đèn, nhòe tilt-shift trên dưới, tông phim
  const post = window.Canh3D ? window.Canh3D.post(renderer, scene, camera, { bloom: SANG ? [.28, .4, 2.0] : [.5, .35, 1.05], ao: [.75, 1.0, 2.8], aoHalf: coarse, tilt: coarse ? true : 'bokeh', msaa: !coarse, stencil: true, lift: SANG ? 0x0c1a16 : 0x0d0f12, expo: SANG ? 1.1 : 1.22 }) : null;
  if (post && SANG) {
    // màu tuyến tính đã tính ngược qua tông phim của hậu kỳ để ra đúng #d9ecdf trên màn hình
    renderer.setClearColor(new T.Color(.528, .992, .751), 1); scene.fog.color.setRGB(.528, .992, .751);
    post.fin.uVig.value = .12;
  } else if (post) { renderer.setClearColor(0x000000, 1); scene.fog.color.setRGB(.002, .0026, .0042); }
  const TAU = Math.PI * 2;
  const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

  // cảnh mở màn: máy quay hạ từ trên trời mưa xuống hẻm, sương tan dần, sáng dần; chờ các mô hình chính tải xong (tối đa ~2 giây)
  // không dùng cảnh mở màn (máy quay hạ từ trên cao, sương tan, sáng dần): cảnh hiện ngay ở tư thế toàn cảnh
  let introT = 1;
  const t0 = performance.now();
  const pending = new Set();
  function track(pr) { pending.add(pr); const done = () => pending.delete(pr); pr.then(done, done); return pr; }

  /* ---------- vật liệu và hình khối dùng chung ---------- */
  const MAT = {};
  // màu viết bằng mã hex là màu sRGB, còn cảnh được tính trong không gian tuyến tính (hậu kỳ mới đổi sang sRGB):
  // phải đổi trước, không thì màu bị bạc thếch (áo xanh thành xanh nhạt, da người thành trắng như hình nộm)
  const lc = c => (post && typeof c === 'number') ? new T.Color(c).convertSRGBToLinear() : c;
  function mat(color, o) {
    o = Object.assign({}, o || {});
    if (typeof o.emissive === 'number') o.emissive = lc(o.emissive);
    return new T.MeshStandardMaterial(Object.assign({ color: lc(color), roughness: .72, metalness: 0, envMapIntensity: .2 }, o));
  }
  function mesh(geo, m, parent, x, y, z, shadow) {
    const o = new T.Mesh(geo, m);
    o.position.set(x || 0, y || 0, z || 0);
    if (shadow !== false) { o.castShadow = SHADOWS; o.receiveShadow = SHADOWS; }
    (parent || scene).add(o);
    return o;
  }
  const box = (w, h, d, m, p, x, y, z) => mesh(new T.BoxGeometry(w, h, d), m, p, x, y, z);
  const cyl = (rt, rb, h, m, p, x, y, z, seg) => mesh(new T.CylinderGeometry(rt, rb, h, seg || 20), m, p, x, y, z);
  const sph = (r, m, p, x, y, z, ws) => mesh(new T.SphereGeometry(r, ws || 20, Math.round((ws || 20) * .7)), m, p, x, y, z);
  function canvasTex(w, h, draw, color) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    if (color !== false) t.encoding = T.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  function roundRect(w, h, r) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  // khối bo góc nằm ngang (mặt trên ở y = top)
  function slab(w, d, h, r, mats, parent, top, bevel) {
    const g = new T.ExtrudeGeometry(roundRect(w, d, r), { depth: h, bevelEnabled: !!bevel, bevelThickness: bevel || 0, bevelSize: bevel || 0, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(-Math.PI / 2); g.translate(0, top - h - (bevel || 0), 0);
    return mesh(g, mats, parent);
  }
  const glowTex = canvasTex(128, 128, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.55)'); gr.addColorStop(.45, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  function glow(color, size, parent, x, y, z, op) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: op == null ? 1 : op, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, y, z); s.scale.set(size, size, 1);
    (parent || scene).add(s);
    return s;
  }
  const smokeTex = canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });

  /* ---------- khối hẻm lơ lửng ---------- */
  const asphaltTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#25282d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 30 + rnd() * 40; g.fillStyle = `rgba(${v},${v + 2},${v + 6},${.25 + rnd() * .4})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
    g.strokeStyle = 'rgba(10,10,12,.55)'; g.lineWidth = 2;
    for (let i = 0; i < 7; i++) { g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - .5) * 60; y += (rnd() - .5) * 60; g.lineTo(x, y); } g.stroke(); }
  });
  asphaltTex.wrapS = asphaltTex.wrapT = T.RepeatWrapping; asphaltTex.repeat.set(.09, .09);
  MAT.asphalt = C3 ? C3.pbr('nhua-duong', { rough: true, roughness: .78, normal: .9, env: .3, color: 0x9a9a9a }) : mat(0xffffff, { map: asphaltTex, roughness: .5 });
  MAT.curb = C3 ? C3.pbr('vua-bong', { color: 0x6b655d, roughness: .95 }) : mat(0x8d877c, { roughness: .9 });
  const island = new T.Group(); scene.add(island);
  const top = slab(13.2, 9.6, .9, 1.3, [MAT.asphalt, MAT.curb], island, .12, .1);
  if (C3) C3.uv(top.geometry, .32);
  // vũng nước: mặt bóng bắt ánh đèn
  // vũng nước ghi dấu (stencil) để bóng đèn lộn ngược chỉ hiện trong vũng
  MAT.puddle = mat(SANG ? 0x3a4347 : 0x0a0d12, { roughness: SANG ? .1 : .03, metalness: .5, envMapIntensity: SANG ? .55 : .9, stencilWrite: !!post, stencilRef: 1, stencilFunc: T.AlwaysStencilFunc, stencilZPass: T.ReplaceStencilOp });
  const puddles = [];
  [[-1.8, 3.6, 1.6, .7], [1.6, 3.4, 1.2, .5], [-4.6, -.8, 1.0, .45], [3.3, -2.0, 1.4, .5], [.2, -1.2, .8, .4]].forEach(([x, z, a, b]) => {
    const g = new T.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2); g.scale(a, 1, b);
    const p = mesh(g, MAT.puddle, island, x, .135, z, false); p.receiveShadow = SHADOWS; p.renderOrder = -1; puddles.push(p);
  });
  // nắp cống
  const man = cyl(.42, .42, .02, mat(0x2f2f33, { roughness: .4, metalness: .6 }), island, -2.6, .13, -2.2, 24); man.castShadow = false;

  /* ---------- hai dãy nhà ống và con hẻm sâu phía sau ---------- */
  // mặt tiền nhà ống: nền là ảnh tường vữa thật nhuộm màu sơn, cửa cuốn là ảnh tôn thật;
  // kèm một ảnh phát sáng riêng chỉ có các ô cửa đang bật đèn
  const IMG = {};
  function photo(name) {
    if (!C3) return null;
    if (!IMG[name]) { const im = new Image(); im.decoding = 'async'; im.src = 'assets/3d/tex/' + name + '-diff.jpg'; IMG[name] = im; }
    return IMG[name];
  }
  const ready = im => im && im.complete && im.naturalWidth > 0;
  function facadeTex(paint, floors, wall) {
    const lay = []; for (let f = 1; f < floors; f++) lay.push({ lit: rnd() < .6, col: rnd() < .7 ? '#ffc777' : '#ffe2b0' });
    const dirt = Array.from({ length: 1600 }, () => [rnd(), rnd(), rnd() * .08, 2 + rnd() * 6, 2 + rnd() * 10]);
    const streak = Array.from({ length: 14 }, () => [rnd(), rnd() * .5, 3 + rnd() * 6]);
    const im = photo(wall), ton = photo('ton');
    const drawMap = (g, w, h) => {
      if (ready(im)) {
        g.drawImage(im, 0, 0, w, w); g.drawImage(im, 0, w, w, w);
        g.globalCompositeOperation = 'color'; g.fillStyle = paint; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'soft-light'; g.fillStyle = paint; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
      } else {
        g.fillStyle = paint; g.fillRect(0, 0, w, h);
        dirt.forEach(([x, y, a, dw, dh]) => { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(x * w, y * h, dw * 2, dh * 2); });
      }
      // vệt mưa ố
      streak.forEach(([x, y, sw]) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(20,14,8,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x * w, y * h, sw * 2, h * .5); });
      const fh = h / floors;
      lay.forEach((L, i) => {
        const y = h - (i + 2) * fh;
        g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, y + fh - 12, w, 12);
        g.fillStyle = SANG ? (L.lit ? '#7d97a3' : '#465a64') : (L.lit ? L.col : '#161a20');
        g.fillRect(w * .22, y + fh * .2, w * .56, fh * .55);
        g.fillStyle = 'rgba(30,24,18,.8)';
        for (let k = 0; k < 7; k++) g.fillRect(w * .22 + k * w * .56 / 6 - 4, y + fh * .2, 8, fh * .55);
        g.fillRect(w * .22, y + fh * .45, w * .56, 6);
      });
      // tầng trệt: cửa cuốn tôn
      const y0 = h - fh, sx = w * .08, sw = w * .84, sy = y0 + fh * .12, sh = fh * .88;
      if (ready(ton)) {
        g.save(); g.translate(sx + sw / 2, sy + sh / 2); g.rotate(Math.PI / 2); g.drawImage(ton, -sh / 2, -sw / 2, sh, sw); g.restore();
        g.fillStyle = 'rgba(40,44,50,.35)'; g.fillRect(sx, sy, sw, sh);
      } else {
        g.fillStyle = '#3a3d42'; g.fillRect(sx, sy, sw, sh);
        for (let k = 0; k < 26; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.18)'; g.fillRect(sx, sy + k * sh / 26, sw, sh / 52); }
      }
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(sx - 6, sy - 10, sw + 12, 12);
    };
    const drawEmit = (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      const fh = h / floors;
      lay.forEach((L, i) => {
        if (!L.lit) return;
        const y = h - (i + 2) * fh, x = w * .22, rw = w * .56, ry = y + fh * .2, rh = fh * .55;
        g.fillStyle = L.col; g.fillRect(x, ry, rw, rh);
        g.fillStyle = 'rgba(30,24,18,.85)'; for (let k = 0; k < 7; k++) g.fillRect(x + k * rw / 6 - 4, ry, 8, rh);
      });
    };
    const map = canvasTex(512, 1024, drawMap), emit = canvasTex(512, 1024, drawEmit);
    const redraw = () => { const c = map.image, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); drawMap(g, c.width, c.height); map.needsUpdate = true; };
    [im, ton].forEach(x => { if (x && !ready(x)) x.addEventListener('load', redraw); });
    return { map, emit };
  }
  MAT.wallSide = C3 ? C3.pbr('vua-bong', { color: 0x8a8279, roughness: .95 }) : mat(0x6b625a, { roughness: .95 });
  function house(x, w, h, paint, floors, wall) {
    const tex = facadeTex(paint, floors, wall);
    const front = mat(0xffffff, { map: tex.map, emissive: 0xffffff, emissiveMap: tex.emit, emissiveIntensity: SANG ? 0 : 1.6, roughness: .85 });
    const g = new T.Group(); g.position.set(x, .12, -3.6); island.add(g);
    const b = mesh(new T.BoxGeometry(w, h, 2.2), [MAT.wallSide, MAT.wallSide, mat(0x3c3833), MAT.wallSide, front, MAT.wallSide], g, 0, h / 2, -1.1);
    if (C3) C3.uv(b.geometry, .45, (nx, ny, nz) => nz > .9);
    b.receiveShadow = SHADOWS;
    // ban công, lan can, cây kiểng, đồ phơi
    const rail = mat(0x2b2b2e, { roughness: .5, metalness: .5 });
    for (let f = 1; f < floors; f++) {
      const y = f * h / floors;
      box(w * .78, .1, .55, mat(0x8f877d), g, 0, y, .27);
      box(w * .78, .05, .04, rail, g, 0, y + .55, .53);
      for (let k = 0; k <= 8; k++) box(.03, .5, .03, rail, g, -w * .39 + k * w * .78 / 8, y + .3, .53);
      if (f % 2) for (let k = 0; k < 3; k++) sph(.16, mat(0x3f7a3a), g, -w * .3 + k * .45, y + .2, .3, 10);
      else {
        const cols = [0x2f6fd0, 0xd8322a, 0xf2efe8, 0xe0b030];
        for (let k = 0; k < 4; k++) { const c = box(.28, .42, .02, mat(cols[k % 4], { side: T.DoubleSide }), g, -w * .28 + k * .36, y + .95, .45); c.rotation.z = (rnd() - .5) * .2; }
        box(w * .7, .015, .015, rail, g, 0, y + 1.18, .45);
      }
    }
    // máy lạnh, đồng hồ điện: bản dựng tạm, có mô hình quét thì thay
    const ac = box(.7, .45, .35, mat(0xd8d5cf, { roughness: .5 }), g, w * .32, h * .55, .2);
    const meter = box(.32, .42, .12, mat(0x55585c), g, -w * .38, 1.6, .08);
    scan('maylanh', .78, 'x', m => { m.position.set(w * .32, h * .55 - .35, m.userData.size.z * .5 - .05); g.add(m); ac.visible = false; });
    scan('dienke', 1.25, 'x', m => { m.position.set(-w * .3, 1.05, .02); g.add(m); meter.visible = false; });
    return g;
  }
  // tải mô hình quét, đặt vào cảnh khi xong; lỗi thì giữ bản dựng bằng code
  function scan(name, size, by, place) {
    if (!C3) return;
    track(C3.get(name, size, by, SHADOWS)).then(m => { m.traverse(o => { if (o.isMesh) o.material.envMapIntensity = .45; }); place(m); })
      .catch(e => console.warn('hem3d: không tải được', name, e && e.message));
  }
  house(-3.75, 5.3, 8.4, '#c9a552', 4, 'vua-xam');
  house(3.75, 5.3, 7.0, '#8fb3a1', 3, 'vua-xanh');
  // hẻm sâu phía sau: hai bức tường chạy vào bóng tối, vài bóng đèn xa
  const deep = new T.Group(); deep.position.set(0, .12, -4.7); island.add(deep);
  mesh(new T.BoxGeometry(2.1, .3, 16), MAT.asphalt, deep, 0, -.15, -8);
  const dWall = C3 ? C3.pbr('vua-bong', { color: 0x6a625a, roughness: .95 }) : mat(0x4a4540, { roughness: .95 });
  const dFloor = deep.children[deep.children.length - 1]; if (C3) C3.uv(dFloor.geometry, .32);
  for (let i = 0; i < 4; i++) {
    const z = -2 - i * 4, hL = 6 + (i % 2) * 2, hR = 7 - (i % 2) * 1.5;
    const wl = box(.4, hL, 4, dWall, deep, -1.25, hL / 2, z), wr = box(.4, hR, 4, dWall, deep, 1.25, hR / 2, z);
    if (C3) { C3.uv(wl.geometry, .45); C3.uv(wr.geometry, .45); }
    if (!SANG) glow(0xffb43a, 1.1, deep, (i % 2 ? .5 : -.5), 3.2, z, .9);
    const w = box(.5, .7, .05, mat(0x111111, { emissive: 0xffb060, emissiveIntensity: !SANG && i % 2 ? .6 : 0 }), deep, i % 2 ? -1.04 : 1.04, 2.4, z + .6);
    w.rotation.y = Math.PI / 2;
  }
  const deepLight = new T.PointLight(0xffa64a, SANG ? 0 : .9, 10, 2); deepLight.position.set(0, 3, -7); deep.add(deepLight);

  /* thành phố xa sau mưa: dãy cao ốc, chung cư, nhà phố tối với cửa sổ sáng đèn (vàng ấm, trắng lạnh, ánh tivi xanh, vài ô
     đèn ngủ cam), đèn đỏ chớp trên nóc nhà cao, biển quảng cáo mờ; nằm xa ngoài vùng nét của ống kính nên cửa sổ nhòe thành
     đốm sáng tròn; một lớp hơi nước sáng mờ ở chân trời như thành phố vừa tạnh mưa. */
  const city = new T.Group(); scene.add(city);
  const winTexes = [0, 1, 2, 3].map(v => {
    const t = canvasTex(256, 512, (c, w, h) => {
      c.fillStyle = SANG ? ['#c3d2d4', '#d4d2c6', '#bccdd3', '#d9d0c0'][v] : '#06070a'; c.fillRect(0, 0, w, h);
      const cols = [8, 6, 10, 5][v], rows = [24, 20, 30, 16][v], cw = w / cols, ch = h / rows, fill = [.38, .5, .3, .55][v];
      if (SANG) {
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          c.fillStyle = rnd() < .06 ? '#c9d7db' : '#93a7ae'; c.globalAlpha = .55 + rnd() * .3;
          c.fillRect(x * cw + cw * .18, y * ch + ch * .22, cw * .64, ch * .52);
        }
        c.globalAlpha = 1;
        for (let y = 0; y < rows; y += 3) { c.fillStyle = 'rgba(60,70,72,.18)'; c.fillRect(0, y * ch, w, ch * .12); }
        return;
      }
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const r = rnd(); if (r > fill) continue;
        const q = r / fill;
        c.fillStyle = q < .58 ? '#ffc777' : q < .82 ? '#eaf2ff' : q < .92 ? '#7fa8ff' : '#ff9a58';
        c.globalAlpha = .5 + rnd() * .5; c.fillRect(x * cw + cw * .18, y * ch + ch * .22, cw * .64, ch * .52);
      }
      c.globalAlpha = 1;
      for (let y = 0; y < rows; y += 3) { c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, y * ch, w, ch * .12); }        // gờ sàn
    });
    t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  });
  const cityK = SANG ? (post ? .62 : .85) : (post ? 1.25 : .9);
  const winMats = winTexes.map(t => new T.MeshBasicMaterial({ map: t, color: SANG ? new T.Color(cityK * .92, cityK, cityK) : new T.Color(cityK, cityK * .95, cityK * .9), fog: false }));
  const cityDark = new T.MeshBasicMaterial({ color: SANG ? (post ? new T.Color(.3, .42, .43) : 0x9fb0b4) : 0x050608, fog: false });
  const CITY_N = coarse ? 14 : 30, aviation = [];
  for (let i = 0; i < CITY_N; i++) {
    const a = -1.4 + i * (2.8 / CITY_N) + (rnd() - .5) * .06, r = 31 + rnd() * 13, tall = rnd() < .22, h = (tall ? 22 : 7) + rnd() * (tall ? 18 : 12), w = 3 + rnd() * 4.5;
    const geo = new T.BoxGeometry(w, h, 3);
    // ô cửa theo đúng cỡ nhà: mặt trước lặp ảnh theo bề rộng, chiều cao
    const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 4.5, uv.getY(k) * h / 11);
    const b = new T.Mesh(geo, [cityDark, cityDark, cityDark, cityDark, winMats[i % 4], cityDark]);
    b.position.set(Math.sin(a) * r, h / 2 - 7, -Math.cos(a) * r); b.lookAt(0, b.position.y, 0); city.add(b);
    if (tall && !coarse && !SANG) aviation.push({ s: glow(0xff2a1a, 1.2, city, b.position.x, h - 7 + .5, b.position.z, .9), ph: rnd() * TAU });
  }
  // hơi nước sáng mờ ở chân trời: dải trụ cong cộng sáng, sáng ở dưới, tắt dần lên trên
  {
    const tex = canvasTex(8, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.62, 'rgba(255,255,255,.35)'); gr.addColorStop(.86, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.6)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    const m = new T.MeshBasicMaterial({ map: tex, color: SANG ? (post ? new T.Color(.16, .14, .1) : new T.Color(.25, .22, .16)) : post ? new T.Color(.22, .13, .07) : new T.Color(.5, .3, .18), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.BackSide, fog: false });
    const g = new T.CylinderGeometry(29, 29, 20, 48, 1, true, -1.6, 3.2); g.rotateY(Math.PI);
    const haze = new T.Mesh(g, m); haze.position.y = 1; haze.renderOrder = -2; city.add(haze);
  }

  /* ---------- dây điện chằng chịt, dây bóng đèn ---------- */
  MAT.wire = new T.MeshBasicMaterial({ color: 0x07080a });
  function sagCurve(a, b, sag) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const k = i / 12; const p = new T.Vector3().lerpVectors(a, b, k); p.y -= sag * 4 * k * (1 - k); pts.push(p); }
    return new T.CatmullRomCurve3(pts);
  }
  function wire(a, b, sag, r) { const c = sagCurve(a, b, sag); mesh(new T.TubeGeometry(c, 24, r || .014, 4), MAT.wire, island, 0, 0, 0, false); return c; }
  const V = (x, y, z) => new T.Vector3(x, y, z);
  // cột điện góc phải
  const poleM = mat(0x77736c, { roughness: .8 });
  cyl(.13, .17, 8.6, poleM, island, 6.15, 4.4, -2.0);
  box(.5, .7, .45, mat(0x4f5257), island, 6.15, 6.2, -1.7);
  for (let i = 0; i < 7; i++) wire(V(6.15, 7.6 - i * .18, -2.0), V(-6.4 + rnd() * 2, 6.2 + rnd() * 1.8, -3.6), .5 + rnd() * .5, .012);
  for (let i = 0; i < 4; i++) wire(V(6.15, 7.4 - i * .2, -2.0), V(6.0, 6.5 + rnd(), 4.6), .4, .011);
  // cột tre giữ dây đèn ở hai góc trước
  const bamboo = mat(0x9c8556, { roughness: .8 });
  cyl(.06, .07, 4.8, bamboo, island, -6.0, 2.5, 4.1, 8);
  cyl(.06, .07, 4.6, bamboo, island, 6.0, 2.4, 4.1, 8);
  const STRINGS = [[V(-6.2, 4.7, -3.5), V(6.0, 4.6, 4.1), .85], [V(6.2, 4.6, -3.5), V(-6.0, 4.8, 4.1), .85], [V(-6.2, 5.0, -3.45), V(6.2, 5.0, -3.45), .5]];
  const bulbPos = [];
  STRINGS.forEach(([a, b, sag], si) => {
    const c = wire(a, b, sag, .012);
    const n = si === 2 ? 11 : 14;
    for (let i = 1; i < n; i++) { const p = c.getPoint(i / n); bulbPos.push(p.x, p.y - .12, p.z); }
  });
  const bulbN = bulbPos.length / 3;
  const bulbMesh = new T.InstancedMesh(new T.SphereGeometry(.075, 12, 8), SANG ? new T.MeshStandardMaterial({ color: lc(0xf1ece0), roughness: .12, envMapIntensity: 1.4 }) : new T.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb43a, emissiveIntensity: post ? 5 : 2.2, roughness: .3 }), bulbN);
  const m4 = new T.Matrix4();
  for (let i = 0; i < bulbN; i++) bulbMesh.setMatrixAt(i, m4.makeTranslation(bulbPos[i * 3], bulbPos[i * 3 + 1], bulbPos[i * 3 + 2]));
  island.add(bulbMesh);
  const bulbGlowGeo = new T.BufferGeometry(); bulbGlowGeo.setAttribute('position', new T.Float32BufferAttribute(bulbPos, 3));
  const bulbGlow = new T.Points(bulbGlowGeo, new T.PointsMaterial({ map: glowTex, color: 0xffb43a, size: .95, transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
  island.add(bulbGlow);
  if (SANG) bulbGlow.visible = false;
  // bóng đèn soi xuống vũng nước: bản sao lật ngược qua mặt đường, chỉ vẽ nơi có vũng
  if (post && !SANG) {
    const mir = new T.Group(); mir.scale.y = -1; mir.position.y = 2 * .135; island.add(mir);
    const st = { stencilWrite: true, stencilRef: 1, stencilFunc: T.EqualStencilFunc, stencilFail: T.KeepStencilOp, stencilZFail: T.KeepStencilOp, stencilZPass: T.KeepStencilOp, depthTest: false, depthWrite: false, transparent: true };
    const mb = bulbMesh.clone(); mb.material = Object.assign(bulbMesh.material.clone(), st, { opacity: .7 }); mb.renderOrder = 3; mir.add(mb);
    const mg = bulbGlow.clone(); mg.material = Object.assign(bulbGlow.material.clone(), st, { opacity: .5, size: 1.3 }); mg.renderOrder = 3; mir.add(mg);
  }
  const bulbLights = (SANG ? [] : [V(-3, 4.1, 0), V(3, 4.1, 0), V(0, 4.2, 2.8), V(0, 4.3, -2.6)]).map(p => {
    const l = new T.PointLight(0xffb45a, 1.25, 9.5, 2); l.position.copy(p); island.add(l); return l;
  });

  /* ---------- không khí đêm (canh3d.js · fx): nón sáng dưới dây đèn, vũng sáng trên đường, hai biển neon ----------
     Hình cộng sáng không thêm đèn thật, máy gần như không nặng thêm. */
  const FXo = C3 && C3.fx;
  const neonMats = [];
  if (FXo && post && !SANG) {
    bulbLights.forEach((l, i) => {
      const c = new T.Mesh(FXo.coneGeo(2.1, 4.25), FXo.coneMat(0xffb060, .1)); c.position.set(l.position.x, l.position.y + .55, l.position.z); island.add(c);
      const pg = new T.PlaneGeometry(4.4, 4.4); pg.rotateX(-Math.PI / 2);
      const p = new T.Mesh(pg, FXo.glowMat(0xffa850, .26)); p.position.set(l.position.x, .145, l.position.z); p.renderOrder = 1; island.add(p);
    });
    // biển neon trên mặt tiền hai căn nhà: chữ ống màu, quầng màu hắt lên tường
    const neonSign = (lines, color, tw, th, w, h, x, y, z, k, flick) => {
      const tex = FXo.neon(lines, { color, w: tw, h: th }); tex.encoding = T.sRGBEncoding;
      const m = new T.MeshBasicMaterial({ map: tex, color: new T.Color(k, k, k), toneMapped: false });
      const s = new T.Mesh(new T.PlaneGeometry(w, h), m); s.position.set(x, y, z); island.add(s);
      const back = new T.Mesh(new T.BoxGeometry(w + .08, h + .08, .06), mat(0x16171a, { roughness: .5, metalness: .5 })); back.position.set(x, y, z - .04); island.add(back);
      const gm = FXo.glowMat(color, .42), gl = new T.Mesh(new T.PlaneGeometry(w * 2.6, h * 2), gm); gl.position.set(x, y, z - .005); island.add(gl);
      neonMats.push({ m, gm, k, flick, ph: rnd() * 9 });
    };
    neonSign(['NHÀ', 'NGHỈ'], '#3dffc0', 256, 720, .5, 1.42, -1.62, 3.55, -3.5, 2.2, false);
    neonSign(['PHỞ BÒ 24H'], '#ff4fa3', 1024, 256, 2.1, .52, 3.6, 3.2, -3.5, 2.1, true);
  }

  /* ---------- người bán, người ăn ---------- */
  const skin = mat(0xc99268, { roughness: .8 });
  function person(o) {
    const g = new T.Group();
    const shirt = mat(o.shirt), pants = mat(o.pants || 0x2b2f3a);
    const legY = o.sit ? .42 : .42;
    [-.09, .09].forEach(x => {
      if (o.sit) { const th = mesh(new T.CapsuleGeometry(.075, .3, 4, 8), pants, g, x, .48, .16); th.rotation.x = Math.PI / 2; mesh(new T.CapsuleGeometry(.07, .26, 4, 8), pants, g, x, .22, .34); }
      else mesh(new T.CapsuleGeometry(.075, .42, 4, 8), pants, g, x, legY, 0);
    });
    const body = mesh(new T.CapsuleGeometry(.19, .36, 6, 12), shirt, g, 0, o.sit ? .86 : .98, 0);
    if (o.apron) mesh(new T.BoxGeometry(.3, .42, .02), mat(o.apron), g, 0, o.sit ? .8 : .92, .19);
    const head = sph(.15, skin, g, 0, o.sit ? 1.36 : 1.48, 0, 16);
    sph(.152, mat(0x17140f, { roughness: .9 }), g, 0, (o.sit ? 1.36 : 1.48) + .03, -.02, 16).scale.set(1, .85, 1);
    if (o.hat === 'non') { const h = mesh(new T.ConeGeometry(.36, .2, 22), mat(0xd9c38f, { roughness: .9 }), g, 0, (o.sit ? 1.36 : 1.48) + .2, 0); h.castShadow = SHADOWS; }
    if (o.hat === 'cap') mesh(new T.CylinderGeometry(.155, .16, .08, 16), mat(o.capColor || 0xd8322a), g, 0, (o.sit ? 1.36 : 1.48) + .12, 0);
    const arms = [-1, 1].map(s => {
      const pivot = new T.Group(); pivot.position.set(s * .24, o.sit ? 1.06 : 1.18, 0); g.add(pivot);
      const a = mesh(new T.CapsuleGeometry(.055, .32, 4, 8), shirt, pivot, 0, -.2, 0);
      const hand = sph(.055, skin, pivot, 0, -.42, 0, 8);
      pivot.rotation.z = s * .12;
      return pivot;
    });
    g.userData = { arms, head, body, base: 0, ph: rnd() * TAU };
    return g;
  }

  /* ---------- biển hiệu vẽ bằng canvas (phông của web) ---------- */
  const signs = [];
  function sign(w, h, draw, parent, x, y, z, ry, emissive) {
    const tex = canvasTex(Math.round(w * 220), Math.round(h * 220), draw);
    const front = mat(0xffffff, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: (emissive || .35) * (SANG ? .18 : 1), roughness: .6 });
    const edge = mat(0xb8bec4, { metalness: .5, roughness: .4 });
    const s = mesh(new T.BoxGeometry(w, h, .05), [edge, edge, edge, edge, front, edge], parent, x, y, z);
    s.rotation.y = ry || 0;
    signs.push({ tex, draw, w, h, mat: front });
    return s;
  }
  function redrawSigns() { signs.forEach(s => { const c = s.tex.image, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); s.draw(g, c.width, c.height); s.tex.needsUpdate = true; }); }
  const F = { sign: '"Anton","Be Vietnam Pro",sans-serif', mark: '"Sriracha","Be Vietnam Pro",sans-serif', brush: '"Protest Revolution","Be Vietnam Pro",sans-serif', body: '"Be Vietnam Pro",system-ui,sans-serif' };
  function fitText(g, t, fam, size, maxW) { let s = size; do { g.font = `${s}px ${fam}`; s -= 4; } while (g.measureText(t).width > maxW && s > 12); }

  // gom các mảnh nhỏ cùng vật liệu thành một khối cho ít lượt vẽ: add(hình, vật liệu, x, y, z, xoay x, y, z), xong thì done(cha)
  function Kit() {
    const bins = new Map(), U = T.BufferGeometryUtils;
    return {
      add(geo, m, x, y, z, rx, ry, rz) {
        if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz);
        geo.translate(x || 0, y || 0, z || 0);
        if (!bins.has(m)) bins.set(m, []); bins.get(m).push(geo); return geo;
      },
      done(parent) {
        bins.forEach((list, m) => {
          const merged = U && U.mergeBufferGeometries ? U.mergeBufferGeometries(list.map(g => g.index ? g.toNonIndexed() : g), false) : null;
          if (merged) mesh(merged, m, parent); else list.forEach(g => mesh(g, m, parent));
        });
        bins.clear();
      }
    };
  }
  // ván gỗ ghép của xe hủ tiếu: nhiều tấm dọc lệch màu, khe tối, thớ gỗ
  MAT.cartWood = mat(0xffffff, { map: canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#8a5a30'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const v = rnd() * 34 - 17; c.fillStyle = `rgb(${138 + v | 0},${92 + v | 0},${50 + v | 0})`; c.fillRect(x + 1, 0, 30, h);
      for (let i = 0; i < 24; i++) { c.fillStyle = `rgba(60,30,10,${rnd() * .22})`; c.fillRect(x + 2 + rnd() * 28, 0, 1, h); }
      c.fillStyle = 'rgba(28,14,5,.8)'; c.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(20,10,4,.18)'; c.fillRect(rnd() * w, rnd() * h, 5 + rnd() * 6, 2); }
  }), roughness: .78 });
  /* bệ gỗ trưng bày như sa bàn trong bảo tàng: khối nhựa đường đặt trên bệ gỗ óc chó đánh dầu, chỉ đồng chạy quanh mép,
     đế dạ đen, biển đồng khắc chữ ở mặt trước. Thay cho mấy tầng đất cắt lộ ra dưới khối hẻm. */
  const woodTex = canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3e2617'); gr.addColorStop(.5, '#4d301c'); gr.addColorStop(1, '#362114'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const y = rnd() * h, a = .04 + rnd() * .11; g.strokeStyle = rnd() < .55 ? `rgba(18,9,4,${a})` : `rgba(130,86,52,${a})`; g.lineWidth = .6 + rnd() * 2.4;
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 24) g.lineTo(x, y + Math.sin(x * .0055 + i * 1.7) * 7 + (rnd() - .5) * 1.5); g.stroke();
    }
    for (let i = 0; i < 7; i++) { const x = rnd() * w, y = rnd() * h, r = g.createRadialGradient(x, y, 1, x, y, 30); r.addColorStop(0, 'rgba(16,8,4,.42)'); r.addColorStop(1, 'rgba(16,8,4,0)'); g.fillStyle = r; g.beginPath(); g.ellipse(x, y, 34, 10, 0, 0, TAU); g.fill(); }   // mắt gỗ
  });
  woodTex.wrapS = woodTex.wrapT = T.RepeatWrapping; woodTex.repeat.set(.16, .7);
  MAT.plinth = mat(0xffffff, { map: woodTex, roughness: .36, envMapIntensity: .55 });
  MAT.brass = mat(0xb58a3c, { metalness: .85, roughness: .32, envMapIntensity: .9 });
  const plinth = slab(13.9, 10.3, 1.3, 1.05, [MAT.plinth, MAT.plinth], island, -.2, .05); plinth.receiveShadow = SHADOWS;
  slab(14.06, 10.46, .035, 1.13, [MAT.brass, MAT.brass], island, -.34).castShadow = false;                     // chỉ đồng quanh mép trên (nhô ra ngoài mặt bệ)
  slab(13.5, 9.9, .06, .95, [mat(0x0b0b0c, { roughness: 1 }), mat(0x0b0b0c, { roughness: 1 })], island, -1.6).castShadow = false;    // đế dạ lùi vào trong
  // biển đồng khắc chữ: vẽ lại khi phông của web tải xong (cùng danh sách với biển hiệu)
  {
    const drawPlate = (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d9b56a'); gr.addColorStop(.45, '#b8893c'); gr.addColorStop(.55, '#caa055'); gr.addColorStop(1, '#9c7130'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 2) { c.fillStyle = `rgba(255,240,200,${rnd() * .05})`; c.fillRect(x, 0, 1, h); }               // vân xước kim loại
      c.strokeStyle = 'rgba(60,40,12,.65)'; c.lineWidth = h * .025; c.strokeRect(h * .06, h * .06, w - h * .12, h - h * .12);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(48,30,8,.92)';
      const plq = SANG ? 'HẺM SÀI GÒN · NẮNG SỚM' : 'HẺM SÀI GÒN · ĐÊM MƯA';
      fitText(c, plq, F.sign, h * .36, w * .86); c.fillText(plq, w / 2, h * .42);
      c.font = `600 ${Math.round(h * .16)}px ${F.body}`; c.fillText('mô hình thu nhỏ · tỉ lệ 1 : 25', w / 2, h * .74);
    };
    const tex = canvasTex(704, 150, drawPlate);
    const face = mat(0xffffff, { map: tex, metalness: .75, roughness: .34, envMapIntensity: .9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .12 });
    const plate = mesh(new T.BoxGeometry(2.35, .5, .025), [MAT.brass, MAT.brass, MAT.brass, MAT.brass, face, MAT.brass], island, 0, -.92, 5.214, false);
    signs.push({ tex, draw: drawPlate, w: 2.35, h: .5, mat: face });
    plate.castShadow = false;
  }

  /* ---------- bốn quán ---------- */
  const STALLS = [];
  const alu = mat(0xc9d1d8, { metalness: .6, roughness: .32 });
  const tyre = mat(0x111113, { roughness: .9 });
  const wood = mat(0x7a4a2a, { roughness: .8 });
  const stoolMat = mat(0xd23a2c, { roughness: .45 });
  function stool(parent, x, z) {
    const g = new T.Group(); g.position.set(x, 0, z); parent.add(g);
    mesh(new T.CylinderGeometry(.19, .24, .42, 4, 1, true), stoolMat, g, 0, .21, 0).rotation.y = Math.PI / 4;
    mesh(new T.CylinderGeometry(.21, .21, .04, 20), stoolMat, g, 0, .44, 0);
    return g;
  }

  // 1. xe bánh mì kính
  {
    const g = new T.Group(); g.position.set(-3.75, .12, .9); g.rotation.y = .42; island.add(g);
    const cart = new T.Group(); g.add(cart);
    [[-.6, -.28], [.6, -.28], [-.6, .28], [.6, .28]].forEach(([x, z]) => { const w = cyl(.16, .16, .08, tyre, cart, x, .16, z, 16); w.rotation.x = Math.PI / 2; });
    box(1.5, .62, .66, alu, cart, 0, .62, 0);
    box(1.52, .05, .7, alu, cart, 0, .95, 0);
    const glass = new T.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: .2, roughness: .05, metalness: .2, depthWrite: false });
    mesh(new T.BoxGeometry(1.4, .58, .6), glass, cart, 0, 1.27, 0, false);
    [[-.7, -.3], [.7, -.3], [-.7, .3], [.7, .3]].forEach(([x, z]) => box(.035, .62, .035, alu, cart, x, 1.27, z));
    box(1.5, .05, .68, alu, cart, 0, 1.58, 0);
    const loaf = mat(0xd99a4e, { roughness: .55 });
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { const l = mesh(new T.CapsuleGeometry(.055, .26, 4, 8), loaf, cart, -.45 + k * .3, 1.04 + r * .16, -.1 + r * .14); l.rotation.z = Math.PI / 2; }
    const lamp = new T.PointLight(0xffd08a, SANG ? .2 : .9, 2.6, 2); lamp.position.set(0, 1.45, 0); g.add(lamp);
    glow(0xffd08a, .8, g, 0, 1.4, .1, .5);
    const bmSign = sign(1.55, .46, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#dcebf2'); gr.addColorStop(.48, '#dcebf2'); gr.addColorStop(.5, '#c4dbe6'); gr.addColorStop(.58, '#dcebf2'); gr.addColorStop(1, '#dcebf2');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, 'BÁNH MÌ', F.sign, h * .72, w * .86);
      c.lineJoin = 'round'; c.lineWidth = h * .1; c.strokeStyle = '#ffd400'; c.strokeText('BÁNH MÌ', w / 2, h * .54);
      c.fillStyle = '#e1251b'; c.fillText('BÁNH MÌ', w / 2, h * .54);
    }, g, 0, 1.88, 0, 0, .45);
    const pl = box(.04, .32, .04, alu, g, -.7, 1.72, 0), pr2 = box(.04, .32, .04, alu, g, .7, 1.72, 0);
    scan('xebanhmi', 1.5, 'x', m => {
      cart.visible = false; g.add(m);
      const top = m.userData.size.y; bmSign.position.y = top + .32; pl.position.y = pr2.position.y = top + .1;
    });
    const v = person({ shirt: 0x2f6fd0, apron: 0xf2efe8 }); v.position.set(.1, 0, -.75); g.add(v);
    // dù vuông sọc xanh trắng cắm sau lưng cô bán: che người đứng bán, xe kính đã có nóc (ở Hẻm 360° là mái hiên bạt cùng màu);
    // đặt lùi ra sau để lúc phóng gần vào quán vẫn thấy trọn xe
    {
      const tex = canvasTex(512, 64, (c, w, h) => {
        for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#e8e0cc' : '#2f7a4a'; c.fillRect(k * w / 16, 0, w / 16 + 1, h); }
        c.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 0; k < 4; k++) c.fillRect(k * w / 4, 0, 3, h);           // nan dù
      });
      const cg = new T.ConeGeometry(1.25, .36, 4, 1, true); cg.rotateY(Math.PI / 4);
      mesh(cg, mat(0xffffff, { map: tex, side: T.DoubleSide, roughness: .6 }), g, .05, 2.4, -1.08);
      cyl(.016, .016, 2.5, alu, g, .05, 1.25, -1.08, 6);
    }
    STALLS.push({ k: 'banhmi', id: 'banh-mi', ten: 'Bánh mì', mat: 'm-glass', g, people: [v], food: V(-3.75, 3.0, .9), snd: 'crunch' });
  }
  // 2. xe hủ tiếu gõ: thùng ván gỗ ghép trên hai bánh căm, lò than dưới nồi nước lèo nhôm, tủ kiếng bày hủ tiếu, giá,
  // thịt, trứng cút; chồng tô, ống đũa, chai nước tương, tương ớt, giấm; vá treo, hai thanh tre gõ, đèn trên cần, tay đẩy
  {
    const g = new T.Group(); g.position.set(-.7, .12, 2.5); g.rotation.y = -.15; island.add(g);
    const K = Kit();
    const B = (w, h, d, m, x, y, z) => K.add(new T.BoxGeometry(w, h, d), m, x, y, z);
    const C = (rt, rb, h, m, x, y, z, seg, rx, rz) => K.add(new T.CylinderGeometry(rt, rb, h, seg || 14), m, x, y, z, rx, 0, rz);
    const darkWood = mat(0x3a2414, { roughness: .8 });
    // thùng xe: ván dọc, nẹp góc gỗ sẫm, mặt quầy bọc nhôm
    B(1.2, .58, .62, MAT.cartWood, 0, .62, 0);
    [[-.6, -.31], [.6, -.31], [-.6, .31], [.6, .31]].forEach(([x, z]) => B(.05, .6, .05, darkWood, x, .62, z));
    B(1.25, .04, .67, darkWood, 0, .92, 0);
    B(1.24, .02, .66, alu, 0, .95, 0);
    B(1.18, .03, .6, darkWood, 0, .34, 0);
    // hai bánh căm (vành, 24 căm, trục), trục ngang dưới thùng, chân chống phía trước
    [-1, 1].forEach(s => {
      const z = s * .37;
      K.add(new T.TorusGeometry(.3, .028, 8, 32), tyre, .08, .3, z);
      K.add(new T.TorusGeometry(.27, .012, 6, 32), alu, .08, .3, z);
      for (let k = 0; k < 12; k++) C(.004, .004, .54, alu, .08, .3, z, 4, 0, k * Math.PI / 12);
      C(.035, .035, .06, alu, .08, .3, z, 12, Math.PI / 2, 0);
    });
    C(.015, .015, .8, alu, .08, .3, 0, 8, Math.PI / 2, 0);
    [-1, 1].forEach(s => B(.035, .34, .035, alu, .55, .17, s * .24));
    // tay đẩy ở đầu bên trái: hai càng nhôm, thanh nắm ngang
    [-1, 1].forEach(s => C(.017, .017, .3, alu, -.75, .86, s * .2, 8, 0, Math.PI / 2));
    C(.02, .02, .48, darkWood, -.9, .86, 0, 8, Math.PI / 2, 0);
    // lò than nhỏ dưới nồi: hộp tôn có khe lửa đỏ; nồi nước lèo nhôm lớn, nắp vòm, núm, hai quai
    B(.44, .14, .44, mat(0x2a2a2d, { metalness: .5, roughness: .5 }), -.3, 1.03, 0);
    B(.3, .03, .005, mat(0x1a0a05, { emissive: 0xff5a1a, emissiveIntensity: 2.2 }), -.3, 1.0, .222);
    {
      const pot = [[.0, 0], [.22, 0], [.245, .03], [.25, .36], [.262, .37], [.262, .385], [.24, .385]].map(([r, y]) => new T.Vector2(r, y));
      K.add(new T.LatheGeometry(pot, 32), alu, -.3, 1.1, 0);
      const lid = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; lid.push(new T.Vector2(Math.max(.002, Math.cos(a) * .255), Math.sin(a) * .06)); }
      K.add(new T.LatheGeometry(lid, 32), alu, -.3, 1.485, 0);
      C(.02, .03, .04, darkWood, -.3, 1.565, 0, 10);
      [-1, 1].forEach(s => K.add(new T.TorusGeometry(.04, .008, 6, 14), alu, -.3 + s * .26, 1.42, 0, 0, Math.PI / 2, 0));
    }
    // tủ kiếng bên phải: khung nhôm, kính trong, bên trong bày hủ tiếu, giá, rau, thịt xá xíu, trứng cút, tôm
    {
      const cx = .3, cy = 1.15, cz = -.03, w = .5, h = .38, d = .42, t = .016;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => B(t, h, t, alu, cx + sx * w / 2, cy, cz + sz * d / 2));
      [-1, 1].forEach(sy => { B(w, t, t, alu, cx, cy + sy * h / 2, cz - d / 2); B(w, t, t, alu, cx, cy + sy * h / 2, cz + d / 2); B(t, t, d, alu, cx - w / 2, cy + sy * h / 2, cz); B(t, t, d, alu, cx + w / 2, cy + sy * h / 2, cz); });
      const glassM = new T.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: .18, roughness: .05, metalness: .2, depthWrite: false });
      const gl = mesh(new T.BoxGeometry(w - .01, h - .01, d - .01), glassM, g, cx, cy, cz, false); gl.renderOrder = 2;
      B(w - .02, .015, d - .02, alu, cx, cy - .02, cz);                                             // kệ giữa
      const noodle = mat(0xf4ecd6, { roughness: .6 }), sprout = mat(0xe9e3b8, { roughness: .7 }), herb = mat(0x4f9a3f, { roughness: .7 }), pork = mat(0xb5442e, { roughness: .45 }), egg = mat(0xf3ede2, { roughness: .35 }), shrimp = mat(0xf07a3c, { roughness: .4 });
      for (let k = 0; k < 3; k++) K.add(new T.SphereGeometry(.07, 12, 8).scale(1, .5, 1.2), noodle, cx - .16 + k * .1, cy - .155, cz - .1 + (k % 2) * .06);
      for (let k = 0; k < 14; k++) C(.006, .006, .07, sprout, cx + .08 + (rnd() - .5) * .14, cy - .15, cz + .08 + (rnd() - .5) * .12, 4, rnd() * 3, rnd() * 3);
      for (let k = 0; k < 6; k++) K.add(new T.SphereGeometry(.03, 8, 6), herb, cx + .16 + (rnd() - .5) * .08, cy - .14, cz - .1 + (rnd() - .5) * .1);
      for (let k = 0; k < 5; k++) C(.045, .045, .012, pork, cx - .14 + k * .02, cy + .01 + k * .012, cz + .06, 14, .3, 0);
      for (let k = 0; k < 6; k++) K.add(new T.SphereGeometry(.018, 8, 6), egg, cx + .05 + (k % 3) * .04, cy + .01, cz - .08 + Math.floor(k / 3) * .04);
      for (let k = 0; k < 3; k++) K.add(new T.TorusGeometry(.03, .011, 6, 10, Math.PI * 1.3), shrimp, cx + .16, cy + .015, cz + .06 - k * .05, Math.PI / 2, 0, k);
    }
    // chồng tô sứ viền xanh, ống đũa, chai nước tương, tương ớt, giấm trên mép quầy
    {
      const tb = []; for (let i = 0; i <= 6; i++) { const k = i / 6; tb.push(new T.Vector2(.045 + .055 * Math.sin(k * Math.PI / 2), k * .06)); }
      const bowlG = new T.LatheGeometry(tb, 20), porcelain = mat(0xf2efe8, { roughness: .25, side: T.DoubleSide }), rimBlue = mat(0x2f5fae, { roughness: .3 });
      for (let k = 0; k < 5; k++) { K.add(bowlG.clone(), porcelain, -.02, .96 + k * .022, .19); K.add(new T.TorusGeometry(.1, .004, 4, 24), rimBlue, -.02, .96 + k * .022 + .06, .19, Math.PI / 2, 0, 0); }
      C(.035, .035, .12, mat(0x8a6a3a, { roughness: .7 }), .13, 1.02, .22, 12);
      for (let k = 0; k < 9; k++) C(.0035, .0035, .2, mat(0xd8c49a), .13 + Math.cos(k) * .02, 1.1, .22 + Math.sin(k) * .02, 4, (rnd() - .5) * .3, (rnd() - .5) * .3);
      [[0x3a1a0c, .2], [0xc2261c, .25], [0xd9a441, .3]].forEach(([c, x], i) => { C(.024, .026, .14, mat(c, { roughness: .2 }), x, 1.03, .25, 12); C(.012, .012, .03, mat(i === 1 ? 0x1f6e2a : 0xf2efe8), x, 1.115, .25, 8); });
    }
    // vá múc nước lèo treo trên móc ở cần đèn, hai thanh tre gõ cột dây bên hông
    C(.006, .006, .42, alu, .5, 1.42, -.17, 6, 0, .35);
    K.add(new T.SphereGeometry(.045, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), alu, .43, 1.21, -.17);
    [0, 1].forEach(k => C(.012, .012, .24, bamboo, -.62 + k * .035, .76, .33, 6, 0, .12 + k * .1));
    K.done(g);
    // cần đèn, đèn dầu (đèn thật, quầng sáng)
    cyl(.012, .012, 1.4, alu, g, .5, 1.6, -.25, 6);
    cyl(.09, .09, .22, mat(0xffb060, { emissive: 0xff9d4a, emissiveIntensity: SANG ? .35 : 1.6 }), g, .5, 2.2, -.25, 12);
    cyl(.1, .07, .05, darkWood, g, .5, 2.33, -.25, 12);
    const ll = new T.PointLight(0xff9d4a, SANG ? .15 : .9, 3, 2); ll.position.set(.5, 2.1, -.1); g.add(ll);
    glow(0xff9d4a, 1.0, g, .5, 2.2, -.25, .8);
    sign(.82, .4, (c, w, h) => {
      c.fillStyle = '#c9a46e'; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 10) { c.fillStyle = 'rgba(0,0,0,.04)'; c.fillRect(x, 0, 2, h); }
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#17140f'; fitText(c, 'Hủ tiếu gõ', F.mark, h * .52, w * .9); c.fillText('Hủ tiếu gõ', w / 2, h * .5);
    }, g, 0, .64, .335, 0, .3).rotation.z = -.04;
    const v = person({ shirt: 0x8a6a4a, hat: 'non' }); v.position.set(-1.0, 0, .42); v.rotation.y = .6; g.add(v);
    box(.03, .03, .34, mat(0xc9a46e), v.userData.arms[1], 0, -.42, .12);
    // dù che mưa cắm sau xe, che cả xe lẫn người bán: tám múi đỏ kem xen kẽ
    {
      const tex = canvasTex(512, 64, (c, w, h) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#e9dcc0' : '#b8322a'; c.fillRect(k * w / 8, 0, w / 8, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(k * w / 8, 0, 2, h); } });
      const cg = new T.ConeGeometry(1.0, .45, 8, 1, true); mesh(cg, mat(0xffffff, { map: tex, side: T.DoubleSide, roughness: .55 }), g, -.62, 2.55, -.22);
      cyl(.016, .016, 2.45, alu, g, -.62, 1.55, -.22, 6);
    }
    STALLS.push({ k: 'hutieu', id: 'hu-tieu-go', ten: 'Hủ tiếu gõ', mat: 'm-carton', g, people: [v], food: V(-.7, 2.85, 2.5), snd: 'knockPattern', steamAt: V(-.92, 1.5, 2.6) });
  }
  // 3. cơm tấm: bếp than, biển tôn đỏ
  let coals = null, grillLight = null;
  {
    const g = new T.Group(); g.position.set(2.5, .12, .1); g.rotation.y = -.25; island.add(g);
    const post = mat(0x2b2b2e, { metalness: .5, roughness: .5 });
    box(.06, 2.6, .06, post, g, -.95, 1.3, -.3); box(.06, 2.6, .06, post, g, .95, 1.3, -.3);
    sign(2.0, .66, (c, w, h) => {
      c.fillStyle = '#d8322a'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#f4e9e0'; c.lineWidth = h * .05; c.strokeRect(h * .09, h * .09, w - h * .18, h - h * .18);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, 'CƠM TẤM', F.sign, h * .5, w * .8); c.fillText('CƠM TẤM', w / 2, h * .42);
      c.font = `700 ${Math.round(h * .14)}px ${F.body}`; c.fillText('SƯỜN · BÌ · CHẢ', w / 2, h * .76);
      c.fillStyle = '#f0d6c8'; [[.06, .14], [.94, .14], [.06, .86], [.94, .86]].forEach(([x, y]) => { c.beginPath(); c.arc(w * x, h * y, h * .035, 0, TAU); c.fill(); });
    }, g, 0, 2.35, -.3, 0, .5);
    // bếp than dài bằng thép trên bốn chân: lòng than hồng lốm đốm, ba vỉ kẹp sườn có cán dài quay về phía cô bán,
    // bao than và xô tro ở tầng dưới
    {
      const K = Kit();
      const steel = mat(0x3a3a3d, { metalness: .6, roughness: .45 }), soot = mat(0x1c1c1e, { metalness: .3, roughness: .7 });
      const cx = -.45, cz = .35;
      K.add(new T.BoxGeometry(.94, .02, .5), steel, cx, .62, cz);
      [-1, 1].forEach(s => { K.add(new T.BoxGeometry(.94, .18, .02), steel, cx, .71, cz + s * .25); K.add(new T.BoxGeometry(.02, .18, .5), steel, cx + s * .47, .71, cz); });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => K.add(new T.BoxGeometry(.035, .62, .035), steel, cx + sx * .44, .31, cz + sz * .22));
      K.add(new T.BoxGeometry(.86, .02, .42), soot, cx, .2, cz);
      K.add(new T.BoxGeometry(.32, .18, .22), mat(0x2b2620, { roughness: .95 }), cx - .2, .3, cz);                     // bao than
      K.add(new T.CylinderGeometry(.09, .08, .16, 14), soot, cx + .22, .29, cz);                                          // xô tro
      // vỉ kẹp: khung dây thép, sáu nan ngang, hai cán chụm lại thành tay cầm
      const wireM = mat(0x8d9096, { metalness: .7, roughness: .35 }), ribM = mat(0x3d1607, { roughness: .32, emissive: 0x4a0c02, emissiveIntensity: .35 });
      for (let r = 0; r < 3; r++) {
        const x0 = cx - .28 + r * .28, z0 = cz;
        [-1, 1].forEach(s => { K.add(new T.BoxGeometry(.26, .008, .008), wireM, x0, .83, z0 + s * .18); K.add(new T.BoxGeometry(.008, .008, .36), wireM, x0 + s * .13, .83, z0); });
        for (let k = 0; k < 6; k++) K.add(new T.BoxGeometry(.26, .005, .005), wireM, x0, .832, z0 - .15 + k * .06);
        [-1, 1].forEach(s => K.add(new T.BoxGeometry(.006, .006, .34), wireM, x0 + s * .05, .84, z0 - .33, 0, s * .14, 0));
        K.add(new T.CylinderGeometry(.012, .012, .1, 8), mat(0x5a3a22), x0, .845, z0 - .52, Math.PI / 2, 0, 0);
        for (let k = 0; k < 3; k++) { const gg = new T.CapsuleGeometry(.045, .12, 3, 10); gg.rotateZ(Math.PI / 2); gg.scale(1, .38, 1); K.add(gg, ribM, x0 + (rnd() - .5) * .03, .845, z0 - .11 + k * .11, 0, (rnd() - .5) * .5, 0); }
      }
      K.done(g);
      // lòng than: ảnh than hồng lốm đốm làm ảnh phát sáng (bập bùng theo cường độ ở vòng vẽ)
      const ember = canvasTex(256, 128, (c, w, h) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, r = 6 + rnd() * 14, gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,${150 + rnd() * 70 | 0},60,${.6 + rnd() * .4})`); gr.addColorStop(.6, 'rgba(180,40,8,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = 'rgba(0,0,0,.8)'; c.beginPath(); c.arc(x + r * .3, y - r * .2, r * .5, 0, TAU); c.fill(); }
      });
      coals = mesh(new T.BoxGeometry(.9, .04, .46), mat(0x120806, { emissive: 0xff5a1a, emissiveMap: ember, emissiveIntensity: 1.6, roughness: 1 }), g, cx, .7, cz, false);
    }
    grillLight = new T.PointLight(0xff5a1e, 1.4, 3.6, 2); grillLight.position.set(-.45, 1.0, .5); g.add(grillLight);
    glow(0xff5a1e, 1.4, g, -.45, .9, .4, .55);
    box(.9, .06, .55, mat(0xb9b2a6), g, .55, .75, .3); [[.15, .05], [.95, .05], [.15, .55], [.95, .55]].forEach(([x, z]) => box(.04, .72, .04, post, g, x, .37, z));
    // trên bàn: tủ kiếng nhỏ bày sườn, bì, chả; chồng dĩa; nồi cơm điện; chai nước mắm, hũ ớt; ống đũa muỗng
    {
      const K = Kit(), top = .78;
      const cx = .62, cz = .2, w = .42, h = .22, d = .28, t = .012;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => K.add(new T.BoxGeometry(t, h, t), alu, cx + sx * w / 2, top + h / 2, cz + sz * d / 2));
      [-1, 1].forEach(sz => { K.add(new T.BoxGeometry(w, t, t), alu, cx, top + h, cz + sz * d / 2); K.add(new T.BoxGeometry(w, t, t), alu, cx, top + .01, cz + sz * d / 2); });
      const glassM = new T.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: .16, roughness: .05, metalness: .2, depthWrite: false });
      const gl = mesh(new T.BoxGeometry(w - .01, h - .01, d - .01), glassM, g, cx, top + h / 2, cz, false); gl.renderOrder = 2;
      const ribM = mat(0x5a220c, { roughness: .35 }), biM = mat(0xe6d3a0, { roughness: .7 }), chaM = mat(0xe8a23a, { roughness: .5 });
      for (let k = 0; k < 4; k++) { const gg = new T.CapsuleGeometry(.03, .09, 3, 8); gg.rotateZ(Math.PI / 2); gg.scale(1, .45, 1); K.add(gg, ribM, cx - .12 + k * .05, top + .025, cz - .05 + (k % 2) * .05); }
      for (let k = 0; k < 12; k++) K.add(new T.BoxGeometry(.004, .004, .07), biM, cx + .08 + (rnd() - .5) * .06, top + .02 + rnd() * .02, cz + (rnd() - .5) * .06, 0, rnd() * 3, 0);
      for (let k = 0; k < 3; k++) K.add(new T.BoxGeometry(.05, .035, .05), chaM, cx + .15, top + .02, cz - .07 + k * .06);
      const plate = mat(0xf6f3ec, { roughness: .25 });
      for (let k = 0; k < 6; k++) K.add(new T.CylinderGeometry(.11, .08, .012, 20), plate, .27, top + .006 + k * .014, .4);
      // nồi cơm điện: thân kem, nắp vòm, quai
      const cream = mat(0xece3cf, { roughness: .35 });
      K.add(new T.CylinderGeometry(.13, .12, .18, 22), cream, .86, top + .09, .45);
      { const lid = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; lid.push(new T.Vector2(Math.max(.002, Math.cos(a) * .135), Math.sin(a) * .05)); } K.add(new T.LatheGeometry(lid, 22), cream, .86, top + .18, .45); }
      K.add(new T.TorusGeometry(.05, .008, 6, 12, Math.PI), mat(0x3a3a3d), .86, top + .23, .45);
      // nước mắm, hũ ớt, ống đũa muỗng
      [[.2, .1, 0x9a5a14, .035, .16], [.27, .08, 0x9a5a14, .035, .16]].forEach(([x, z, c, r, hh]) => { K.add(new T.CylinderGeometry(r * .5, r, hh, 12), new T.MeshStandardMaterial({ color: lc(c), roughness: .1, transparent: true, opacity: .85 }), x, top + hh / 2, z); });
      K.add(new T.CylinderGeometry(.03, .03, .06, 12), mat(0xc2261c, { roughness: .3 }), .34, top + .03, .1);
      K.add(new T.CylinderGeometry(.035, .035, .1, 12), mat(0x8a6a3a), .12, top + .05, .45);
      for (let k = 0; k < 8; k++) K.add(new T.CylinderGeometry(.003, .003, .17, 4), mat(0xd8d2c4, { metalness: .5, roughness: .3 }), .12 + Math.cos(k) * .015, top + .12, .45 + Math.sin(k) * .015, (rnd() - .5) * .3, 0, (rnd() - .5) * .3);
      K.done(g);
    }
    const v = person({ shirt: 0xf2efe8, pants: 0x3a3330, hat: 'cap', capColor: 0x17140f }); v.position.set(-.45, 0, -.25); g.add(v);
    const fan = box(.22, .26, .015, mat(0xc9a46e, { side: T.DoubleSide }), v.userData.arms[0], 0, -.5, .08);
    // mái tôn nhựa lấy sáng che mưa cho bếp, bàn và khách: gác lên hai cột sau, vươn ra trước, hai cột trước mảnh
    {
      const ag = new T.PlaneGeometry(2.7, 1.95, 1, 26), ap = ag.attributes.position;
      for (let i = 0; i < ap.count; i++) { const x = ap.getX(i), yv = ap.getY(i); ap.setXYZ(i, x + .15, 2.72 - (yv + .975) / 1.95 * .42 + .025 * Math.sin(x * 22), -.3 + (yv + .975)); }
      ag.computeVertexNormals();
      const roof = mesh(ag, mat(0xd2e2d8, { transparent: true, opacity: .4, roughness: .3, side: T.DoubleSide, depthWrite: false }), g, 0, 0, 0, false);
      roof.renderOrder = 2;
      [-1.15, 1.45].forEach(x => box(.04, 2.3, .04, post, g, x, 1.15, 1.6));
      box(2.7, .04, .05, post, g, .15, 2.3, 1.63);
    }
    const c1 = person({ shirt: 0xe0b030, sit: true }); c1.position.set(1.25, 0, 1.25); c1.rotation.y = -2.3; g.add(c1);
    stool(g, 1.18, 1.18); box(.5, .38, .5, stoolMat, g, .7, .19, 1.55);
    STALLS.push({ k: 'comtam', id: 'com-tam', ten: 'Cơm tấm', mat: 'm-tin', g, people: [v, c1], food: V(2.45, 3.35, -.05), snd: 'sizzle', smokeAt: V(2.15, 1.0, .5) });
  }
  // 4. cà phê: bạt xanh, ghế nhựa, đèn ống
  {
    const g = new T.Group(); g.position.set(4.25, .12, 2.55); g.rotation.y = -.55; island.add(g);
    const tarpTex = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#1f57b8'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < w; k += 4) { c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(k, 0, 1, h); c.fillRect(0, k, w, 1); }
      c.setLineDash([10, 8]); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 3; c.strokeRect(14, 14, w - 28, h - 28);
    });
    const tg = new T.PlaneGeometry(2.7, 2.3, 10, 10);
    const pos = tg.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, -.18 * (1 - (x / 1.35) ** 2) * (1 - (y / 1.15) ** 2)); }
    tg.computeVertexNormals();
    const tarp = mesh(tg, mat(0xffffff, { map: tarpTex, side: T.DoubleSide, roughness: .7 }), g, 0, 2.3, -.1);
    tarp.rotation.x = -Math.PI / 2 + .16;
    const post = mat(0x9c8556);
    [[-1.25, .95], [1.25, .95]].forEach(([x, z]) => cyl(.035, .035, 2.2, post, g, x, 1.1, z, 8));
    const tube = cyl(.03, .03, .9, mat(0xe8f4ff, { emissive: 0xd8ecff, emissiveIntensity: SANG ? .4 : 2.4 }), g, 0, 2.12, -.2, 8);
    tube.rotation.z = Math.PI / 2;
    const tl = new T.PointLight(0xcfe6ff, SANG ? .12 : 1.0, 4, 2); tl.position.set(0, 1.95, 0); g.add(tl);
    glow(0xcfe6ff, 1.3, g, 0, 2.1, -.2, .45);
    sign(1.1, .42, (c, w, h) => {
      c.fillStyle = '#1f57b8'; c.fillRect(0, 0, w, h);
      c.setLineDash([8, 6]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, 'Cà phê', F.brush, h * .62, w * .84); c.fillText('Cà phê', w / 2, h * .5);
    }, g, 0, 1.92, 1.02, 0, .45);
    // bàn thấp, ly cà phê, thùng đá, bình trà
    box(.6, .05, .45, mat(0x3d63a8), g, 0, .5, .25); [[-.25, .05], [.25, .05], [-.25, .45], [.25, .45]].forEach(([x, z]) => box(.03, .48, .03, mat(0x2f4f86), g, x, .25, z));
    for (let k = 0; k < 3; k++) { cyl(.045, .04, .14, new T.MeshStandardMaterial({ color: 0x5a3420, transparent: true, opacity: .9, roughness: .1 }), g, -.15 + k * .15, .6, .2 + (k % 2) * .1, 10); }
    // thùng đá xốp có nắp, dây buộc, xẻng đá; bình trà đá nhựa có vòi; chồng ly nhựa; kệ gỗ nhỏ có hũ cà phê, lon sữa,
    // phích nước hoa đỏ; trên bàn thêm một ly đang nhỏ phin
    {
      const K = Kit();
      const foam = mat(0xffffff, { map: noiseTex('#f4f2ec', ['#e4e1d8', '#ffffff'], 1400), roughness: .95 });
      K.add(new T.BoxGeometry(.56, .36, .4), foam, -1.0, .19, -.45);
      K.add(new T.BoxGeometry(.6, .06, .44), foam, -1.0, .4, -.45);
      K.add(new T.BoxGeometry(.61, .012, .02), mat(0xc2261c), -1.0, .3, -.45 + .205);
      K.add(new T.BoxGeometry(.012, .38, .45), mat(0xc2261c), -1.12, .22, -.45);
      // bình trà đá: thân nhựa trong ngả xanh, nước trà màu hổ phách bên trong, nắp đỏ, vòi
      const jug = new T.MeshStandardMaterial({ color: lc(0xcfe8e0), transparent: true, opacity: .35, roughness: .15, depthWrite: false });
      const jm = mesh(new T.CylinderGeometry(.11, .11, .32, 18), jug, g, -.92, .6, -.45, false); jm.renderOrder = 2;
      K.add(new T.CylinderGeometry(.1, .1, .22, 18), new T.MeshStandardMaterial({ color: lc(0x9a5a1a), roughness: .1, transparent: true, opacity: .8 }), -.92, .55, -.45);
      K.add(new T.CylinderGeometry(.115, .115, .04, 18), mat(0xd8322a, { roughness: .4 }), -.92, .78, -.45);
      K.add(new T.BoxGeometry(.04, .04, .05), mat(0xd8322a), -.92, .48, -.33);
      // chồng ly nhựa trong
      const cup = new T.MeshStandardMaterial({ color: lc(0xeef6fa), transparent: true, opacity: .4, roughness: .1, depthWrite: false });
      const cg = []; for (let i = 0; i <= 4; i++) cg.push(new T.Vector2(.035 + i * .008, i * .025));
      const cups = new T.Group(); cups.position.set(-1.2, .43, -.3); g.add(cups);
      for (let k = 0; k < 6; k++) { const c = mesh(new T.LatheGeometry(cg, 14), cup, cups, 0, k * .018, 0, false); c.renderOrder = 2; }
      // kệ gỗ nhỏ phía sau: hai tầng, hũ cà phê hạt, lon sữa nhãn trơn, hũ đường; phích nước vỏ đỏ in hoa trên nóc kệ
      const shelf = mat(0x6a4426, { roughness: .7 }), sx = -.15, sz = -1.05;
      [-1, 1].forEach(s => K.add(new T.BoxGeometry(.03, .86, .28), shelf, sx + s * .36, .43, sz));
      [.02, .42, .84].forEach(y => K.add(new T.BoxGeometry(.75, .025, .28), shelf, sx, y, sz));
      const jar = new T.MeshStandardMaterial({ color: lc(0xe8f2f4), transparent: true, opacity: .3, roughness: .08, depthWrite: false });
      for (let k = 0; k < 3; k++) { const jj = mesh(new T.CylinderGeometry(.06, .06, .16, 14), jar, g, sx - .22 + k * .2, .53, sz, false); jj.renderOrder = 2; K.add(new T.CylinderGeometry(.055, .055, .1, 14), mat(k === 2 ? 0xf2efe8 : 0x3b2212, { roughness: .9 }), sx - .22 + k * .2, .5, sz); K.add(new T.CylinderGeometry(.062, .062, .02, 14), mat(0xd8322a), sx - .22 + k * .2, .62, sz); }
      const canTex = canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f57b8'; c.fillRect(0, h * .28, w, h * .44); c.fillStyle = '#f2c230'; c.fillRect(0, h * .4, w, h * .08); });
      for (let k = 0; k < 4; k++) K.add(new T.CylinderGeometry(.038, .038, .08, 14), mat(0xffffff, { map: canTex, roughness: .4, metalness: .3 }), sx - .25 + k * .17, .1, sz + (k % 2) * .04);
      const flower = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#c4231c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { const x = rnd() * w, y = rnd() * h; c.fillStyle = '#f6e7c8'; for (let p = 0; p < 5; p++) { c.beginPath(); c.arc(x + Math.cos(p * 1.26) * 7, y + Math.sin(p * 1.26) * 7, 5, 0, TAU); c.fill(); } c.fillStyle = '#f2c230'; c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill(); } });
      K.add(new T.CylinderGeometry(.07, .065, .3, 18), mat(0xffffff, { map: flower, roughness: .35 }), sx + .2, 1.0, sz);
      K.add(new T.CylinderGeometry(.04, .06, .07, 14), mat(0xc4231c, { roughness: .35 }), sx + .2, 1.18, sz);
      // trên bàn: ly cà phê đang nhỏ phin (ly thấp, phin nhôm có nắp)
      const phinCup = mesh(new T.CylinderGeometry(.045, .04, .09, 14), new T.MeshStandardMaterial({ color: lc(0xf2f7fa), transparent: true, opacity: .3, roughness: .05, depthWrite: false }), g, .22, .57, .4, false); phinCup.renderOrder = 2;
      K.add(new T.CylinderGeometry(.038, .036, .04, 14), mat(0xd9c8a0), .22, .545, .4);
      K.add(new T.CylinderGeometry(.06, .06, .006, 18), alu, .22, .62, .4);
      K.add(new T.CylinderGeometry(.04, .036, .06, 14), alu, .22, .655, .4);
      K.add(new T.CylinderGeometry(.043, .043, .012, 14), alu, .22, .69, .4);
      K.done(g);
    }
    stool(g, -.55, .7); stool(g, .55, .7); stool(g, .05, 1.05);
    const c1 = person({ shirt: 0xf2efe8, sit: true }); c1.position.set(-.55, .02, .72); c1.rotation.y = .1; g.add(c1);
    const c2 = person({ shirt: 0xd8322a, sit: true, pants: 0x1f2a44 }); c2.position.set(.55, .02, .72); c2.rotation.y = -.15; g.add(c2);
    const v = person({ shirt: 0x5a6f4a, apron: 0x1f57b8 }); v.position.set(.75, 0, -.55); v.rotation.y = -.4; g.add(v);
    STALLS.push({ k: 'caphe', id: 'ca-phe', ten: 'Cà phê', mat: 'm-tarp', g, people: [c1, c2, v], food: V(4.2, 3.2, 2.5), snd: 'ice' });
  }
  // xe máy dựng trước nhà, chậu kiểng
  {
    const g = new T.Group(); g.position.set(.9, .12, -2.3); g.rotation.y = 1.25; island.add(g);
    const moto = new T.Group(); g.add(moto);
    [-.45, .45].forEach(x => { const w = mesh(new T.TorusGeometry(.2, .06, 8, 18), tyre, moto, x, .26, 0); w.rotation.y = 0; });
    box(.75, .22, .2, mat(0xd8322a, { roughness: .35, metalness: .3 }), moto, 0, .52, 0);
    box(.45, .08, .22, mat(0x17140f), moto, -.05, .66, 0);
    box(.05, .42, .05, alu, moto, .4, .7, 0); box(.04, .04, .5, alu, moto, .42, .92, 0);
    scan('xecub', 1.86, 'x', m => { moto.visible = false; m.rotation.y = Math.PI; g.add(m); });
    [[-5.6, -2.7], [-1.6, -2.85], [5.3, -2.75]].forEach(([x, z]) => { cyl(.22, .17, .36, mat(0x8a4a30), island, x, .3, z, 12); sph(.34, mat(0x3f7a3a, { roughness: .9 }), island, x, .75, z, 12); });
  }

  /* ---------- người thật: mô hình có khung xương và hoạt ảnh (nguoi3d.js; CC BY, ghi công ở ghi-cong.html) ----------
     Người dựng bằng khối ở trên là chỗ đứng chờ sẵn. Tải xong mô hình thì đặt người thật vào đúng chỗ, đúng hướng, chạy hoạt ảnh,
     rồi ẩn người dựng bằng khối; không tải được thì vẫn còn người cũ. Khách ngồi dùng hoạt ảnh ngồi mượn từ tệp khác
     (chuyển khung xương), hông đặt đúng trên mặt ghế nhựa. */
  const mixers = [], afters = [], NG = window.Nguoi3D;
  function nguoi(stand, file, o) {
    if (!NG || !NG.ok || !C3 || !stand) return;
    o = Object.assign({ shadow: SHADOWS, env: .45 }, o);
    track(NG.make(file, o)).then(p => {
      const yaw = stand.rotation.y + (o.ry || 0);
      if (o.seat != null && o.at) NG.seatOn(p, o.at[0], o.at[1], yaw, o.seat);
      else { p.wrap.position.copy(stand.position); p.wrap.position.y += o.y || 0; p.wrap.rotation.y = yaw; }
      stand.parent.add(p.wrap);
      p.wrap.updateMatrixWorld(true);
      { const hp = p.by.hips ? p.by.hips.getWorldPosition(new T.Vector3()) : p.wrap.getWorldPosition(new T.Vector3()); blob(hp.x, hp.z, o.seat != null ? .72 : .52, o.seat != null ? .72 : .52); }
      if (p.mixer) mixers.push(p.mixer);
      if (o.quat) { const f = NG.quatNan(p, { shadow: SHADOWS }); if (f) afters.push(f); }
      stand.visible = false;
    }).catch(e => console.warn('hem3d: không tải được người', file, e && e.message));
  }
  if (NG && NG.ok && C3) {
    const P = k => STALLS.find(s => s.k === k).people;
    nguoi(P('banhmi')[0], 'kana-noi', { phase: .3 });                 // cô bán bánh mì đứng nói chuyện với khách
    nguoi(P('hutieu')[0], 'ong-quan-short', { non: true, phase: 1 }); // chú bán hủ tiếu: áo ngắn tay, quần đùi, nón lá, đứng dưới dù
    nguoi(P('comtam')[0], 'sophia', { h: 1.6, phase: 2, quat: true }); // cô bán cơm tấm đứng bên bếp than, cầm quạt nan quạt lửa
    nguoi(P('comtam')[1], 'eric', { h: 1.28, anim: 'ngoi-cho', seat: .46, at: [1.18, 1.18] }); // anh dân văn phòng ngồi chờ cơm dưới mái
    nguoi(P('caphe')[0], 'chi-ngoi', { h: 1.25, anim: 'ngoi-noi', seat: .46, at: [-.55, .7], phase: 3 });   // hai khách ngồi ghế nhựa uống cà phê dưới bạt
    nguoi(P('caphe')[1], 'ong-mu', { h: 1.24, anim: 'ngoi-noi', seat: .46, at: [.55, .7], phase: 17 });
    nguoi(P('caphe')[2], 'co-ca-phe', { h: 1.58, anim: 'kana-noi', phase: 4 }); // cô bán cà phê mặc đồ bộ đứng nói chuyện với khách
  }

  /* ---------- bốn món ăn lơ lửng ---------- */
  function noiseTex(base, specks, n) {
    return canvasTex(256, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { c.fillStyle = specks[i % specks.length]; c.globalAlpha = .25 + rnd() * .5; c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 3); } c.globalAlpha = 1; });
  }
  function makeBanhMi() {
    const g = new T.Group();
    const crustTex = canvasTex(256, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c97a32'); gr.addColorStop(.5, '#e6a75a'); gr.addColorStop(1, '#b8682a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 6; k++) { c.strokeStyle = 'rgba(250,215,150,.8)'; c.lineWidth = 6; c.beginPath(); c.moveTo(30 + k * 38, h * .25); c.lineTo(52 + k * 38, h * .55); c.stroke(); }
      for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(120,60,20,${rnd() * .25})`; c.fillRect(rnd() * w, rnd() * h, 2, 2); }
    });
    const crust = mat(0xffffff, { map: crustTex, roughness: .5 });
    // ổ bánh thon hai đầu: xoay một đường cong quanh trục dọc rồi đặt nằm ngang
    const L = 1.25, R = .2, prof = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new T.Vector2(Math.max(.006, R * Math.pow(Math.sin(Math.PI * t), .55)), (t - .5) * L)); }
    const loafG = new T.LatheGeometry(prof, 28); loafG.rotateZ(Math.PI / 2); loafG.scale(1, .82, .95);
    mesh(loafG, crust, g);
    // đường xẻ dọc lưng bánh: ruột bánh trắng ngà, nhân lòi ra
    const crumb = mat(0xf3e2bf, { roughness: .9 });
    box(.86, .05, .12, crumb, g, 0, .15, .02);
    const layers = [[0xf0d9a0, .78, .02], [0xc75b5b, .74, .06], [0xe8a0a0, .66, .1], [0xe27a2e, .6, .14], [0x7cc36a, .56, .18]];
    layers.forEach(([col, w, y], i) => { const f = box(w, .035, .1 + i * .012, mat(col, { roughness: .6 }), g, (i % 2 ? .02 : -.02), .16 + y * .5, .02); f.rotation.x = (i % 2 ? .08 : -.08); });
    const herb = mat(0x4f9a3f, { roughness: .7 });
    for (let k = 0; k < 7; k++) { const h = mesh(new T.ConeGeometry(.035, .2, 5), herb, g, -.36 + k * .12, .3, (k % 2 ? .05 : -.03)); h.rotation.z = (rnd() - .5) * .9; h.rotation.x = (rnd() - .5) * .6; }
    const cucM = mat(0x5aa64b, { roughness: .45 });
    for (let k = 0; k < 3; k++) { const c = box(.3, .03, .05, cucM, g, -.25 + k * .25, .25, .07); c.rotation.z = (k - 1) * .12; }
    const chili = mat(0xd8322a, { roughness: .35 });
    for (let k = 0; k < 3; k++) { const ch = mesh(new T.CapsuleGeometry(.022, .1, 4, 6), chili, g, -.18 + k * .2, .29, -.02); ch.rotation.z = Math.PI / 2; ch.rotation.y = (k - 1) * .5; }
    g.rotation.x = .25;
    g.scale.setScalar(1.15);
    return g;
  }
  function bowl(rimColor, r, h) {
    const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(new T.Vector2(r * .45 + r * .55 * Math.sin(k * Math.PI / 2), k * h)); }
    for (let i = 10; i >= 0; i--) { const k = i / 10; pts.push(new T.Vector2((r * .45 + r * .55 * Math.sin(k * Math.PI / 2)) * .94, k * h + .01)); }
    const tex = canvasTex(256, 64, (c, w, hh) => { c.fillStyle = '#f6f3ec'; c.fillRect(0, 0, w, hh); c.fillStyle = rimColor; c.fillRect(0, 2, w, 5); c.fillRect(0, hh - 18, w, 3); for (let x = 0; x < w; x += 32) { c.beginPath(); c.arc(x + 16, hh * .55, 5, 0, TAU); c.fill(); } });
    tex.wrapS = T.RepeatWrapping; tex.repeat.set(3, 1); tex.rotation = Math.PI;
    return new T.Mesh(new T.LatheGeometry(pts, 40), mat(0xffffff, { map: tex, roughness: .25, side: T.DoubleSide }));
  }
  function makeHuTieu() {
    const g = new T.Group();
    const b = bowl('#2f5fae', .55, .42); b.castShadow = SHADOWS; g.add(b);
    const broth = new T.Mesh(new T.CircleGeometry(.5, 32), new T.MeshStandardMaterial({ color: 0xd9a24a, roughness: .12, transparent: true, opacity: .9 }));
    broth.rotation.x = -Math.PI / 2; broth.position.y = .36; g.add(broth);
    const noodle = mat(0xf3ead2, { roughness: .45 });
    for (let k = 0; k < 7; k++) { const t = mesh(new T.TorusGeometry(.12 + rnd() * .14, .014, 5, 24, Math.PI * (1 + rnd())), noodle, g, (rnd() - .5) * .3, .375, (rnd() - .5) * .3); t.rotation.x = -Math.PI / 2; t.rotation.z = rnd() * TAU; }
    const shrimp = mat(0xf07a3c, { roughness: .4 });
    for (let k = 0; k < 3; k++) { const s = mesh(new T.TorusGeometry(.09, .035, 8, 16, Math.PI * 1.3), shrimp, g, Math.cos(k * 2.1) * .25, .4, Math.sin(k * 2.1) * .25); s.rotation.x = -Math.PI / 2 + .3; s.rotation.z = k * 2.1; }
    const green = mat(0x58b048, { roughness: .6 });
    for (let k = 0; k < 16; k++) { const s = mesh(new T.CylinderGeometry(.018, .018, .05, 6), green, g, (rnd() - .5) * .7, .39, (rnd() - .5) * .7); s.rotation.x = Math.PI / 2; s.rotation.z = rnd() * 3; }
    const top = mat(0xd9a03a, { roughness: .5 });
    for (let k = 0; k < 6; k++) box(.06, .05, .06, top, g, (rnd() - .5) * .45, .39, (rnd() - .5) * .45).rotation.y = rnd() * 3;
    g.userData.steam = true;
    return g;
  }
  function makeComTam() {
    const g = new T.Group();
    const pts = [new T.Vector2(0, 0), new T.Vector2(.5, 0), new T.Vector2(.68, .05), new T.Vector2(.72, .09), new T.Vector2(.7, .1), new T.Vector2(.5, .03), new T.Vector2(0, .03)];
    mesh(new T.LatheGeometry(pts, 40), mat(0xf6f3ec, { roughness: .25 }), g);
    const rice = mesh(new T.SphereGeometry(.3, 24, 14, 0, TAU, 0, Math.PI / 2), mat(0xffffff, { map: noiseTex('#f4f1e8', ['#e4ddcc', '#ffffff', '#5aa64b'], 900), roughness: .8 }), g, -.18, .03, .12);
    rice.scale.set(1, .7, 1);
    const ribShape = new T.Shape(); ribShape.moveTo(-.3, -.12); ribShape.bezierCurveTo(-.1, -.2, .2, -.18, .32, -.05); ribShape.bezierCurveTo(.36, .1, .1, .18, -.1, .16); ribShape.bezierCurveTo(-.3, .14, -.38, 0, -.3, -.12);
    const ribTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#8a3b1f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3a160a'; c.lineWidth = 7; for (let k = -2; k < 6; k++) { c.beginPath(); c.moveTo(k * 26, 0); c.lineTo(k * 26 + 50, h); c.stroke(); } for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(230,120,60,${rnd() * .3})`; c.fillRect(rnd() * w, rnd() * h, 3, 3); } });
    ribTex.wrapS = ribTex.wrapT = T.RepeatWrapping; ribTex.repeat.set(2, 2);
    const rg = new T.ExtrudeGeometry(ribShape, { depth: .06, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 3 });
    rg.rotateX(-Math.PI / 2);
    const rib = mesh(rg, mat(0xffffff, { map: ribTex, roughness: .45 }), g, .2, .1, -.05); rib.rotation.y = .4;
    const egg = mesh(new T.CylinderGeometry(.2, .22, .03, 20), mat(0xfbf8f0, { roughness: .4 }), g, .25, .06, .32);
    egg.scale.set(1, 1, .85);
    sph(.08, mat(0xf2a91a, { roughness: .25 }), g, .27, .08, .32, 14).scale.set(1, .5, 1);
    const cuc = mat(0xffffff, { map: canvasTex(64, 64, (c, w) => { c.fillStyle = '#3d7a2f'; c.fillRect(0, 0, w, w); c.fillStyle = '#cfe3a8'; c.beginPath(); c.arc(w / 2, w / 2, w * .4, 0, TAU); c.fill(); c.fillStyle = '#e9f2cf'; c.beginPath(); c.arc(w / 2, w / 2, w * .16, 0, TAU); c.fill(); }), roughness: .4 });
    for (let k = 0; k < 3; k++) { const s = cyl(.075, .075, .025, [mat(0x3d7a2f), cuc, cuc], g, -.48 + k * .07, .06 + k * .02, -.2 + k * .04, 16); s.rotation.z = .5; }
    box(.16, .07, .1, mat(0xf0b24a, { roughness: .6 }), g, -.42, .07, .3).rotation.y = .5;
    const fb = bowl('#2f5fae', .13, .08); fb.position.set(.52, .03, -.3); g.add(fb);
    const sauce = new T.Mesh(new T.CircleGeometry(.11, 16), mat(0xd9832e, { roughness: .1 })); sauce.rotation.x = -Math.PI / 2; sauce.position.set(.52, .1, -.3); g.add(sauce);
    g.scale.setScalar(1.05);
    return g;
  }
  function makeCaPhe() {
    const g = new T.Group();
    const glassM = new T.MeshPhysicalMaterial({ color: 0xeef7fb, transparent: true, opacity: .1, roughness: .04, metalness: 0, clearcoat: .3, clearcoatRoughness: .04, envMapIntensity: .45, side: T.DoubleSide, depthWrite: false });
    const pts = [new T.Vector2(.18, 0), new T.Vector2(.21, .02), new T.Vector2(.26, .7), new T.Vector2(.25, .7), new T.Vector2(.2, .03), new T.Vector2(0, .03)];
    mesh(new T.LatheGeometry(pts, 32), glassM, g, 0, 0, 0, false).renderOrder = 2;
    cyl(.195, .185, .12, mat(0xe8d3a8, { roughness: .3 }), g, 0, .09, 0, 24);
    cyl(.24, .2, .46, new T.MeshPhysicalMaterial({ color: 0x5a3016, roughness: .12, clearcoat: .4, transparent: true, opacity: .96, envMapIntensity: .4 }), g, 0, .38, 0, 24);
    // lớp sữa đặc dưới đáy hòa dần lên cà phê
    cyl(.205, .195, .1, mat(0xc9a27a, { roughness: .3 }), g, 0, .2, 0, 24);
    const ice = new T.MeshPhysicalMaterial({ color: 0xf2fbff, transparent: true, opacity: .45, roughness: .08, clearcoat: .5, envMapIntensity: .5, depthWrite: false });
    for (let k = 0; k < 5; k++) { const c = box(.12, .12, .12, ice, g, Math.cos(k * 1.3) * .1, .56 + (k % 2) * .08, Math.sin(k * 1.3) * .1); c.rotation.set(rnd(), rnd(), rnd()); }
    const straw = cyl(.018, .018, .7, mat(0xd8322a, { roughness: .4 }), g, .08, .75, 0, 8); straw.rotation.z = -.18;
    g.scale.setScalar(1.25);
    return g;
  }
  const MAKERS = { banhmi: makeBanhMi, hutieu: makeHuTieu, comtam: makeComTam, caphe: makeCaPhe };
  STALLS.forEach((s, i) => {
    const holder = new T.Group(); holder.position.copy(s.food); scene.add(holder);
    const f = MAKERS[s.k](); holder.add(f);
    f.traverse(o => { if (o.isMesh) { o.castShadow = SHADOWS; o.userData.k = s.k; } });
    const halo = glow(0xffb43a, 1.6, holder, 0, -.05, 0, .28);
    s.holder = holder; s.dish = f; s.halo = halo; s.i = i; s.ph = i * 1.7; s.hover = 0; s.focus = 0;
    s.g.traverse(o => { if (o.isMesh) o.userData.k = s.k; });
  });
  // món thật quét 3D (bánh mì, hủ tiếu, cơm tấm); ly cà phê sữa đá dựng bằng code với kính trong
  const DISH = { banhmi: ['banhmi', 1.3, 'x'], hutieu: ['hutieu', 1.15, 'x'], comtam: ['comtam', 1.95, 'max'] };
  STALLS.forEach(s => {
    const d = DISH[s.k]; if (!d || !C3) return;
    track(C3.get(d[0], d[1], d[2], SHADOWS)).then(m => {
      const g = new T.Group(); m.position.y = -m.userData.size.y * .5; g.add(m);
      m.traverse(o => { if (o.isMesh) { o.userData.k = s.k; o.material.envMapIntensity = .22; } });
      if (s.k === 'banhmi') g.rotation.x = .18;
      g.rotation.y = s.dish.rotation.y;
      s.holder.remove(s.dish); s.holder.add(g); s.dish = g;
    }).catch(e => console.warn('hem3d: không tải được', d[0], e && e.message));
  });

  /* ---------- khói than, hơi nước, bụi đèn ---------- */
  const puffs = [];
  function emitter(at, color, n, rise, spread, size, op) {
    for (let i = 0; i < n; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: smokeTex, color, transparent: true, opacity: 0, depthWrite: false }));
      scene.add(s);
      puffs.push({ s, at, t: i / n, rise, spread, size, op, dx: (rnd() - .5) * 2, dz: (rnd() - .5) * 2 });
    }
  }
  const stallComTam = STALLS.find(s => s.k === 'comtam'), stallHuTieu = STALLS.find(s => s.k === 'hutieu');
  const tmpV = new T.Vector3();
  function worldOf(local, group) { return group.localToWorld(local.clone()); }
  scene.updateMatrixWorld(true);
  emitter(worldOf(V(-.45, .95, .35), stallComTam.g), 0xb8b0a6, 14, 2.6, .5, 1.1, .32);
  emitter(worldOf(V(-.3, 1.6, 0), stallHuTieu.g), 0xf2efe8, 9, 1.4, .25, .7, .26);
  /* ---------- bóng mềm sát chân xe, ghế, người: đồ vật đứng vững trên mặt đường (cùng với bóng trăng và lớp tối góc AO) ---------- */
  const blobTex = canvasTex(64, 64, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.5, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); }, false);
  const blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 40);
  blobs.count = 0; blobs.renderOrder = 1; blobs.frustumCulled = false; scene.add(blobs);
  const bM = new T.Matrix4(), bQ = new T.Quaternion(), bS = new T.Vector3(), bP = new T.Vector3(), bY = new T.Vector3(0, 1, 0);
  function blob(x, z, sx, sz, yaw) { if (blobs.count >= 40) return; bM.compose(bP.set(x, .128, z), bQ.setFromAxisAngle(bY, yaw || 0), bS.set(sx, 1, sz)); blobs.setMatrixAt(blobs.count++, bM); blobs.instanceMatrix.needsUpdate = true; }
  function blobAt(gr, lx, lz, sx, sz) { const q = gr.localToWorld(new T.Vector3(lx, 0, lz)); blob(q.x, q.z, sx, sz, gr.rotation.y); }
  {
    const G = k => STALLS.find(s => s.k === k).g;
    blobAt(G('banhmi'), 0, 0, 1.75, .95); blobAt(G('hutieu'), 0, 0, 1.5, 1.0);
    const ct = G('comtam'); blobAt(ct, -.45, .35, 1.1, .7); blobAt(ct, .55, .3, 1.05, .7); blobAt(ct, 1.18, 1.18, .55, .55); blobAt(ct, .7, 1.55, .6, .6);
    const cp = G('caphe'); [[-.55, .7], [.55, .7], [.05, 1.05]].forEach(([x, z]) => blobAt(cp, x, z, .5, .5)); blobAt(cp, 0, .25, .8, .62); blobAt(cp, -1.0, -.45, .72, .55); blobAt(cp, -.15, -1.05, .85, .42);
    blob(.9, -2.3, 1.9, .62, 1.25);
    [[-5.6, -2.7], [-1.6, -2.85], [5.3, -2.75]].forEach(([x, z]) => blob(x, z, .7, .7));
  }
  const motes = (() => {
    const n = coarse ? 70 : 140, geo = new T.BufferGeometry(), p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = (rnd() - .5) * 14; p[i * 3 + 1] = .4 + rnd() * 5; p[i * 3 + 2] = (rnd() - .5) * 10; }
    geo.setAttribute('position', new T.BufferAttribute(p, 3));
    const m = new T.Points(geo, new T.PointsMaterial({ map: glowTex, color: SANG ? 0xfff0c8 : 0xffc070, size: SANG ? .1 : .12, transparent: true, opacity: SANG ? .45 : .7, blending: T.AdditiveBlending, depthWrite: false }));
    scene.add(m); return m;
  })();

  const rain = (() => {
    if (reduced) return null;
    const n = coarse ? 320 : 760, pos = new Float32Array(n * 6), sp = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (rnd() - .5) * 17, y = rnd() * 10 - 1, z = (rnd() - .5) * 13, l = .16 + rnd() * .2;
      pos.set([x, y, z, x + .025, y - l, z], i * 6); sp[i] = 7.5 + rnd() * 4;
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x9db3d8, transparent: true, opacity: post ? .3 : .18, blending: T.AdditiveBlending, depthWrite: false }));
    m.frustumCulled = false; scene.add(m);
    return { m, geo, pos, sp, n, op: m.material.opacity, k: SANG ? 0 : 1, on: !SANG };
  })();
  // nút Bật/Tắt mưa ở Hẻm 360° phát sự kiện 'hemrain': ở đây mưa cũng thưa dần rồi tạnh
  window.addEventListener('hemrain', e => { if (rain) rain.on = !(e.detail && e.detail.on === false); });
  function updateRain(dt) {
    if (!rain) return;
    rain.k += ((rain.on ? 1 : 0) - rain.k) * Math.min(1, dt * 1.1);
    rain.m.material.opacity = rain.op * rain.k; rain.m.visible = rain.k > .01;
    if (!rain.m.visible) return;
    const p = rain.pos;
    for (let i = 0; i < rain.n; i++) {
      const d = rain.sp[i] * dt, o = i * 6;
      p[o + 1] -= d; p[o + 4] -= d;
      if (p[o + 4] < -1.2) { const l = p[o + 1] - p[o + 4]; p[o + 1] = 9 + Math.random() * .5; p[o + 4] = p[o + 1] - l; }
    }
    rain.geo.attributes.position.needsUpdate = true;
  }

  /* ---------- ánh sáng điện ảnh ---------- */
  scene.add(SANG ? new T.HemisphereLight(0xd3e6f4, 0x8c7c60, .45) : new T.HemisphereLight(0x33406a, 0x1a120c, .5));
  // buổi sáng: "moon" là mặt trời sớm, chiếu xiên nên bóng đổ dài về sau bên phải
  const moon = SANG ? new T.DirectionalLight(0xffe2b6, 3.3) : new T.DirectionalLight(0x8fb0ff, .55);
  if (SANG) moon.position.set(-11, 10, 9); else moon.position.set(-9, 14, -7);
  moon.target.position.set(0, 0, 0); scene.add(moon, moon.target);
  if (SHADOWS) {
    moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024);
    const sc = moon.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 2; sc.far = 40; moon.shadow.bias = -.0008;
  }
  const rim = SANG ? new T.DirectionalLight(0xb7d0ff, .35) : new T.DirectionalLight(0xffb070, .35);
  if (SANG) rim.position.set(9, 6, -8); else rim.position.set(8, 5, 10);
  scene.add(rim);
  // đèn sân khấu cho món đang được xem
  const spot = new T.SpotLight(0xfff1dc, 0, 9, .42, .6, 1.4); scene.add(spot, spot.target);
  // ảnh môi trường (HDRI): buổi sáng là phố có nắng, bản đêm là ánh đèn thành phố; kính, vũng nước, nồi nhôm phản chiếu theo
  if (window.Canh3D) window.Canh3D.env(renderer, SANG ? 'sang' : 'dem').then(t => { if (t) scene.environment = t; });
  // quầng nắng xa phía trên bên trái: mặt trời sau lớp sương sớm
  if (SANG) glow(0xfff1c8, 30, scene, -26, 22, -18, post ? .22 : .15);

  /* ---------- máy quay: xoay quanh, bay tới món, lao vào hẻm theo cuộn ---------- */
  const BASE = { theta: .42, phi: .4, r: 25, target: V(.3, 1.2, -.3) };
  const cam = { theta: BASE.theta, phi: BASE.phi, r: BASE.r, target: BASE.target.clone(), shift: 0 };
  const view = { theta: 0, phi: 0, vt: 0, vp: 0 };
  let focusI = -1, focusK = 0, scrollP = 0, mouse = { x: 0, y: 0, sx: 0, sy: 0 }, interacted = false, time = 0;
  const camPos = new T.Vector3(), camLook = new T.Vector3();
  let W = 1, H = 1, wide = true;
  function focusPose(s) {
    const a = s.g.rotation.y * .4 + (s.k === 'caphe' ? -.25 : s.k === 'banhmi' ? .25 : 0);
    return { theta: a, phi: s.k === 'caphe' ? .5 : .42, r: wide ? 7.6 : 9.5, target: s.food.clone().add(V(0, .05, 0)) };
  }
  function computeCamera(dt) {
    // tư thế toàn cảnh (có lắc theo chuột, đung đưa khi chưa chạm)
    const idle = !interacted && !reduced ? Math.sin(time * .13) * .12 : 0;
    const par = !reduced && !coarse ? 1 : 0;
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 3); mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 3);
    let theta = BASE.theta + view.theta + idle + mouse.sx * .08 * par;
    let phi = clamp(BASE.phi + view.phi + mouse.sy * .04 * par, .18, 1.0);
    let r = BASE.r * (W / H < 1 ? 1.22 : W / H < 1.4 ? 1.12 : 1);
    let tgt = BASE.target.clone();
    // bay tới món đang xem
    if (focusI >= 0 || focusK > 0) {
      const s = STALLS[Math.max(0, focusI >= 0 ? focusI : lastFocus)];
      const fp = focusPose(s), k = ease(focusK);
      theta = lerp(theta, fp.theta + view.theta * .4, k); phi = lerp(phi, fp.phi, k); r = lerp(r, fp.r, k); tgt.lerp(fp.target, k);
    }
    // mở màn: từ trên cao gần như nhìn thẳng xuống, xa hơn, lệch góc, rồi hạ xuống và vòng vào tư thế toàn cảnh
    if (peek) { theta = peek.theta; phi = peek.phi; r = peek.r; tgt.set(peek.t[0], peek.t[1], peek.t[2]); }   // chỉ dùng khi kiểm thử
    if (introT < 1) { const k = ease(introT); theta = lerp(theta - .85, theta, k); phi = lerp(1.32, phi, k); r = lerp(r * 1.75, r, k); tgt.y = lerp(tgt.y + 1.6, tgt.y, k); }
    camPos.set(Math.sin(theta) * Math.cos(phi), Math.sin(phi), Math.cos(theta) * Math.cos(phi)).multiplyScalar(r).add(tgt);
    camLook.copy(tgt);
    // cuộn trang: hạ thấp ra trước các quán, rồi lao vào con hẻm phía sau
    if (scrollP > 0 && !reduced) {
      const p = scrollP;
      const a = ease(clamp(p / .55, 0, 1)), b = ease(clamp((p - .45) / .55, 0, 1));
      const mid = V(0, 2.3, 7.5), end = V(0, 1.6, -8.5);
      const lookMid = V(0, 1.6, -2), lookEnd = V(0, 1.6, -18);
      camPos.lerp(mid, a).lerp(end, b);
      camLook.lerp(lookMid, a).lerp(lookEnd, b);
    }
    camera.position.copy(camPos); camera.lookAt(camLook);
    // dời khung hình: trên máy tính cảnh nằm bên phải chữ, khi xem món thì về giữa
    const wantShift = wide ? lerp(.22, 0, ease(focusK)) * (1 - clamp(scrollP * 1.6, 0, 1)) : 0;
    cam.shift += (wantShift - cam.shift) * Math.min(1, dt * 4);
    // trên điện thoại thẻ món nằm ở nửa dưới: đẩy món lên nửa trên
    const wantY = wide ? 0 : .27 * ease(focusK);
    cam.shiftY = (cam.shiftY || 0) + (wantY - (cam.shiftY || 0)) * Math.min(1, dt * 4);
    if (Math.abs(cam.shift) > .001 || cam.shiftY > .001) camera.setViewOffset(W, H, -cam.shift * W, cam.shiftY * H, W, H); else camera.clearViewOffset();
  }
  let lastFocus = 0, peek = null;

  /* ---------- lớp chữ: ghim trên món, thẻ món ---------- */
  const pinsEl = host.querySelector('.h3-pins'), card = host.querySelector('.h3-card'), hint = host.querySelector('.h3-hint');
  const cName = card.querySelector('.h3-name'), cLine = card.querySelector('.h3-line'), cTicks = card.querySelector('.h3-ticks'), cGo = card.querySelector('.h3-go');
  const pinEls = STALLS.map(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'h3-pin ' + s.mat;
    b.innerHTML = `<span>${s.ten}</span>`;
    b.setAttribute('aria-label', `Xem món ở quán ${s.ten}`);
    b.addEventListener('click', e => { e.stopPropagation(); focus(s.i); });
    b.addEventListener('pointerenter', () => { s.hoverWant = 1; });
    b.addEventListener('pointerleave', () => { s.hoverWant = 0; });
    b.addEventListener('focus', () => { s.hoverWant = 1; });
    b.addEventListener('blur', () => { s.hoverWant = 0; });
    pinsEl.appendChild(b);
    return b;
  });
  // nội dung thẻ lấy thẳng từ phần quán bên dưới: một nguồn chữ duy nhất
  STALLS.forEach(s => {
    const sec = document.getElementById(s.id);
    s.lead = sec ? (sec.querySelector('.stall-lead') || {}).textContent || '' : '';
    s.ticks = sec ? Array.from(sec.querySelectorAll('.ticks li')).slice(0, 3).map(li => ({ b: (li.querySelector('b') || {}).textContent || '', rest: li.textContent.replace((li.querySelector('b') || {}).textContent || '', '').trim() })) : [];
  });
  function fillCard(s) {
    card.className = 'pano-card h3-card ' + s.mat;
    cName.textContent = s.ten;
    cLine.textContent = s.lead;
    cTicks.innerHTML = s.ticks.map(t => `<li><b>${t.b}</b> ${t.rest}</li>`).join('');
    cGo.setAttribute('href', '#' + s.id);
  }
  function focus(i) {
    interacted = true;
    if (hint) hint.classList.add('gone');
    const first = focusI < 0;
    focusI = (i + STALLS.length) % STALLS.length; lastFocus = focusI;
    if (reduced) focusK = 1;
    fillCard(STALLS[focusI]);
    card.hidden = false; requestAnimationFrame(() => card.classList.add('show'));
    hero.classList.add('h3-focus');
    const A = window.HemAudio;
    if (A && A.on) { try { A.play(STALLS[focusI].snd, 1.2); } catch (e) {} }
    if (first) setTimeout(() => { const n = card.querySelector('.h3-next'); if (n && host.contains(document.activeElement)) n.focus({ preventScroll: true }); }, 30);
    say(`${STALLS[focusI].ten}. ${STALLS[focusI].lead}`);
  }
  function unfocus(back) {
    if (focusI < 0) return;
    const k = focusI; focusI = -1;
    if (reduced) focusK = 0;
    card.classList.remove('show'); card.hidden = true;
    hero.classList.remove('h3-focus');
    if (back && pinEls[k]) pinEls[k].focus({ preventScroll: true });
  }
  card.querySelector('.h3-prev').addEventListener('click', () => focus(focusI - 1));
  card.querySelector('.h3-next').addEventListener('click', () => focus(focusI + 1));
  card.querySelector('.h3-back').addEventListener('click', () => unfocus(true));
  cGo.addEventListener('click', () => unfocus(false));
  host.addEventListener('keydown', e => {
    if (focusI < 0) return;
    if (e.key === 'Escape') { e.preventDefault(); unfocus(true); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focus(focusI + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); focus(focusI - 1); }
  });
  const sayEl = host.querySelector('.h3-say');
  function say(t) { if (sayEl) { sayEl.textContent = ''; setTimeout(() => { sayEl.textContent = t; }, 50); } }

  /* ---------- tay kéo, rê chuột, bấm vào món ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  const pickables = [];
  STALLS.forEach(s => { pickables.push(s.holder, s.g); });
  let drag = null;
  function pick(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, true)[0];
    return hit ? hit.object.userData.k : null;
  }
  canvas.addEventListener('pointerdown', e => { if (e.button > 0) return; drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; });
  window.addEventListener('pointermove', e => {
    const r = host.getBoundingClientRect();
    if (e.clientY >= r.top && e.clientY <= r.bottom) { mouse.x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); mouse.y = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 4) { interacted = true; if (hint) hint.classList.add('gone'); }
    view.theta = clamp(view.theta - dx * .006, -.9, .9);
    view.phi = clamp(view.phi + dy * .004, -.3, .35);
  });
  window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
  window.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved < 6) {
      const k = pick(e.clientX, e.clientY);
      const i = STALLS.findIndex(s => s.k === k);
      if (i >= 0) focus(i); else if (focusI >= 0) unfocus(false);
    }
  });
  let hoverT = 0;
  canvas.addEventListener('pointermove', e => {
    if (coarse || drag) return;
    const now = performance.now(); if (now - hoverT < 70) return; hoverT = now;
    const k = pick(e.clientX, e.clientY);
    STALLS.forEach(s => { s.hoverWant = s.k === k ? 1 : (pinEls[s.i] === document.activeElement ? 1 : 0); });
    canvas.style.cursor = k ? 'pointer' : 'grab';
  });

  /* ---------- kích thước, độ phân giải tự điều chỉnh ---------- */
  let pr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5), prMin = .75;
  function resize() {
    const r = host.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    wide = window.innerWidth > 900;
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    if (post) post.setSize(W, H, pr);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  let perfN = 0, perfS = 0, needResize = false;
  function perf(dt) {
    perfS += dt; perfN++;
    if (perfN < 50) return;
    const avg = perfS / perfN; perfN = 0; perfS = 0;
    // hạ độ phân giải ở đầu khung hình sau (frame), trước lúc vẽ: đổi cỡ ngay sau khi vẽ sẽ xóa trắng khung hình đang hiện, nhìn như chớp
    if (avg > .026 && pr > prMin) { pr = Math.max(prMin, pr - .25); needResize = true; }
    else if (avg > .04 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  }

  /* ---------- vòng vẽ ---------- */
  function pinPlace(s) {
    tmpV.copy(s.holder.position).add(V(0, .75 + s.hover * .15, 0)).project(camera);
    const el = pinEls[s.i];
    const vis = tmpV.z < 1 && tmpV.x > -1.05 && tmpV.x < 1.05 && tmpV.y > -1 && tmpV.y < 1.05 && focusK < .5 && scrollP < .35 && introT > .9;
    el.classList.toggle('off', !vis); el.tabIndex = vis || el === document.activeElement ? 0 : -1;
    if (vis) el.style.transform = `translate3d(${((tmpV.x * .5 + .5) * W).toFixed(1)}px,${((-tmpV.y * .5 + .5) * H).toFixed(1)}px,0) translate(-50%,-100%)`;
  }
  function update(dt) {
    time += dt;
    if (introT < 1) {
      if (scrollP > .05 || focusI >= 0) introT = 1;
      else if (pending.size === 0 || time > 2.2) introT = Math.min(1, introT + dt / (interacted ? .7 : 2.8));
      // buổi sáng: sương sớm tan dần; bản đêm: từ tối sáng dần
      scene.fog.density = SANG ? lerp(.07, .011, ease(introT)) : lerp(.085, .038, ease(introT));
      if (post && !SANG) post.fin.uExpo.value = 1.22 * lerp(.2, 1, ease(clamp(introT / .45, 0, 1)));
    }
    // đèn đỏ trên nóc nhà cao ngoài xa chớp chậm
    aviation.forEach(a => { a.s.material.opacity = reduced ? .6 : (Math.sin(time * 2.1 + a.ph) > .55 ? .95 : .06); });
    // món đang xem bay ra, các món khác lùi lại
    const fk = focusI >= 0 ? 1 : 0;
    focusK = reduced ? fk : clamp(focusK + (fk ? dt : -dt) / .9, 0, 1);
    STALLS.forEach(s => {
      s.hover += ((s.hoverWant || 0) - s.hover) * Math.min(1, dt * 8);
      const isF = focusI === s.i ? 1 : 0;
      s.focus += (isF - s.focus) * Math.min(1, dt * 4);
      const bob = reduced ? 0 : Math.sin(time * 1.4 + s.ph) * .1;
      s.holder.position.set(s.food.x, s.food.y + bob + s.focus * .1, s.food.z);
      const sc = 1 + s.hover * .14 + s.focus * .35 - (focusI >= 0 && !isF ? .2 : 0);
      s.holder.scale.setScalar(sc);
      if (s.k === 'banhmi' && s.focus > .02) {
        // ổ bánh mì dài: khi đang xem thì quay ngang ra trước máy quay, lắc nhẹ, để thấy trọn ổ và phần nhân
        const want = Math.atan2(camera.position.x - s.holder.position.x, camera.position.z - s.holder.position.z) + (reduced ? 0 : Math.sin(time * .7) * .35);
        let d = (want - s.dish.rotation.y) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
        s.dish.rotation.y += d * Math.min(1, dt * 3);
      } else if (!reduced) s.dish.rotation.y += dt * (.35 + s.focus * .25 + s.hover * .6);
      s.dish.rotation.x = Math.sin(time * .9 + s.ph) * .06;
      s.halo.material.opacity = .22 + s.hover * .25 + s.focus * .2;
      // người: thở, quạt than, gõ tre
      s.people.forEach((p, j) => {
        if (!p.visible) return; // đã có người thật thay chỗ
        const u = p.userData; if (reduced) return;
        p.position.y = Math.sin(time * 2 + u.ph) * .008;
        if (s.k === 'comtam' && j === 0) u.arms[0].rotation.x = -1.1 + Math.sin(time * 9) * .35;
        if (s.k === 'hutieu') { const hit = (time * 1.6) % 1; u.arms[1].rotation.x = -1.2 - (hit < .2 ? Math.sin(hit / .2 * Math.PI) * .5 : 0); }
        if (s.k === 'banhmi') u.arms[1].rotation.x = -.6 + Math.sin(time * 1.3) * .2;
      });
    });
    mixers.forEach(m => m.update(reduced ? 0 : dt));
    afters.forEach(f => f(time, reduced ? 0 : 1));
    // đèn: than bập bùng, bóng đèn chập chờn khẽ
    if (coals) coals.material.emissiveIntensity = 1.4 + Math.sin(time * 7) * .2 + Math.sin(time * 13.7) * .15;
    if (grillLight) grillLight.intensity = 1.3 + Math.sin(time * 9.3) * .15;
    if (!reduced) bulbGlow.material.opacity = (post ? .42 : .8) + Math.sin(time * 2.6) * .04 + Math.sin(time * 7.3) * .02;
    bulbLights.forEach((l, i) => { l.intensity = 1.25 + (reduced ? 0 : Math.sin(time * 2.3 + i) * .05); });
    // khói, hơi nước
    puffs.forEach(p => {
      p.t = (p.t + dt / (p.rise * 1.6)) % 1;
      const k = p.t;
      p.s.position.set(p.at.x + p.dx * p.spread * k, p.at.y + p.rise * k, p.at.z + p.dz * p.spread * k);
      const sz = p.size * (.4 + k * 1.2); p.s.scale.set(sz, sz, 1);
      p.s.material.opacity = reduced ? p.op * .5 : p.op * Math.sin(k * Math.PI);
    });
    if (!reduced) { motes.rotation.y += dt * .015; motes.position.y = Math.sin(time * .3) * .15; }
    updateRain(dt);
    // buổi sáng: vũng nước chỉ có khi trời mưa, mưa lâu thì loang rộng ra, tạnh thì thu lại rồi khô hẳn
    if (SANG) { const k = rain ? rain.k : 0; puddles.forEach(p => { p.visible = k > .02; p.scale.set(.3 + .7 * k, 1, .3 + .7 * k); }); }
    // đèn sân khấu cho món đang xem
    const sf = STALLS[lastFocus];
    spot.position.copy(camera.position).add(V(.6, 1.2, 0)); spot.target.position.copy(sf.holder.position);
    spot.intensity = .85 * ease(focusK);
    // biển neon phở thỉnh thoảng chập chờn như bóng sắp hư
    neonMats.forEach(n => {
      let f = 1;
      if (n.flick && !reduced) { const q = Math.sin(time * 1.5 + n.ph) + Math.sin(time * 5.3 + n.ph * 2); if (q > 1.65) f = .2 + .3 * Math.abs(Math.sin(time * 57)); }
      n.m.color.setScalar(n.k * f); n.gm.opacity = f;
    });
    computeCamera(dt);
    // cập nhật ma trận máy quay ngay, trước khi tính chỗ đặt ghim: không thì ghim dùng góc nhìn của khung hình trước, xoay là trễ một nhịp và rung
    camera.updateMatrixWorld();
    STALLS.forEach(pinPlace);
    // lớp cảnh mờ dần khi đã lao sâu vào hẻm
    const fade = reduced ? 1 : 1 - clamp((scrollP - .72) / .28, 0, 1);
    canvas.style.opacity = fade.toFixed(3);
  }
  let running = false, raf = 0, last = 0, visible = true, first = true, shown = false;
  const tiltAt = new T.Vector3();
  function draw() {
    if (!post) { renderer.render(scene, camera); return; }
    // vùng nét của tilt-shift nằm ngang qua giữa hẻm, hoặc qua món đang xem
    tiltAt.copy(focusK > .02 ? STALLS[lastFocus].holder.position : island.position).setY(focusK > .02 ? STALLS[lastFocus].holder.position.y : 1.4);
    if (peek) tiltAt.set(peek.t[0], peek.t[1], peek.t[2]);
    tiltAt.project(camera);
    const cy = clamp(tiltAt.y * .5 + .5, .12, .88), dive = clamp(scrollP * 2.2, 0, 1);
    // nhòe ống kính: dải nét hẹp, đốm nhòe lớn (điểm ảnh) như ảnh chụp mô hình thu nhỏ; xem món thì nới dải nét, đốm nhỏ lại
    if (post.bokeh) post.setTilt(cy, lerp(.11, .17, ease(focusK)), lerp(17, 12, ease(focusK)) * pr * (1 - dive) * lerp(1.35, 1, ease(introT)));
    else post.setTilt(cy, lerp(.2, .24, ease(focusK)), lerp(2.6, 3, ease(focusK)) * pr * (1 - dive));
    post.render(time);
  }
  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now;
    if (needResize) { needResize = false; resize(); }
    update(dt);
    draw();
    if (first) { first = false; hero.classList.add('has-3d'); host.hidden = false; }
    // hiện cảnh một lần, không mờ dần: chờ các mô hình chính tải xong (tối đa 2,5 giây) để đồ vật không lần lượt bật ra
    if (!shown && (pending.size === 0 || now - t0 > 2500)) { shown = true; host.classList.add('ready'); }
    perf(dt);
    raf = requestAnimationFrame(frame);
  }
  function setRunning() {
    const v = visible && !document.hidden;
    if (v === running) return;
    running = v;
    if (v) { last = 0; raf = requestAnimationFrame(frame); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; setRunning(); }, { threshold: 0 }).observe(hero);
  document.addEventListener('visibilitychange', setRunning);
  // chỉ màn hình rộng mới lao theo cuộn: ở đó cảnh nằm sau chữ; trên điện thoại cảnh là một khung giữa trang
  function onScroll() {
    const r = hero.getBoundingClientRect();
    scrollP = wide ? clamp(-r.top / Math.max(1, r.height * .95), 0, 1) : 0;
    if (scrollP > .25 && focusI >= 0) unfocus(false);
    // khung cảnh trôi chậm hơn trang một chút: chiều sâu
    const par = !reduced && wide ? Math.max(0, -r.top) * .35 : 0;
    host.style.transform = par ? `translate3d(0,${par.toFixed(1)}px,0)` : '';
    // lớp tối ở mép dưới bám theo mép dưới của phần đầu hẻm (cảnh trôi chậm nên phải bù lại), để cảnh 3D luôn tan vào bóng đêm đúng chỗ khung 360° bắt đầu
    host.style.setProperty('--par', par.toFixed(1) + 'px');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; hero.classList.remove('has-3d'); host.hidden = true; });

  // phông của web có rồi mới vẽ lại biển hiệu
  if (document.fonts && document.fonts.load) {
    Promise.all(['400 60px "Anton"', '400 60px "Sriracha"', '400 60px "Protest Revolution"', '700 40px "Be Vietnam Pro"'].map(f => document.fonts.load(f, 'ÁÌẾ')))
      .catch(() => {}).then(redrawSigns);
  }
  host.hidden = false;
  resize(); onScroll();
  setRunning();

  // "Ra lại hẻm" từ một quán: về đầu trang và bay lại đúng món vừa xem
  window.Hem3D = { focusId(id) { const i = STALLS.findIndex(s => s.id === id); if (i >= 0) focus(i); } };

  // cho bộ kiểm thử
  window.__hem3d = {
    focus, unfocus, state: () => ({ focus: focusI, focusK, scrollP, pr, intro: +introT.toFixed(2), pending: pending.size, blobs: blobs.count, bokeh: !!(post && post.bokeh), shadows: renderer.shadowMap.enabled, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    step(sec) { for (let i = 0; i < sec * 30; i++) update(1 / 30); draw(); },
    hold(v) { visible = !v; setRunning(); },
    peek(o) { peek = o || null; }
  };
})();
