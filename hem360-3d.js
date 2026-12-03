/* Hẻm 360° dựng lại bằng Three.js cho thật hơn: con hẻm đúng số đo trong hem360.js (bốn quán, gánh, dây đèn,
   điểm đứng, chỗ va chạm), nhưng vẽ bằng vật liệu ảnh thật và mô hình quét thật:
   - tường vữa nhuộm màu sơn, cửa cuốn tôn, cửa gỗ, cửa sổ song sắt, ban công phơi đồ, máy lạnh, hộp điện kế,
     bồn nước inox trên mái, xe Cub đậu sát tường, xe bánh mì kính, dĩa cơm tấm và tô hủ tiếu quét từ đồ thật;
   - mặt đường ướt soi ngược cả con hẻm (một lượt vẽ phản chiếu ở nửa độ phân giải), vũng nước gợn theo hạt mưa;
   - mưa rơi quanh người xem, khói than, hơi nồi nước lèo, ánh đèn lóa (bloom), tông phim, hạt nhiễu.
   hem360.js vẫn lo trò chơi, âm thanh, chữ trên màn hình; tệp này chỉ vẽ. Không dựng được (máy yếu, mở bằng file://,
   thiếu thư viện) thì hem360.js dùng lại shader dò tia cũ.
   Tọa độ: số đo ghi theo hem360.js (x dương ở bên phải khi nhìn vào hẻm). Three.js dùng hệ tay phải nên x đổi dấu (X()). */
(function () {
  'use strict';
  const T = window.THREE, C3 = window.Canh3D;
  if (!T || !C3 || !C3.ok || !T.EffectComposer || !T.BufferGeometryUtils) return;
  // buổi sáng (mặc định): sáng sớm vừa tạnh mưa, nắng xiên vào hẻm, đường còn ướt soi trời xanh; ?dem để xem lại bản đêm
  const SANG = !/[?&]dem(&|=|$)/.test(location.search);
  const EK = SANG ? .45 : 1; // biển quán ban ngày không cần tự phát sáng nhiều

  const W = 1.8, Z0 = -1, Z1 = 36, SEG = 4.6;
  const X = x => -x;
  const h11 = n => { const v = Math.sin(n) * 43758.5453; return v - Math.floor(v); };
  const bh = (side, s) => 7.4 + Math.floor(h11(s * 7.13 + side * 31.7) * 3) * 3.1;
  const lin = v => Math.pow(v, 2.2);
  const col = (r, g, b) => new T.Color(lin(r), lin(g), lin(b));

  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  function ctex(c, srgb) { const t = new T.CanvasTexture(c); if (srgb !== false) t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- gom hình tĩnh theo vật liệu rồi gộp lại: ít lượt vẽ ---------- */
  function Bins() {
    const bins = new Map();
    return {
      add(geo, mat) { if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(geo); return geo; },
      flush(parent) {
        bins.forEach((list, mat) => {
          const keys = Object.keys(list[0].attributes).sort().join();
          const ok = list.filter(g => Object.keys(g.attributes).sort().join() === keys);
          const merged = T.BufferGeometryUtils.mergeBufferGeometries(ok.map(g => g.index ? g : g), false);
          if (!merged) return;
          const m = new T.Mesh(merged, mat); m.matrixAutoUpdate = false; parent.add(m);
        });
        bins.clear();
      }
    };
  }
  // hình hộp theo khoảng tọa độ hem360 (x0..x1 tính theo hẻm), đã đặt sẵn vào thế giới
  function boxG(x0, x1, y0, y1, z0, z1, uvScale) {
    const g = new T.BoxGeometry(Math.abs(x1 - x0), y1 - y0, z1 - z0);
    g.translate(X((x0 + x1) / 2), (y0 + y1) / 2, (z0 + z1) / 2);
    if (uvScale) C3.uv(g, uvScale);
    return g;
  }
  // mặt phẳng trên tường hai bên hẻm: side -1 là tường trái (x = -W), +1 là tường phải; z0..z1, y0..y1; nhô ra off
  function wallPlane(side, z0, z1, y0, y1, off, uv) {
    const g = new T.PlaneGeometry(z1 - z0, y1 - y0);
    if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.rotateY(side * Math.PI / 2);
    g.translate(X(side * (W - off)), (y0 + y1) / 2, (z0 + z1) / 2);
    return g;
  }
  // mặt phẳng vuông góc trục z (biển treo ngang hẻm); face -1: nhìn về phía đầu hẻm
  function zPlane(x0, x1, y0, y1, z, face, uv) {
    const g = new T.PlaneGeometry(Math.abs(x1 - x0), y1 - y0);
    if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (face < 0) g.rotateY(Math.PI);
    g.translate(X((x0 + x1) / 2), (y0 + y1) / 2, z);
    return g;
  }
  // tọa độ ảnh của một ô trong tấm atlas biển hiệu 2048×2048 (giống atlas4 trong shader cũ)
  const ATLAS = [[0, 0, 1024, 440], [1024, 0, 512, 376], [0, 448, 768, 496], [1024, 384, 1024, 440], [768, 832, 1280, 128],
    [1536, 0, 512, 192], [1536, 192, 512, 192], [768, 448, 256, 128], [0, 1024, 512, 410], [512, 1024, 512, 457], [1024, 1024, 512, 403]];
  function atlasUV(id) {
    const r = ATLAS[id], f = (u, v) => [(r[0] + 3 + u * (r[2] - 6)) / 2048, 1 - (r[1] + 3 + (1 - v) * (r[3] - 6)) / 2048];
    return [...f(0, 1), ...f(1, 1), ...f(0, 0), ...f(1, 0)];
  }
  function quadUV(u0, v0, u1, v1) { return [u0, v1, u1, v1, u0, v0, u1, v0]; }

  async function create(cv, o) {
    const reduced = !!o.reduced, coarse = !!o.coarse;
    const scene = new T.Scene();
    const B = Bins();
    const world = new T.Group(); world.matrixAutoUpdate = false; scene.add(world);
    // buổi sáng: hơi sương nhạt ngả vàng (màu tuyến tính, trước tông phim); đi sâu vào hẻm thì mờ dần như nắng sớm
    const FOG = SANG ? new T.Color(.8, .76, .64) : new T.Color(.0026, .0028, .0042), FOGD = SANG ? .017 : .052;
    scene.fog = new T.FogExp2(FOG, FOGD);

    /* ---------- vật liệu ---------- */
    const P = (n, c, x) => C3.pbr(n, Object.assign({ color: c }, x || {}));
    const PAINTS = [[.78, .66, .36], [.56, .70, .63], [.79, .55, .55], [.54, .65, .77], [.80, .78, .72]];
    const plaster = PAINTS.map((p, i) => P(i % 2 ? 'vua-xanh' : 'vua-xam', new T.Color(p[0], p[1], p[2]).multiplyScalar(i % 2 ? .62 : .7), { roughness: .92 }));
    const MAT = {
      concrete: P('vua-xam', 0x6f6a62, { roughness: .95 }),
      dark: P('vua-bong', 0x2c2824, { roughness: .95 }),
      old: P('vua-bong', 0x8a8076, { roughness: .95 }),
      shutter: P('ton', 0x7d838b, { rough: true, metalness: .55, env: .4 }),
      wood: P('van-go', 0x8a5634, { roughness: .8 }),
      rust: P('sat-gi', 0x9aa79a, { roughness: .6, metalness: .4, env: .35 }),
      tile: P('gach-bong', 0x9a948c, { roughness: .35, env: .4 }),
      metal: new T.MeshStandardMaterial({ color: 0x1b1d20, roughness: .55, metalness: .6, envMapIntensity: .3 }),
      steel: new T.MeshStandardMaterial({ color: 0xc9cfd4, roughness: .28, metalness: .9, envMapIntensity: .8 }),
      wire: new T.MeshBasicMaterial({ color: 0x050506 }),
      glassDark: new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: .08, metalness: .6, envMapIntensity: .6 }),
      laundry: new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: T.DoubleSide, envMapIntensity: .1 }),
      leaf: new T.MeshStandardMaterial({ color: 0x23451f, roughness: .85, envMapIntensity: .15, flatShading: true }),
      pot: new T.MeshStandardMaterial({ color: 0x7a3a22, roughness: .85, envMapIntensity: .1 }),
      stool: new T.MeshStandardMaterial({ color: 0xb8221a, roughness: .38, envMapIntensity: .5 }),
      tarp: null
    };
    // gió: dây điện đưa ngang, đồ phơi phất phơ ở mép dưới (uTime dùng chung với mặt đường, gán lúc biên dịch)
    const swayOn = (m, code) => { m.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = 'attribute float aSway;\nuniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code); }; };
    swayOn(MAT.wire, `transformed += vec3(sin(uTime * 1.1 + position.z * .35 + position.y * .5), 0., .4 * cos(uTime * .8 + position.x * .5 + position.z * .2)) * .055 * aSway;`);
    swayOn(MAT.laundry, 'transformed += vec3(sin(uTime * 1.7 + position.z * 2.1 + position.y) * .035, 0., cos(uTime * 1.3 + position.z * 1.3) * .02) * aSway;');
    /* cửa sổ sáng đèn có chiều sâu ("interior mapping"): sau mỗi tấm kính là một căn phòng hộp vẽ bằng shader. Tia nhìn đi
       qua kính, chạm tường sau, tường bên, sàn hay trần thì tô mặt đó, nên đi ngang thấy phòng đổi góc như phòng thật.
       Bốn kiểu phòng: 0 đèn vàng có rèm, 1 đèn tuýp trắng, 2 phòng tối xem tivi (ánh xanh nhấp nháy), 3 đèn ngủ có rèm.
       Trong phòng: lịch đỏ hay bàn thờ có đèn đỏ trên tường sau, tủ áo kê tường bên, sàn gạch bông, có phòng quạt trần quay.
       Mỗi tấm kính mang theo cỡ, kiểu phòng và số ngẫu nhiên riêng (thuộc tính đỉnh) nên vẫn gộp chung một lượt vẽ. */
    const roomMat = k => new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uK: { value: k }, uFogC: { value: FOG }, uFogD: { value: FOGD }, uDay: { value: SANG ? 1 : 0 } },
      vertexShader: `attribute vec3 aT; attribute vec4 aRoom; varying vec2 vUv; varying vec3 vP, vN, vT; varying vec4 vR;
void main() { vUv = uv; vR = aRoom; vec4 wp = modelMatrix * vec4(position, 1.); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vT = normalize(mat3(modelMatrix) * aT);
  gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uK, uFogD, uDay; uniform vec3 uFogC; varying vec2 vUv; varying vec3 vP, vN, vT; varying vec4 vR;
float hs(float n) { return fract(sin(n) * 43758.5453); }
float box(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
void main() {
  vec3 N = normalize(vN), Tg = normalize(vT), In = -N, V = normalize(vP - cameraPosition);
  vec3 d = vec3(dot(V, Tg), V.y, dot(V, In));
  d.z = max(d.z, .02); d.x = abs(d.x) < 1e-4 ? 1e-4 : d.x; d.y = abs(d.y) < 1e-4 ? 1e-4 : d.y;
  float w = vR.x, h = vR.y, ty = vR.z, sd = vR.w;
  vec3 o = vec3(vUv.x * w, vUv.y * h, 0.);
  float D = 2.3 + hs(sd * 3.1) * 1.5, x0 = -w * .5, x1 = w * 1.5, y0 = -.82, y1 = h + .5;
  float tx = ((d.x > 0. ? x1 : x0) - o.x) / d.x, tyy = ((d.y > 0. ? y1 : y0) - o.y) / d.y, tz = (D - o.z) / d.z;
  float t = min(tz, min(tx, tyy));
  vec3 q = o + d * t;
  // màu phòng theo kiểu
  vec3 wallC = vec3(.62, .42, .24), lampC = vec3(1., .6, .28), floorC = vec3(.32, .2, .12);
  if (ty > .5 && ty < 1.5) { wallC = vec3(.6, .66, .64); lampC = vec3(.78, .92, 1.05); floorC = vec3(.3, .32, .32); }
  else if (ty > 1.5 && ty < 2.5) { wallC = vec3(.34, .36, .44); lampC = vec3(.05, .06, .1); floorC = vec3(.16, .15, .17); }
  else if (ty > 2.5) { wallC = vec3(.55, .32, .2); lampC = vec3(.5, .22, .08); floorC = vec3(.22, .12, .07); }
  float cx = w * .5, cz = D * .5;
  vec3 L = vec3(cx, y1 - .15, cz);
  vec3 base; float face;
  if (t == tz) {                                                    // tường sau
    base = wallC; face = 0.;
    vec2 p = q.xy;
    float kx = cx + (hs(sd * 2.3) - .5) * w * .7;
    if (hs(sd * 4.9) > .55) {                                       // bàn thờ gia tiên: kệ gỗ đỏ, đèn đỏ
      float b = box(p, vec2(kx - .3, h * .62), vec2(kx + .3, h * .62 + .34));
      base = mix(base, vec3(.32, .05, .03), b);
    } else {                                                        // lịch đỏ treo tường
      float b = box(p, vec2(kx - .16, h * .45), vec2(kx + .16, h * .45 + .46));
      base = mix(base, mix(vec3(.75, .1, .07), vec3(.9, .86, .78), step(h * .45 + .32, p.y)), b);
    }
    base = mix(base, base * .7, box(p, vec2(x0, y0 + .9), vec2(x1, y0 + .95)));    // gờ tường
  } else if (t == tx) {                                             // tường bên: tủ áo kê sát
    base = wallC * .82; face = 1.;
    float b = box(vec2(q.z, q.y), vec2(D * .5, y0), vec2(D * .92, y0 + 1.9)) * step(.5, hs(sd * 6.1 + sign(d.x)));
    base = mix(base, vec3(.22, .13, .07), b);
  } else if (d.y < 0.) {                                            // sàn gạch bông
    face = 2.; float c = mod(floor(q.x * 3.) + floor(q.z * 3.), 2.);
    base = floorC * (.82 + .3 * c);
  } else {                                                          // trần, có nhà quạt trần quay
    face = 3.; base = wallC * 1.1;
    vec2 r = vec2(q.x - cx, q.z - cz); float rl = length(r);
    if (hs(sd * 5.7) > .4 && rl < .62) {
      float a = atan(r.y, r.x) - uTime * (5. + hs(sd) * 2.);
      float blade = smoothstep(.72, .9, cos(3. * a)) * step(.08, rl);
      base = mix(base, base * .25, max(blade, step(rl, .07)));
    }
  }
  // ánh đèn trần tỏa xuống, xa thì tối dần; phòng tivi thì ánh xanh nhấp nháy từ tivi đặt sát tường sau
  vec3 dl = q - L; float fall = .85 / (1. + dot(dl, dl) * .6);
  // ban ngày: đèn trong phòng gần như tắt, phòng sáng nhờ ánh trời lọt qua cửa
  vec3 lit = base * (lampC * fall * (1. - uDay * .85) + .05 + uDay * vec3(.3, .32, .3) * (1.2 - q.z / D * .6));
  if (ty > 1.5 && ty < 2.5) {
    float fl = .55 + .25 * sin(uTime * 9.1 + sd * 7.) + .2 * sin(uTime * 23.3 + sd * 3.) - .35 * step(.86, fract(uTime * .21 + sd));
    vec3 tv = vec3(cx, y0 + .75, D - .05), dt = q - tv;
    lit += base * vec3(.35, .5, 1.) * fl * 1.2 / (1. + dot(dt, dt) * 1.1);
    if (t == tz) lit = mix(lit, vec3(.45, .62, 1.05) * fl * 1.4, box(q.xy, vec2(cx - .34, y0 + .5), vec2(cx + .34, y0 + .92)));
  }
  if (t == tz && hs(sd * 4.9) > .55) lit += vec3(1.2, .12, .05) * box(q.xy, vec2(cx + (hs(sd * 2.3) - .5) * w * .7 - .05, h * .62 + .36), vec2(cx + (hs(sd * 2.3) - .5) * w * .7 + .05, h * .62 + .44));
  // rèm cửa ngay sau kính: hai vạt kéo hé, có nếp gấp; đèn trong phòng rọi xuyên vải nên rèm ửng màu đèn
  float tc = .1 / d.z; vec2 cu = vec2((o.x + d.x * tc) / w, (o.y + d.y * tc) / h);
  float open = .06 + hs(sd * 7.7) * .2;
  float curt = (ty < .5 || ty > 2.5) ? (step(cu.x, open) + step(1. - open, cu.x)) : 0.;
  if (ty > .5 && ty < 1.5 && hs(sd * 8.3) > .5) curt = .55;            // rèm voan mỏng che nửa
  vec3 cc = (ty > 2.5 ? vec3(.5, .18, .1) : vec3(.85, .55, .25)) * (lampC * .9 + .08) * (.72 + .28 * sin(cu.x * w * 40.));
  lit = mix(lit, cc, clamp(curt, 0., 1.) * .85);
  // kính: hơi bẩn, nhìn xiên thì phản chiếu trời đêm
  float fr = pow(1. - clamp(dot(-V, N), 0., 1.), 4.);
  vec3 skyR = mix(vec3(.012, .014, .022), vec3(.62, .74, .86), uDay);
  vec3 col = mix(lit * .9, skyR, fr * (.7 + uDay * .2) + uDay * .18) * uK;
  float fd = length(vP - cameraPosition); col = mix(col, uFogC, 1. - exp(-uFogD * uFogD * fd * fd));
  gl_FragColor = vec4(col, 1.);
}`
    });
    MAT.win = roomMat(1); MAT.winLow = roomMat(.55);
    // gắn cỡ, hướng ngang của tấm kính và kiểu phòng vào từng đỉnh (tấm phẳng 4 đỉnh của PlaneGeometry, uv 0..1)
    function room(g, type, seed) {
      const p = g.attributes.position, a = new T.Vector3().fromBufferAttribute(p, 0), b = new T.Vector3().fromBufferAttribute(p, 1), c = new T.Vector3().fromBufferAttribute(p, 2);
      const tg = b.clone().sub(a), w = tg.length(), h = a.distanceTo(c); tg.normalize();
      const at = new Float32Array(12), ar = new Float32Array(16);
      for (let i = 0; i < 4; i++) { at.set([tg.x, tg.y, tg.z], i * 3); ar.set([w, h, type, seed], i * 4); }
      g.setAttribute('aT', new T.BufferAttribute(at, 3)); g.setAttribute('aRoom', new T.BufferAttribute(ar, 4));
      return g;
    }
    // lòng quán nhìn từ ngoài vào: bốn ô 1024×700 (đúng tỉ lệ khung cửa ~1,46 : 1), xếp 2 × 2
    // 0 tạp hóa · 1 quán cơm (bảng giá chữ thật, tủ kính inox) · 2 cà phê · 3 tiệm sửa xe
    const shopCanvas = canvas(2048, 1400, (g) => {
      const CW = 1024, CH = 700, F = '"Be Vietnam Pro",system-ui,sans-serif';
      const cell = (k, draw) => { g.save(); g.translate((k % 2) * CW, (k < 2 ? 0 : 1) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); draw(); g.restore(); };
      // nền chung: tường sau, đèn trần hắt xuống, sàn tối, hai mép tối như khuất sau khung cửa
      const room = (a, b, lamp) => {
        let gr = g.createLinearGradient(0, 0, 0, CH); gr.addColorStop(0, a); gr.addColorStop(.72, b); gr.addColorStop(1, '#0b0704'); g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
        gr = g.createRadialGradient(CW / 2, 20, 10, CW / 2, 60, 620); gr.addColorStop(0, lamp); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, CW, CH);
        g.fillStyle = 'rgba(12,8,5,.85)'; g.fillRect(0, CH * .86, CW, CH * .14);
        for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .12})`; g.fillRect(rnd() * CW, rnd() * CH * .86, 2 + rnd() * 6, 2 + rnd() * 10); }
      };
      const edges = () => { [0, 1].forEach(sd => { const gr = g.createLinearGradient(sd ? CW : 0, 0, sd ? CW - 120 : 120, 0); gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(sd ? CW - 120 : 0, 0, 120, CH); }); };
      const tube = (x, y, w, c) => { g.fillStyle = c; g.fillRect(x, y, w, 8); const gr = g.createRadialGradient(x + w / 2, y, 4, x + w / 2, y + 30, w * .8); gr.addColorStop(0, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - w, y, w * 3, w); };
      const goods = ['#c8261e', '#2a5aa8', '#e0a820', '#e8e1d2', '#3a7a34', '#8a3a8a', '#e06a1a', '#1d8a8a'];
      // 0 · tạp hóa: kệ năm tầng chất kín hàng có nhãn, dây snack treo trên cùng, tủ kính trước quầy
      cell(0, () => {
        room('#d0a060', '#6a3e18', 'rgba(255,230,180,.45)');
        for (let k = 0; k < 26; k++) { g.fillStyle = goods[k % goods.length]; g.fillRect(40 + k * 36, 26, 28, 58 + (k % 3) * 8); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(44 + k * 36, 46, 20, 8); }
        for (let r = 0; r < 5; r++) {
          const y = 160 + r * 92;
          g.fillStyle = '#2a1a0c'; g.fillRect(30, y, CW - 60, 9);
          let x = 36;
          while (x < CW - 70) {
            const kind = rnd(), c = goods[Math.floor(rnd() * goods.length)];
            if (kind < .5) { const bw = 30 + rnd() * 36, bh = 44 + rnd() * 30; g.fillStyle = c; g.fillRect(x, y - bh, bw, bh); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 4, y - bh * .62, bw - 8, bh * .2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + bw - 5, y - bh, 5, bh); x += bw + 3; }
            else { const bw = 16 + rnd() * 6, bh = 54 + rnd() * 20; g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x, y - bh, bw, bh, 6) : g.rect(x, y - bh, bw, bh); g.fill(); g.fillStyle = '#ddd'; g.fillRect(x + bw * .3, y - bh - 8, bw * .4, 9); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 3, y - bh + 6, 3, bh - 12); x += bw + 5; }
          }
        }
        g.fillStyle = 'rgba(200,225,235,.18)'; g.fillRect(60, 560, 420, 140); g.strokeStyle = 'rgba(220,230,235,.6)'; g.lineWidth = 4; g.strokeRect(60, 560, 420, 140);
        tube(380, 6, 260, '#fff8e8'); edges();
      });
      // 1 · quán cơm tấm: tường gạch men, bảng giá viết tay, tủ kính inox bày sườn, nồi canh
      cell(1, () => {
        room('#d8b27a', '#6a3e1c', 'rgba(255,236,200,.5)');
        for (let y = 0; y < CH * .62; y += 44) for (let x = 0; x < CW; x += 44) { g.fillStyle = `rgba(255,248,235,${.05 + rnd() * .06})`; g.fillRect(x + 2, y + 2, 40, 40); }
        g.save(); g.translate(300, 40); g.rotate(-.012);
        g.fillStyle = '#f3ead6'; g.fillRect(0, 0, 420, 300); g.fillStyle = '#b81f17'; g.fillRect(0, 0, 420, 70);
        g.fillStyle = '#fff'; g.font = `800 46px ${F}`; g.textAlign = 'center'; g.fillText('CƠM TẤM', 210, 52);
        g.textAlign = 'left'; g.font = `600 30px ${F}`; g.fillStyle = '#2a1a0c';
        [['Sườn', '35.000'], ['Sườn bì chả', '45.000'], ['Đặc biệt', '55.000'], ['Canh khổ qua', '10.000']].forEach(([a, b], i) => {
          g.fillText(a, 24, 120 + i * 50); g.textAlign = 'right'; g.fillText(b, 396, 120 + i * 50); g.textAlign = 'left';
          g.fillStyle = 'rgba(42,26,12,.35)'; g.fillRect(24 + g.measureText(a).width + 10, 112 + i * 50, 200 - g.measureText(a).width, 3); g.fillStyle = '#2a1a0c';
        });
        g.restore();
        // tủ kính inox
        g.fillStyle = '#9aa1a8'; g.fillRect(40, 430, 520, 30); g.fillStyle = '#1a120a'; g.fillRect(40, 460, 520, 240);
        g.fillStyle = 'rgba(210,230,240,.22)'; g.fillRect(50, 360, 500, 72); g.strokeStyle = 'rgba(230,240,245,.75)'; g.lineWidth = 4; g.strokeRect(50, 360, 500, 72);
        for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? '#8a3a12' : '#a5501c'; g.beginPath(); g.ellipse(90 + k * 68, 410, 28, 12, 0, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#b8bec4'; g.beginPath(); g.ellipse(800, 450, 90, 26, 0, 0, Math.PI * 2); g.fill(); g.fillRect(710, 450, 180, 120); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(730, 460, 14, 100);
        tube(620, 8, 240, '#fff6e6'); edges();
      });
      // 2 · cà phê: vách gỗ, kệ ly và bình, poster giá, bao cà phê
      cell(2, () => {
        room('#c49364', '#5a3418', 'rgba(255,220,170,.4)');
        for (let x = 0; x < CW; x += 64) { g.fillStyle = `rgba(40,20,8,${.12 + rnd() * .1})`; g.fillRect(x, 0, 3, CH * .86); }
        for (let r = 0; r < 3; r++) { const y = 200 + r * 110; g.fillStyle = '#2c1a0c'; g.fillRect(60, y, 520, 8); for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(230,242,248,${.4 + rnd() * .3})`; g.fillRect(72 + k * 36, y - 44, 22, 44); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(74 + k * 36, y - 40, 3, 36); } }
        g.save(); g.translate(660, 90); g.rotate(.015); g.fillStyle = '#1f57b8'; g.fillRect(0, 0, 280, 330); g.fillStyle = '#ffd400'; g.font = `800 40px ${F}`; g.textAlign = 'center'; g.fillText('CÀ PHÊ', 140, 70);
        g.fillStyle = '#fff'; g.font = `600 30px ${F}`; ['Đen đá 15K', 'Sữa đá 20K', 'Bạc xỉu 22K', 'Trà đá 0Đ'].forEach((t, i) => g.fillText(t, 140, 140 + i * 50)); g.restore();
        for (let k = 0; k < 3; k++) { g.fillStyle = ['#6a4a2a', '#7a5434', '#5a3c20'][k]; g.fillRect(120 + k * 120, 560, 100, 130); g.fillStyle = 'rgba(255,240,210,.5)'; g.fillRect(135 + k * 120, 590, 70, 26); }
        tube(400, 8, 240, '#fff0d8'); edges();
      });
      // 3 · tiệm sửa xe: tường xanh xám, vỏ xe treo có vành sáng, bảng đồ nghề, can nhớt, đèn tuýp trắng
      cell(3, () => {
        room('#7a8890', '#232a32', 'rgba(220,240,255,.42)');
        for (let k = 0; k < 5; k++) {
          const cx = 120 + k * 120, cy = 170;
          g.strokeStyle = '#0c0d0f'; g.lineWidth = 26; g.beginPath(); g.arc(cx, cy, 52, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = 'rgba(160,170,180,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 38, Math.PI * 1.1, Math.PI * 1.7); g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 64, Math.PI * 1.15, Math.PI * 1.55); g.stroke();
          g.fillStyle = '#444'; g.fillRect(cx - 4, cy - 76, 8, 16);
        }
        g.fillStyle = '#3a4048'; g.fillRect(660, 80, 300, 260); g.strokeStyle = '#c9ced3'; g.lineWidth = 7; g.lineCap = 'round';
        for (let k = 0; k < 6; k++) { const x = 690 + (k % 3) * 95, y = 120 + Math.floor(k / 3) * 120; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y + 80); g.stroke(); g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.stroke(); }
        g.fillStyle = '#2a2f36'; g.fillRect(60, 380, 900, 10);
        [['#d8322a', 70], ['#e0b030', 150], ['#d8322a', 230], ['#2a5aa8', 310]].forEach(([c, x]) => { g.fillStyle = c; g.fillRect(x, 300, 60, 80); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x + 8, 320, 44, 20); });
        g.fillStyle = '#f2efe8'; g.font = `800 34px ${F}`; g.fillText('VÁ XE · THAY NHỚT', 470, 470);
        tube(300, 8, 360, '#f2fbff'); edges();
      });
    });
    const shopTex = ctex(shopCanvas);
    MAT.shop = new T.MeshStandardMaterial({ color: 0x0c0c0c, emissive: 0xffffff, emissiveMap: shopTex, emissiveIntensity: SANG ? .3 : .55, roughness: .6, envMapIntensity: .2 });
    MAT.altar = new T.MeshStandardMaterial({ color: 0x2a0806, emissive: 0xff2a10, emissiveIntensity: 2.2, roughness: .5 });
    MAT.tube = new T.MeshBasicMaterial({ color: new T.Color(4.5, 5.5, 6.5) });
    // vết bẩn, rêu, giấy dán: một tấm atlas vẽ bằng code (canh3d.js), gộp chung một lượt vẽ
    const GR = C3.fx.grime();
    MAT.grime = new T.MeshStandardMaterial({ map: GR.tex, transparent: true, depthWrite: false, roughness: .92, envMapIntensity: .08, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    // thêm một tấm atlas đời sống trên tường hẻm Sài Gòn: chữ xịt sơn "khoan cắt bê tông", giấy "cho thuê phòng", tem "rút hầm cầu",
    // giấy "thông cống", mảng sơn dặm lệch màu, bùn bắn chân tường, vệt gỉ dưới máy lạnh, vệt nước thấm loang (số điện thoại để trống)
    const DEC = (() => {
      const S = 256, F = '"Be Vietnam Pro",system-ui,sans-serif', seed0 = seed;   // giữ nguyên chuỗi ngẫu nhiên của phần còn lại
      const c = canvas(S * 4, S * 2, g => {
        const cell = (k, draw) => { g.save(); g.translate((k % 4) * S, Math.floor(k / 4) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); draw(); g.restore(); };
        const paper = (bg, ink, lines, sz, rot) => {
          g.translate(S / 2, S / 2); g.rotate(rot); g.fillStyle = bg; g.fillRect(-S * .42, -S * .36, S * .84, S * .72);
          for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(80,60,30,${rnd() * .1})`; g.fillRect((rnd() - .5) * S * .84, (rnd() - .5) * S * .72, 2 + rnd() * 6, 2 + rnd() * 6); }
          g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-S * .1, -S * .4, S * .2, S * .07);                 // băng keo
          g.fillStyle = ink; g.textAlign = 'center'; g.font = `800 ${sz}px ${F}`;
          lines.forEach((t, i) => g.fillText(t, 0, -S * .1 + i * sz * 1.25));
        };
        cell(0, () => {                                           // xịt sơn đỏ, chảy giọt
          g.fillStyle = 'rgba(200,30,24,.86)'; g.font = `900 38px ${F}`; g.textAlign = 'center';
          g.fillText('KHOAN CẮT', S / 2, 92); g.fillText('BÊ TÔNG', S / 2, 136); g.font = `800 30px ${F}`; g.fillText('09xx.xxx.xxx', S / 2, 186);
          for (let i = 0; i < 14; i++) { const x = 30 + rnd() * (S - 60), y = 100 + rnd() * 90; g.fillRect(x, y, 2.5, 10 + rnd() * 40); }
        });
        cell(1, () => paper('#f1ece0', '#1a1a1a', ['CHO THUÊ', 'PHÒNG'], 40, -.05));
        cell(2, () => paper('#f3d43a', '#c4161c', ['RÚT HẦM', 'CẦU'], 42, .07));
        cell(3, () => paper('#7fb6e6', '#0d2f6a', ['THÔNG CỐNG', 'NGHẸT'], 32, -.03));
        cell(4, () => {                                           // mảng sơn dặm, mép không đều
          g.fillStyle = 'rgba(150,160,150,.75)'; g.beginPath();
          for (let a = 0; a < Math.PI * 2; a += .2) { const r = 90 + rnd() * 25; g.lineTo(S / 2 + Math.cos(a) * r * 1.2, S / 2 + Math.sin(a) * r * .8); }
          g.fill();
        });
        cell(5, () => {                                           // bùn bắn chân tường: đậm ở dưới, chấm lấm tấm
          const gr = g.createLinearGradient(0, S, 0, 0); gr.addColorStop(0, 'rgba(40,28,16,.75)'); gr.addColorStop(.45, 'rgba(50,36,20,.25)'); gr.addColorStop(1, 'rgba(50,36,20,0)');
          g.fillStyle = gr; g.fillRect(0, 0, S, S);
          for (let i = 0; i < 400; i++) { const y = S - Math.pow(rnd(), 2) * S * .8; g.fillStyle = `rgba(35,25,14,${.2 + rnd() * .5})`; g.beginPath(); g.arc(rnd() * S, y, .8 + rnd() * 2.5, 0, 7); g.fill(); }
        });
        cell(6, () => {                                           // vệt gỉ chảy dài
          for (let i = 0; i < 7; i++) { const x = S * .3 + rnd() * S * .4, w = 6 + rnd() * 16, gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(120,58,20,.75)'); gr.addColorStop(1, 'rgba(120,58,20,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, S * (.5 + rnd() * .5)); }
        });
        cell(7, () => {                                           // nước thấm loang
          for (let i = 0; i < 6; i++) { const x = S * (.3 + rnd() * .4), y = S * (.3 + rnd() * .4), r = 50 + rnd() * 60, gr = g.createRadialGradient(x, y, r * .2, x, y, r); gr.addColorStop(0, 'rgba(20,24,20,.35)'); gr.addColorStop(.85, 'rgba(30,30,24,.22)'); gr.addColorStop(1, 'rgba(30,30,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
        });
      });
      seed = seed0;
      const t = ctex(c); t.anisotropy = 8;
      return { tex: t, uv: k => { const u = (k % 4) / 4, v = 1 - (Math.floor(k / 4) + 1) / 2; return quadUV(u + .003, v + .003, u + .247, v + .497); } };
    })();
    MAT.decal = new T.MeshStandardMaterial({ map: DEC.tex, transparent: true, depthWrite: false, roughness: .9, envMapIntensity: .08, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });

    /* ---------- mặt đường ướt: phản chiếu cả hẻm, vũng nước gợn mưa ---------- */
    const wetCanvas = canvas(256, 256, (g, w) => {
      const img = g.createImageData(w, w), N = 8, grid = [];
      for (let i = 0; i < (N + 1) * (N + 1); i++) grid.push(rnd());
      const at = (x, y) => grid[(y % N) * (N + 1) + (x % N)];
      const noise = (x, y, f) => {
        const fx = x / w * f, fy = y / w * f, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
      };
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const v = noise(x, y, 4) * .6 + noise(x * 2 % w, y * 2 % w, 4) * .3 + noise(x * 4 % w, y * 4 % w, 4) * .1;
        const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    const wetTex = ctex(wetCanvas, false); wetTex.wrapS = wetTex.wrapT = T.RepeatWrapping;
    const mirRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
    const U = { tRefl: { value: mirRT.texture }, tWet: { value: wetTex }, uReflM: { value: new T.Matrix4() }, uTime: { value: 0 }, uRain: { value: reduced || SANG ? 0 : 1 }, uWet: { value: SANG ? 0 : 1 } };
    MAT.win.uniforms.uTime = MAT.winLow.uniforms.uTime = U.uTime;
    const groundMat = P('nhua-duong', 0x8d8d8d, { rough: true, roughness: .9, normal: .8, env: .25 });
    groundMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; uniform sampler2D tRefl, tWet; uniform mat4 uReflM; uniform float uTime, uRain, uWet;
float wetK() { float alley = smoothstep(${(W + .1).toFixed(2)}, ${(W - .25).toFixed(2)}, abs(vW.x)) * step(${Z0 - .3}, vW.z);
  float w = smoothstep(.42, .62, texture2D(tWet, vW.xz * vec2(.16, .07)).r);
  return clamp(max(w, .35) * (.55 + .45 * alley) + smoothstep(.55, .2, abs(vW.x)) * alley * .3, 0., 1.); }
vec2 ripple(vec2 p) {
  vec2 acc = vec2(0.);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.3 : 3.4) + float(k) * 7.31;
    vec2 cell = floor(q), f = fract(q) - .5;
    float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    vec2 d = f - (vec2(fract(h * 13.7), fract(h * 29.3)) - .5) * .5;
    float t = fract(uTime * .85 + h), r = length(d), front = t * .42;
    float ring = sin((r - front) * 70.) * smoothstep(.06, 0., abs(r - front)) * (1. - t);
    acc += d / max(r, 1e-3) * ring;
  }
  return acc;
}`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n  float wet = wetK() * uWet;\n  diffuseColor.rgb *= mix(1., .38, wet);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .06, wet);')
        .replace('#include <output_fragment>', `
  vec4 rp = uReflM * vec4(vW, 1.0);
  vec2 dist = ripple(vW.xz) * .02 * uRain * wet + normal.xy * .012;
  vec3 refl = texture2D(tRefl, rp.xy / rp.w + dist).rgb;
  float fres = .04 + .96 * pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 5.);
  outgoingLight += refl * mix(.06, .78, wet) * mix(.3, 1., fres);
  #include <output_fragment>`);
    };
    {
      const g = new T.PlaneGeometry(90, 52, 1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, 11);
      C3.uv(g, .3);
      const ground = new T.Mesh(g, groundMat); ground.name = 'ground'; world.add(ground);
      var groundMesh = ground; // eslint-disable-line no-var
    }
    // vỉa hè đường lớn, vạch sơn, nắp cống
    B.add(boxG(-40, 40, 0, .12, -2.1, -1.0, .3), MAT.concrete);
    const paintM = new T.MeshStandardMaterial({ color: col(.55, .48, .32), roughness: .6, envMapIntensity: .2 });
    for (let x = -36; x < 36; x += 3) B.add(boxG(x, x + 1.6, 0, .006, -7.56, -7.44), paintM);
    { const g = new T.CylinderGeometry(.34, .34, .02, 24); g.translate(X(0), .01, 8.6); B.add(g, MAT.metal); }

    /* ---------- hai dãy nhà ống ---------- */
    const fixtures = []; // chỗ gắn mô hình quét (máy lạnh, điện kế, xe máy) chờ tải
    const shopUV = k => { const u = (k % 2) * .5, v = k < 2 ? .5 : 0; return quadUV(u + .002, v + .002, u + .498, v + .498); };
    for (const side of [-1, 1]) {
      const off = side > 0 ? 2.2 : 0;
      for (let s = 0; s < 9; s++) {
        let z0 = Z0 - off + s * SEG, z1 = z0 + SEG;
        z0 = Math.max(Z0, z0); z1 = Math.min(Z1, z1);
        if (z1 - z0 < .3) continue;
        const hgt = bh(side, s), paint = plaster[Math.floor(h11(s * 3.7 + side * 11) * 5)];
        const xw = side * W, back = side * (W + .4), xa = Math.min(xw, back), xb = Math.max(xw, back);
        const comtam = side > 0 && z0 < 18 && z1 > 14, caphe = side < 0 && z0 < 29.3 && z1 > 23.6;
        const kind = h11(s * 9.1 + side * 4.3), shop = !comtam && !caphe && kind >= .45 && kind < .7;
        // khối nhà: mặt tiền vữa nhuộm sơn; quán mở cửa thì chừa lỗ ở tầng trệt
        let oa = 0, ob = 0, oh = 0;
        if (comtam) { oa = Math.max(z0, 14); ob = Math.min(z1, 18); oh = 2.65; }
        else if (caphe) { oa = Math.max(z0, 23.6); ob = Math.min(z1, 29.3); oh = 2.65; }
        else if (shop) { oa = z0 + .45; ob = z1 - .4; oh = 2.5; }
        if (oh) {
          B.add(boxG(xa, xb, oh, hgt, z0, z1, .42), paint);
          if (oa - z0 > .01) B.add(boxG(xa, xb, 0, oh, z0, oa, .42), paint);
          if (z1 - ob > .01) B.add(boxG(xa, xb, 0, oh, ob, z1, .42), paint);
        } else B.add(boxG(xa, xb, 0, hgt, z0, z1, .42), paint);
        // vách ngăn giữa hai căn, gờ mái
        B.add(boxG(xw - side * .06, xw + side * .02, 0, hgt + .25, z1 - .07, z1 + .07, .5), MAT.concrete);
        B.add(boxG(xw - side * .12, xw, hgt - .3, hgt + .15, z0, z1, .5), MAT.concrete);
        // bồn nước inox trên mái
        if (h11(s * 2.9 + side) > .45) { const g = new T.CylinderGeometry(.42, .42, 1.2, 18); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.translate(X(side * (W + .1)) + side * -0, hgt + .75, z0 + 1.2 + h11(s) * 1.5); B.add(g, MAT.steel); }
        // tầng trệt
        if (comtam || caphe) {
          // quán mở cửa: lòng quán sáng đèn, lõm vào trong tường
          const a = oa, b = ob;
          B.add(wallPlane(side, a + .05, b - .05, 0, 2.65, -.9, shopUV(comtam ? 1 : 2)), MAT.shop);
          if (comtam) {
            B.add(boxG(side * (W + .45), side * (W + .85), 0, .95, a + .3, a + 1.9, .9), MAT.steel);
            B.add(boxG(side * (W + .1), side * (W + .6), .7, .74, b - 1.5, b - .5), MAT.steel);
            [[b - 1.3, .25], [b - .7, .25]].forEach(([zz, o2]) => { const g = new T.CylinderGeometry(.13, .17, .36, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(X(side * (W + o2)), .18, zz); B.add(g, MAT.stool); });
          } else {
            B.add(boxG(side * (W + .55), side * (W + .85), 0, 1.1, a + .4, a + 2.2, .9), MAT.wood);
            B.add(boxG(side * (W + .7), side * (W + .88), 1.3, 1.34, a + .3, b - .3), MAT.wood);
          }
          B.add(boxG(side * W, side * (W + .9), 0, .02, a, b), MAT.tile);
          B.add(boxG(side * W, side * (W + .9), 2.62, 2.7, a, b), MAT.dark);
          [a, b].forEach(zz => B.add(boxG(side * W, side * (W + .9), 0, 2.65, zz - .04, zz + .04), MAT.dark));
        } else if (kind < .45) {
          // cửa cuốn tôn kéo xuống
          const a = z0 + .45, b = z1 - .4;
          const g = wallPlane(side, a, b, 0, 2.55, .008); C3.uv(g, .9);
          const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u); }
          B.add(g, MAT.shutter);
          B.add(boxG(side * (W - .1), side * W, 2.5, 2.75, a - .05, b + .05, .6), MAT.metal);
        } else if (shop) {
          // tiệm tạp hóa / sửa xe còn mở
          const a = oa, b = ob;
          B.add(wallPlane(side, a, b, 0, 2.5, -.6, shopUV(kind < .58 ? 0 : 3)), MAT.shop);
          B.add(boxG(side * (W + .3), side * (W + .58), 0, .85, a + .2, a + 1.4, .9), kind < .58 ? MAT.wood : MAT.metal);
          B.add(boxG(side * W, side * (W + .6), 2.46, 2.55, a, b), MAT.dark);
          [a, b].forEach(zz => B.add(boxG(side * W, side * (W + .6), 0, 2.5, zz - .03, zz + .03), MAT.dark));
          B.add(boxG(side * W, side * (W + .6), 0, .02, a, b), MAT.tile);
        } else {
          // cửa gỗ và ô cửa sổ song sắt sáng đèn
          B.add(wallPlane(side, z0 + .45, z0 + 1.9, 0, 2.3, .01), MAT.wood);
          B.add(room(wallPlane(side, z0 + 2.4, z0 + 3.8, .9, 2.0, .005), Math.floor(h11(s * 2.7 + side) * 4), h11(s * 3.9 + side * 1.7) * 100), MAT.winLow);
          for (let k = 0; k <= 6; k++) B.add(boxG(side * (W - .04), side * W, .9, 2.0, z0 + 2.4 + k * .2333 - .008, z0 + 2.4 + k * .2333 + .008), MAT.metal);
          [1.26, 1.63].forEach(yy => B.add(boxG(side * (W - .04), side * W, yy - .008, yy + .008, z0 + 2.4, z0 + 3.8), MAT.metal));
          B.add(boxG(side * (W - .07), side * W, .86, .9, z0 + 2.34, z0 + 3.86), MAT.concrete);
        }
        // bàn thờ Ông Địa, đèn đỏ
        if (!comtam && !caphe && h11(s * 6.1 + side * 2.3) > .4) {
          B.add(boxG(side * (W - .2), side * W, 0, .44, z0 + .12, z0 + .42), MAT.pot);
          B.add(wallPlane(side, z0 + .16, z0 + .38, .1, .32, .205), MAT.altar);
        }
        // hộp điện kế: chờ mô hình quét
        if (!comtam && !caphe && h11(s * 4.7 + side) > .62) fixtures.push({ k: 'dienke', side, z: z0 + .26, y: 1.55, size: .62 });
        // các tầng trên: dải sàn, ban công, cửa sổ, máy lạnh, đồ phơi
        for (let fl = 0; 3 + fl * 3.1 < hgt - .8; fl++) {
          const y = 3 + fl * 3.1, wx0 = z0 + .9 + h11(s + side) * .3, wx1 = z1 - .9;
          B.add(boxG(side * (W - .05), side * W, y, y + .16, z0, z1, .5), MAT.concrete);
          const balcony = h11(s * 1.9 + fl * 3.3 + side) > .45;
          const on = h11(s * 13.1 + fl * 7.7 + side * 3) > .45;
          const w0 = Math.max(z0 + .4, wx0), w1 = Math.min(z1 - .4, wx1);
          if (w1 - w0 > .6) {
            B.add(on ? room(wallPlane(side, w0, w1, y + .75, y + 2.35, .005), Math.floor(h11(s * 5.3 + fl) * 4), h11(s * 7.7 + fl * 3.1 + side) * 100) : wallPlane(side, w0, w1, y + .75, y + 2.35, .005, quadUV(0, 0, .01, .01)), on ? MAT.win : MAT.glassDark);
            for (let k = 0; k <= Math.floor((w1 - w0) / .16); k++) B.add(boxG(side * (W - .03), side * W, y + .75, y + 2.35, w0 + k * .16 - .006, w0 + k * .16 + .006), MAT.metal);
            B.add(boxG(side * (W - .03), side * W, y + 1.5, y + 1.54, w0, w1), MAT.metal);
          }
          if (balcony) {
            const d = .55;
            B.add(boxG(side * (W - d), side * W, y + .1, y + .22, z0 + .15, z1 - .15, .5), MAT.concrete);
            B.add(boxG(side * (W - d), side * (W - d + .03), y + 1.0, y + 1.04, z0 + .15, z1 - .15), MAT.metal);
            for (let k = 0; k <= Math.floor((z1 - z0 - .3) / .14); k++) B.add(boxG(side * (W - d), side * (W - d + .02), y + .22, y + 1.0, z0 + .15 + k * .14, z0 + .17 + k * .14), MAT.metal);
            // đồ phơi
            if (h11(s * 3.3 + fl * 1.7 + side) > .35) {
              const cols = [[.2, .36, .7], [.78, .22, .2], [.86, .84, .78], [.85, .7, .25], [.3, .55, .35]];
              for (let k = 0; k < 6; k++) {
                const len = .35 + .35 * h11(k + s * 7 + fl), c = cols[Math.floor(h11(k * 3.1 + s + fl) * 5)];
                const zc = z0 + .7 + k * ((z1 - z0 - 1.4) / 5);
                const g = new T.PlaneGeometry(.3, len); g.setAttribute('aSway', new T.BufferAttribute(new Float32Array([0, 0, 1, 1]), 1)); g.rotateY(Math.PI / 2 + (h11(k + fl) - .5) * .4);
                g.translate(X(side * (W - d * .55)), y + 1.95 - len / 2, zc);
                const cc = new Float32Array(g.attributes.position.count * 3).map((_, i) => lin(c[i % 3]) * .9);
                g.setAttribute('color', new T.BufferAttribute(cc, 3));
                B.add(g, MAT.laundry);
              }
              B.add(boxG(side * (W - d * .55 - .005), side * (W - d * .55 + .005), y + 1.95, y + 1.96, z0 + .3, z1 - .3), MAT.metal);
            }
          }
          if (h11(s * 2.1 + fl + side * .37) > .72) { fixtures.push({ k: 'maylanh', side, z: z1 - .85, y: y + .9, size: .7 }); B.add(wallPlane(side, z1 - 1.05, z1 - .65, y - .35, y + .62, .013, DEC.uv(6)), MAT.decal); }   // vệt gỉ dưới máy lạnh
        }
        // dấu vết đời sống: rêu ẩm chân tường, vệt nước chảy dưới gờ sàn, giấy "khoan cắt bê tông" dán cột, mảng vữa bong lộ gạch
        const closed = !(comtam || caphe || shop);
        if (closed) B.add(wallPlane(side, z0 + .02, z1 - .08, 0, .45 + h11(s * 3.1 + side) * .4, .014, quadUV(...GR.moss)), MAT.grime);
        for (let fl = 0; 3 + fl * 3.1 < hgt - .8; fl++) {
          const y = 3 + fl * 3.1;
          if (h11(s * 4.4 + fl * 2.2 + side) > .3) { const za = z0 + .1 + h11(s + fl * 1.3) * .2; B.add(wallPlane(side, za, za + .6, y - 2.0, y + .02, .013, quadUV(...GR.streak)), MAT.grime); }
          if (h11(s * 7.3 + fl * 3.7 + side * 2.9) > .6) { const za = z0 + 1.1 + h11(s * 1.7 + fl) * Math.max(0, z1 - z0 - 2.4); B.add(wallPlane(side, za, za + .7, y + .2, y + .72, .015, quadUV(...GR.brick)), MAT.grime); }
          if (h11(s * 6.6 + fl * 1.1 + side) > .55) { const za = z1 - .78; B.add(wallPlane(side, za, za + .5, y - 1.6, y + .02, .013, quadUV(...GR.streak)), MAT.grime); }
        }
        if (!comtam && !caphe && h11(s * 5.7 + side * 1.3) > .35) { const zz = z1 - .37; B.add(wallPlane(side, zz, zz + .27, 1.04, 1.34, .016, quadUV(...GR.ad(Math.floor(h11(s * 8.1 + side) * 4)))), MAT.grime); }
        // tấm atlas đời sống (DEC): mỗi căn một kiểu theo số ngẫu nhiên riêng của căn đó
        {
          const r = k => h11(s * 11.3 + side * 5.1 + k * 3.7), dec = (za, zb, ya, yb, off, cell) => B.add(wallPlane(side, za, zb, ya, yb, off, DEC.uv(cell)), MAT.decal);
          if (closed && r(0) > .25) dec(z0 + .05, z1 - .1, 0, .38 + r(9) * .25, .017, 5);                                   // bùn bắn chân tường
          if (!comtam && !caphe) {
            if (kind < .45 && !shop && r(1) > .5) { const za = z0 + .9 + r(2) * Math.max(0, z1 - z0 - 2.4); dec(za, za + .95, .95, 1.75, .02, 0); }   // xịt sơn lên cửa cuốn
            else if (kind >= .7 && r(1) > .45) dec(z0 + 2.45, z0 + 3.35, .12, .82, .016, 0);                                // xịt sơn dưới bậu cửa sổ
            if (r(3) > .35) { const za = z0 + .07 + r(5) * .1, ya = 1.25 + r(6) * .3; dec(za, za + .28, ya, ya + .3, .019, 1 + Math.floor(r(4) * 3)); }   // giấy dán cột trái
            if (r(7) > .6) { const za = z1 - .36; dec(za, za + .26, 1.6, 1.88, .02, 1 + Math.floor(r(8) * 3)); }                                        // giấy dán cột phải
          }
          for (let fl = 0; 3 + fl * 3.1 < hgt - .8; fl++) {
            const y = 3 + fl * 3.1, q = j => h11(s * 13.7 + side * 2.9 + fl * 5.3 + j * 1.9);
            if (q(0) > .5) { const za = z0 + .3 + q(1) * Math.max(0, z1 - z0 - 1.6); dec(za, za + 1.1, y - .95, y + .02, .012, 7); }        // nước thấm dưới sàn
            if (q(2) > .6) { const za = z0 + .5 + q(3) * Math.max(0, z1 - z0 - 1.8); dec(za, za + .8 + q(4) * .5, y + .2, y + .7, .011, 4); }  // mảng sơn dặm
          }
        }
      }
    }
    // nhà góc phố (mặt quay ra đường lớn) và dãy nhà bên kia đường
    for (const sx of [-1, 1]) {
      const h = sx < 0 ? 10.5 : 13.6, x0 = sx * (W + .4), x1 = sx * 14;
      B.add(boxG(Math.min(x0, x1), Math.max(x0, x1), 0, h, Z0, Z0 + 5, .42), plaster[sx < 0 ? 0 : 3]);
      for (let k = 0; k < 3; k++) {
        const a = Math.min(x0, x1) + .6 + k * 3.9, b = a + 3.2;
        B.add(zPlane(a, b, 0, 2.6, Z0 - .01, -1, shopUV(k % 2 ? 3 : 0)), MAT.shop);
        for (let fl = 0; 3 + fl * 3.1 < h - 1; fl++) {
          const y = 3 + fl * 3.1, on = h11(k * 3.3 + fl * 1.7 + sx) > .5;
          B.add(on ? room(zPlane(a + .4, b - .4, y + .8, y + 2.3, Z0 - .01, -1), Math.floor(h11(k + fl) * 4), h11(k * 5.1 + fl * 2.3 + sx) * 100) : zPlane(a + .4, b - .4, y + .8, y + 2.3, Z0 - .01, -1, quadUV(0, 0, .01, .01)), on ? MAT.win : MAT.glassDark);
          B.add(boxG(Math.min(x0, x1), Math.max(x0, x1), y, y + .15, Z0 - .06, Z0), MAT.concrete);
        }
      }
    }
    for (let bx = -12; bx < 12; bx++) {
      const x0 = bx * 5, h = 9.5 + Math.floor(h11(bx * 3.1) * 3) * 3.1;
      B.add(boxG(x0, x0 + 5, 0, h, -19, -14, .42), plaster[Math.floor(h11(bx * 1.3) * 5)]);
      if (h11(bx * 1.7) > .35) B.add(zPlane(x0 + .4, x0 + 4.6, 0, 2.6, -13.99, 1, shopUV(Math.floor(h11(bx) * 4))), MAT.shop);
      for (let fl = 0; 3 + fl * 3.1 < h - 1; fl++) {
        const y = 3 + fl * 3.1;
        for (let c = 0; c < 2; c++) {
          const on = h11(bx * 3.3 + fl * 5.1 + c) > .55;
          B.add(on ? room(zPlane(x0 + .6 + c * 2.5, x0 + 1.9 + c * 2.5, y + .8, y + 2.3, -13.99, 1), Math.floor(h11(bx + fl + c) * 4), h11(bx * 2.9 + fl * 1.3 + c * 7) * 100) : zPlane(x0 + .6 + c * 2.5, x0 + 1.9 + c * 2.5, y + .8, y + 2.3, -13.99, 1, quadUV(0, 0, .01, .01)), on ? MAT.win : MAT.glassDark);
        }
      }
    }
    // tường cuối hẻm: cửa gỗ, ô cửa sáng
    B.add(boxG(-W, W, 0, 10, Z1, Z1 + .3, .42), MAT.old);
    B.add(zPlane(-.98, .98, 0, 2.2, Z1 - .01, -1), MAT.wood);
    B.add(room(zPlane(.45, 1.35, 4, 5.2, Z1 - .01, -1), 0, 7.3), MAT.win);

    /* ---------- cột điện, dây điện, dây bóng đèn ---------- */
    [[-1.67, 11.01, 8.6], [1.67, 27.11, 8.3]].forEach(([x, z, h]) => {
      B.add(boxG(x - .11, x + .11, 0, h, z - .11, z + .11, .6), MAT.concrete);
      B.add(boxG(x - .2, x + .2, h - 2.2, h - 1.5, z - .3, z + .3), MAT.metal);
      const g = new T.CylinderGeometry(.22, .22, .3, 14); g.translate(X(x), h - 3.2, z); B.add(g, MAT.metal);
    });
    const sag = (a, b, s, n) => { const pts = []; for (let i = 0; i <= n; i++) { const k = i / n; const p = new T.Vector3().lerpVectors(a, b, k); p.y -= s * 4 * k * (1 - k); pts.push(p); } return new T.CatmullRomCurve3(pts); };
    const V3 = (x, y, z) => new T.Vector3(X(x), y, z);
    // dây điện đung đưa theo gió: mỗi đỉnh mang biên độ riêng (0 ở hai đầu dây, lớn nhất ở giữa nhịp, dây dài đưa nhiều hơn);
    // shader của MAT.wire dời đỉnh theo thời gian nên dây vẫn gộp chung một lượt vẽ
    const SWAY = .055, swayAmp = (a, b) => Math.min(1, a.distanceTo(b) / 5);
    const cable = (a, b, s, r) => {
      const c = sag(a, b, s, 10), g = new T.TubeGeometry(c, 16, r || .012, 4, false), n = g.attributes.position.count, sw = new Float32Array(n), amp = swayAmp(a, b);
      for (let i = 0; i < n; i++) sw[i] = Math.sin(Math.PI * Math.floor(i / 5) / 16) * amp;
      g.setAttribute('aSway', new T.BufferAttribute(sw, 1));
      B.add(g, MAT.wire); return c;
    };
    // bó dây điện chằng chịt từ hai cột điện
    seed = 31;
    [[-1.67, 11.01, 8.6], [1.67, 27.11, 8.3]].forEach(([x, z, h]) => {
      for (let i = 0; i < 9; i++) {
        const sd = rnd() < .5 ? -1 : 1, tz = z + (rnd() - .5) * 18;
        cable(V3(x, h - .3 - i * .12, z), V3(sd * (W - .02), 4.2 + rnd() * 3, Math.max(Z0, Math.min(Z1, tz))), .5 + rnd() * .6, .01 + rnd() * .006);
      }
      for (let i = 0; i < 4; i++) cable(V3(x, h - .4 - i * .15, z), V3(x, h - .6 - i * .1, z + (i % 2 ? 14 : -14)), .9, .014);
    });
    for (let i = 0; i < 14; i++) { const z = rnd() * 34; cable(V3(-W + .02, 4.6 + rnd() * 2.5, z), V3(W - .02, 4.6 + rnd() * 2.5, z + (rnd() - .5) * 3), .3 + rnd() * .4, .008 + rnd() * .006); }
    // dây bóng đèn: 10 nhịp ziczac, 6 bóng mỗi nhịp
    const bulbPos = [], bulbSw = [];
    for (let i = 0; i < 10; i++) {
      const [a, b] = o.spanEnds(i);
      const A = V3(a[0], a[1], a[2]), Bp = V3(b[0], b[1], b[2]), c = cable(A, Bp, .42, .007), amp = swayAmp(A, Bp);
      for (let k = 0; k < 6; k++) { const p = c.getPoint((k + .5) / 6); bulbPos.push(p.x, p.y - .07, p.z); bulbSw.push(Math.sin(Math.PI * (k + .5) / 6) * amp); }
    }
    const NB = bulbPos.length / 3;
    const bulbMat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const bulbs = new T.InstancedMesh(new T.SphereGeometry(.045, 10, 8), bulbMat, NB);
    const m4 = new T.Matrix4(), BON = SANG ? new T.Color(2.2, 1.9, 1.4) : new T.Color(9, 5.2, 2.2), BOFF = SANG ? new T.Color(.62, .64, .6) : new T.Color(.05, .045, .04);
    for (let i = 0; i < NB; i++) { bulbs.setMatrixAt(i, m4.makeTranslation(bulbPos[i * 3], bulbPos[i * 3 + 1], bulbPos[i * 3 + 2])); bulbs.setColorAt(i, BOFF); }
    world.add(bulbs);

    /* ---------- bóng: đèn quán đổ bóng thật, bóng mềm dưới chân mọi thứ ----------
       Ba bóng đèn tròn treo dưới mái (xe bánh mì, quán cơm, quán cà phê) là đèn chiếu đổ bóng thật: người, xe, ghế, bàn in bóng
       xuống mặt đường ướt. Ghế, bàn đã gộp vào khối tĩnh nên dựng thêm bản sao vô hình chỉ để đổ bóng (không tô màu, không ghi
       chiều sâu). Dưới chân người, xe, ghế có thêm một vệt tối mềm (bóng tiếp xúc) để đồ vật đứng hẳn trên mặt đất, cả ở chỗ chỉ
       có ánh dây đèn trên cao; điện thoại bỏ bóng thật, chỉ giữ vệt này. */
    const SHADOW = !coarse;
    const casters = [];
    const caster = g => { casters.push(g.clone()); return g; };
    const blobTex = ctex(canvas(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.45, 'rgba(0,0,0,.62)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }));
    const blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }), 48);
    blobs.count = 0; blobs.layers.set(3); blobs.frustumCulled = false; blobs.renderOrder = 1; world.add(blobs);
    const bm4 = new T.Matrix4(), bq = new T.Quaternion(), bsc = new T.Vector3(), bpo = new T.Vector3(), YAX = new T.Vector3(0, 1, 0);
    // x, z theo hệ Three; i: chỉ số của vệt đã có (để dời theo người, xe đang đi)
    function blob(x, z, sx, sz, yaw, i) {
      if (i == null) i = blobs.count++;
      bm4.compose(bpo.set(x, .014, z), bq.setFromAxisAngle(YAX, yaw || 0), bsc.set(sx, 1, sz)); blobs.setMatrixAt(i, bm4); blobs.instanceMatrix.needsUpdate = true;
      return i;
    }
    MAT.cord = new T.MeshBasicMaterial({ color: 0x060606 });
    const lampBulb = new T.MeshBasicMaterial({ color: SANG ? new T.Color(2.4, 1.8, 1.2) : new T.Color(7, 4.6, 2.4), toneMapped: false });
    const lamps = [];
    function lamp(x, y, z, top, c, k) {
      // ban ngày đèn quán vẫn bật nhưng yếu hẳn so với nắng; bóng đổ do mặt trời lo
      const s = new T.SpotLight(c, SANG ? k * .15 : k, 7.5, .98, .7, 2);
      s.position.set(X(x), y - .03, z); s.target.position.set(X(x), 0, z); scene.add(s, s.target);
      if (SHADOW && !SANG) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = .15; s.shadow.camera.far = 6; s.shadow.bias = -.0005; s.shadow.normalBias = .025; s.shadow.radius = 3; }
      const b = new T.SphereGeometry(.045, 12, 8); b.translate(X(x), y, z); B.add(b, lampBulb);
      B.add(boxG(x - .004, x + .004, y + .03, top, z - .004, z + .004), MAT.cord);
      lamps.push(s); return s;
    }
    // biển treo trên thanh sắt đung đưa nhẹ theo gió: dời gốc tấm biển lên mép trên để xoay quanh chỗ treo
    const swings = [];
    function swing(ms, x, y, z) { const pv = new T.Vector3(X(x), y, z); ms.forEach(m => { m.geometry.translate(-pv.x, -pv.y, -pv.z); m.position.copy(pv); }); swings.push({ ms, ph: rnd() * 6 }); }
    // quạt trần trong lòng quán: ty treo, bầu motor, ba cánh gỗ quay đều
    const fans = [];
    function fan(x, y, z) {
      const g = new T.Group(); g.position.set(X(x), y, z); world.add(g);
      const rod = new T.Mesh(new T.CylinderGeometry(.012, .012, .26, 6), MAT.metal); rod.position.y = .13; g.add(rod);
      const hub = new T.Mesh(new T.CylinderGeometry(.075, .06, .08, 14), MAT.metal); g.add(hub);
      const rot = new T.Group(); rot.position.y = -.05; g.add(rot);
      for (let k = 0; k < 3; k++) { const b = new T.Mesh(new T.BoxGeometry(.44, .012, .1), MAT.wood); b.position.set(Math.cos(k * 2.094) * .28, 0, Math.sin(k * 2.094) * .28); b.rotation.y = -k * 2.094; b.rotation.x = .12; rot.add(b); }
      fans.push(rot); return g;
    }

    /* ---------- bốn quán và gánh hủ tiếu ---------- */
    // biển hiệu: vẽ trên tấm atlas chung của hem360.js (drawAtlas), mỗi biển một ô
    const atlasTex = new T.CanvasTexture(canvas(4, 4, (g) => { g.fillStyle = '#222'; g.fillRect(0, 0, 4, 4); }));
    atlasTex.encoding = T.sRGBEncoding; atlasTex.anisotropy = 8;
    const signs = [];
    function sign(geo, k, base) {
      const m = new T.MeshStandardMaterial({ map: atlasTex, emissive: 0xffffff, emissiveMap: atlasTex, emissiveIntensity: base * EK, roughness: .55, envMapIntensity: .25 });
      const mesh = new T.Mesh(geo, m); world.add(mesh); signs.push({ m, k, base }); return mesh;
    }
    const dbl = (x0, x1, y0, y1, z, id, k, base) => [sign(zPlane(x0, x1, y0, y1, z - .006, -1, atlasUV(id)), k, base), sign(zPlane(x0, x1, y0, y1, z + .006, 1, atlasUV(id)), k, base)];
    // bánh mì: xe kính quét thật (đặt khi tải xong), biển treo trên nóc, thực đơn carton dán trước xe
    const cartAt = { x: -1.1, z: 5.94 };
    dbl(-1.66, -.54, 1.62, 2.06, 5.94, 0, 'banhmi', .15);
    B.add(boxG(-1.62, -1.58, 1.4, 1.64, 5.92, 5.96), MAT.steel); B.add(boxG(-.62, -.58, 1.4, 1.64, 5.92, 5.96), MAT.steel);
    // xe bánh mì đậu trước tiệm cắt tóc đã kéo cửa cuốn: kéo mái hiên bạt sọc của tiệm ra che cả xe lẫn cô bán và chỗ khách
    // đứng mua. Bạt căng thẳng trên hai tay đòn xếp bắt vào tường, gắn ngay dưới biển neon; mép ngoài có thanh nhôm và diềm
    // lượn sóng, vẫn cao hơn biển trên nóc xe. Đứng ở đầu hẻm nhìn vào vẫn thấy biển neon phía trên mái.
    const BM = { x0: -W, x1: -.45, z0: 4.6, z1: 7.7, yIn: 3.0, yOut: 2.4 };
    const bmY = x => BM.yOut + (BM.x1 - x) / (BM.x1 - BM.x0) * (BM.yIn - BM.yOut);
    lamp(-1.05, 2.34, 6.42, bmY(-1.05) - .01, 0xffd29a, 4.2);                 // bóng đèn treo dưới mái bạt, ngay trên đầu cô bán
    blob(X(-1.1), 5.94, 1.5, .95);                                                // bóng dưới gầm xe kính
    {
      const stripe = (h, scallop) => {
        const t = ctex(canvas(128, h, (g, w) => {
          const top = scallop ? h * .62 : h;                                                                 // diềm: mỗi sọc thả một vạt tròn
          ['#2f7a4a', '#e8e0cc'].forEach((c, k) => {
            g.fillStyle = c; g.fillRect(k * w / 2, 0, w / 2, top);
            if (scallop) { g.beginPath(); g.ellipse((k + .5) * w / 2, top - 1, w / 4 - 1, h - top, 0, 0, Math.PI); g.fill(); }
          });
          g.fillStyle = 'rgba(0,0,0,.1)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);            // thớ vải bạt
        }));
        t.wrapS = T.RepeatWrapping; return t;
      };
      const SW = .5;                                                                                                 // một cặp sọc xanh trắng rộng 50 cm
      const bat = new T.MeshStandardMaterial({ map: stripe(64), side: T.DoubleSide, roughness: .75, envMapIntensity: .25 });
      const g = new T.PlaneGeometry(1, 1, 4, 1), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + .5, v = p.getY(i) + .5, x = BM.x0 + u * (BM.x1 - BM.x0), z = BM.z0 + v * (BM.z1 - BM.z0);
        p.setXYZ(i, X(x), bmY(x), z); uv.setXY(i, v * (BM.z1 - BM.z0) / SW, u);
      }
      g.computeVertexNormals(); B.add(g, bat);
      // diềm bạt rủ ở mép ngoài, đáy lượn sóng
      const dm = new T.MeshStandardMaterial({ map: stripe(48, true), side: T.DoubleSide, alphaTest: .5, roughness: .75, envMapIntensity: .25 });
      const dg = new T.PlaneGeometry(BM.z1 - BM.z0, .2); dg.rotateY(Math.PI / 2); dg.translate(X(BM.x1 + .004), BM.yOut - .1, (BM.z0 + BM.z1) / 2);
      const duv = dg.attributes.uv; for (let i = 0; i < duv.count; i++) duv.setX(i, duv.getX(i) * (BM.z1 - BM.z0) / SW);
      B.add(dg, dm);
      { const c = new T.CylinderGeometry(.022, .022, BM.z1 - BM.z0 + .04, 10); c.rotateX(Math.PI / 2); c.translate(X(BM.x1), BM.yOut, (BM.z0 + BM.z1) / 2); B.add(c, MAT.steel); }   // thanh nhôm mép ngoài
      B.add(boxG(BM.x0 + .12, BM.x0, BM.yIn - .08, BM.yIn + .08, BM.z0 - .06, BM.z1 + .06), MAT.metal);                                                // hộp cuốn bạt trên tường
      [BM.z0 + .1, BM.z1 - .1].forEach(z => {                                                                                                         // tay đòn xếp
        const a = new T.Vector3(X(BM.x0 + .03), 2.66, z), b = new T.Vector3(X(BM.x1 + .03), BM.yOut - .03, z), len = a.distanceTo(b);
        const s = new T.CylinderGeometry(.016, .016, len, 6); s.rotateZ(Math.PI / 2);
        s.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), b.clone().sub(a).normalize()));
        s.translate((a.x + b.x) / 2, (a.y + b.y) / 2, z); B.add(s, MAT.steel);
      });
    }
    // gánh hủ tiếu (di chuyển): xe gỗ, nồi nước lèo, đèn dầu trên cần
    const ganh = new T.Group(); world.add(ganh);
    {
      const add = (g, m) => { const me = new T.Mesh(g, m); ganh.add(me); return me; };
      const bxl = (x0, x1, y0, y1, z0, z1, m) => { const g = new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate(X((x0 + x1) / 2) - X(.55), (y0 + y1) / 2, (z0 + z1) / 2); C3.uv(g, 1.2); return add(g, m); };
      bxl(.32, .78, .12, .3, -.38, .38, MAT.rust);
      bxl(.26, .84, .3, .88, -.46, .46, MAT.wood);
      const pot = new T.CylinderGeometry(.17, .16, .3, 20); pot.translate(X(.55) - X(.55), 1.03, -.1); add(pot, MAT.steel);
      const lid = new T.CylinderGeometry(.18, .18, .03, 20); lid.translate(0, 1.19, -.1); add(lid, MAT.steel);
      bxl(.53, .57, .88, 1.78, .3, .34, MAT.wood);
      const lan = new T.CylinderGeometry(.07, .07, .16, 10); lan.translate(X(.55) - X(.55), 1.86, .32);
      add(lan, new T.MeshBasicMaterial({ color: new T.Color(6, 3, .9) }));
      [-1, 1].forEach(sd => { const w = new T.TorusGeometry(.16, .035, 8, 18); w.rotateY(Math.PI / 2); w.translate(sd * .32, .16, 0); add(w, MAT.metal); });
      // tay cầm phía sau xe (phía nồi nước lèo): hai càng gỗ chìa ra, thanh ngang inox cho chú đẩy; đầu có đèn đi trước
      [-1, 1].forEach(sd => { const g = new T.BoxGeometry(.035, .035, .22); g.translate(sd * .24, .86, -.56); add(g, MAT.wood); });
      { const g = new T.CylinderGeometry(.018, .018, .54, 10); g.rotateZ(Math.PI / 2); g.translate(0, .87, -.66); add(g, MAT.steel); }
      [-1, 1].forEach(sd => {
        const g = zPlane(.29, .81, .40, .84, sd * .47, sd < 0 ? -1 : 1, atlasUV(1)); g.translate(-X(.55), 0, 0);
        const m = new T.MeshStandardMaterial({ map: atlasTex, emissive: 0xffffff, emissiveMap: atlasTex, emissiveIntensity: .15, roughness: .6, envMapIntensity: .2 });
        const me = new T.Mesh(g, m); ganh.add(me); signs.push({ m, k: 'hutieu', base: .15 });
      });
    }
    const ganhLight = new T.PointLight(0xff9d3c, SANG ? .5 : 2.2, 8, 2); ganhLight.position.set(0, 1.8, .32); ganh.add(ganhLight);
    // dù che mưa cắm ở đuôi xe (giữa xe và người đẩy) nên che được cả xe lẫn người; tám múi đỏ kem xen kẽ, đi theo xe khi quay đầu
    const DU = { z: -.5, r: 1.0, rim: 2.02, top: 2.46 };
    {
      const tex = ctex(canvas(512, 64, (g, w, h) => {
        for (let k = 0; k < 8; k++) {
          g.fillStyle = k % 2 ? '#e9dcc0' : '#b8322a'; g.fillRect(k * w / 8, 0, w / 8, h);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(k * w / 8, 0, 2, h);                     // nan dù
        }
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(255,255,255,.06)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }));
      const duM = new T.MeshStandardMaterial({ map: tex, side: T.DoubleSide, roughness: .55, envMapIntensity: .35 });
      const cg = new T.ConeGeometry(DU.r, DU.top - DU.rim, 8, 1, true); cg.translate(0, (DU.top + DU.rim) / 2, DU.z);
      const canopy = new T.Mesh(cg, duM); ganh.add(canopy);
      const pole = new T.CylinderGeometry(.015, .015, DU.top - .86, 8); pole.translate(0, (DU.top + .86) / 2, DU.z);
      ganh.add(new T.Mesh(pole, MAT.steel));
      const tip = new T.SphereGeometry(.03, 8, 6); tip.translate(0, DU.top + .02, DU.z); ganh.add(new T.Mesh(tip, MAT.metal));
    }
    // nước nhỏ giọt từ mép mái tôn quán cơm và vành dù: mỗi giọt một vạch ngắn rơi xuống rồi lặp lại
    const drips = [];
    function dripLine(parent, pts, colr) {
      const n = pts.length, pos = new Float32Array(n * 6), geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      const m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: colr, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }));
      m.frustumCulled = false; parent.add(m);
      drips.push({ m, geo, pos, pts, ph: pts.map(() => rnd()), sp: pts.map(() => 4.5 + rnd() * 2.5) });
    }
    dripLine(ganh, Array.from({ length: 16 }, (_, k) => { const a = (k + .5) / 16 * Math.PI * 2; return [Math.sin(a) * DU.r * .98, DU.rim - .01, DU.z + Math.cos(a) * DU.r * .98]; }), new T.Color(.55, .6, .7));
    // cơm tấm: bếp than, vỉ sườn, khói; biển treo trên thanh sắt, băng rôn trên tường, thực đơn carton
    B.add(caster(boxG(1.0, 1.56, 0, .78, 15.6, 16.4, .9)), MAT.rust); blob(X(1.28), 16.0, .9, 1.1);
    const coalTex = ctex(canvas(256, 256, (g, w) => {
      g.fillStyle = '#070403'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 80; i++) {
        const x = rnd() * w, y = rnd() * w, r = 9 + rnd() * 17, gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(255,${130 + rnd() * 80 | 0},50,${.55 + rnd() * .45})`); gr.addColorStop(.55, 'rgba(190,46,10,.5)'); gr.addColorStop(1, 'rgba(20,10,8,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        g.fillStyle = 'rgba(14,10,8,.85)'; g.beginPath(); g.arc(x + r * .25, y - r * .15, r * .55, 0, 7); g.fill();
      }
    }));
    const coals = new T.Mesh(boxG(1.04, 1.52, .78, .8, 15.64, 16.36), new T.MeshBasicMaterial({ map: coalTex, color: new T.Color(2, 1.1, .75) })); world.add(coals);
    for (let k = 0; k < 9; k++) B.add(boxG(1.02, 1.54, .83, .84, 15.66 + k * .085, 15.67 + k * .085), MAT.steel);
    // sườn nướng: miếng dẹt bo tròn, lớp mỡ ướp bóng màu cánh gián, hơi ửng đỏ từ than bên dưới
    const ribM = new T.MeshStandardMaterial({ color: col(.24, .085, .035), roughness: .3, envMapIntensity: .55, emissive: new T.Color(.3, .05, .01), emissiveIntensity: .35 });
    for (let k = 0; k < 4; k++) { const g = new T.CapsuleGeometry(.05, .11, 3, 10); g.rotateZ(Math.PI / 2); g.scale(1, .4, .95); g.rotateY((h11(k * 3.3) - .5) * .45); g.translate(X(1.19 + (k % 2) * .17), .862, 15.8 + k * .15); B.add(g, ribM); }
    B.add(boxG(.84, 1.79, 2.92, 2.97, 14.98, 15.02), MAT.metal);
    swing(dbl(.84, 1.78, 2.32, 2.92, 15.0, 2, 'comtam', .15), 1.31, 2.92, 15.0);
    sign(wallPlane(1, 14.1, 17.9, 2.95, 3.33, .012, atlasUV(4)), 'comtam', .15);
    sign(wallPlane(1, 13.3, 13.95, 1.2, 1.78, .012, atlasUV(9)), 'comtam', .1);
    // bàn inox trước quán cơm: dĩa cơm tấm quét thật đặt lên khi tải xong
    B.add(caster(boxG(.95, 1.6, .72, .76, 16.8, 17.7)), MAT.steel);
    [[.98, 16.83], [1.57, 16.83], [.98, 17.67], [1.57, 17.67]].forEach(([x, z]) => B.add(caster(boxG(x - .015, x + .015, 0, .72, z - .015, z + .015)), MAT.steel));
    blob(X(1.28), 17.25, .95, 1.15);
    // mái tôn che mưa cho cả bếp than, bàn và khách: vươn từ tường ra tới mép hẻm (x 0,88), đỡ bằng giá sắt chéo bắt vào
    // tường (không dựng cột giữa hẻm cho gánh hủ tiếu, người xem đi qua); sóng tôn dựng bằng lưới thật, mép ngoài có máng xối
    const AW = { x0: .88, x1: W, z0: 14.2, z1: 18.8, yIn: 3.42, yOut: 2.98 };
    const awY = x => AW.yOut + (x - AW.x0) / (AW.x1 - AW.x0) * (AW.yIn - AW.yOut);
    lamp(1.22, 2.78, 16.95, awY(1.22) - .01, 0xffc58a, 5);                     // bóng đèn treo dưới mái tôn, giữa bếp than và bàn
    MAT.tonMai = P('ton', 0xa7b0b5, { rough: true, metalness: .45, env: .45 });
    MAT.tonMai.side = T.DoubleSide;
    {
      const nx = 8, nz = 92, g = new T.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + .5, v = p.getY(i) + .5, x = AW.x0 + u * (AW.x1 - AW.x0), z = AW.z0 + v * (AW.z1 - AW.z0);
        p.setXYZ(i, X(x), awY(x) + .02 * Math.sin(z * Math.PI * 2 / .2), z);   // sóng tôn chạy dọc theo chiều dốc
        uv.setXY(i, u * (AW.x1 - AW.x0) * 1.2, v * (AW.z1 - AW.z0) * 1.2);
      }
      g.computeVertexNormals(); B.add(g, MAT.tonMai);
      B.add(boxG(AW.x0 - .06, AW.x0 + .01, AW.yOut - .06, AW.yOut + .02, AW.z0, AW.z1), MAT.rust);           // máng xối
      [AW.z0 + .15, (AW.z0 + AW.z1) / 2, AW.z1 - .15].forEach(z => {                                           // giá sắt chéo
        const a = new T.Vector3(X(W - .02), 2.45, z), b = new T.Vector3(X(AW.x0 + .1), AW.yOut - .02, z), len = a.distanceTo(b);
        const s = new T.CylinderGeometry(.018, .018, len, 6); s.rotateZ(Math.PI / 2);
        const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), b.clone().sub(a).normalize());
        s.applyQuaternion(q); s.translate((a.x + b.x) / 2, (a.y + b.y) / 2, z); B.add(s, MAT.metal);
      });
    }
    dripLine(world, Array.from({ length: 26 }, (_, k) => [X(AW.x0 - .03), AW.yOut - .04, AW.z0 + .1 + k * (AW.z1 - AW.z0 - .2) / 25]), new T.Color(.6, .66, .78));
    dripLine(world, Array.from({ length: 16 }, (_, k) => [X(BM.x1 + .02), BM.yOut - .2, BM.z0 + .12 + k * (BM.z1 - BM.z0 - .24) / 15]), new T.Color(.6, .66, .78));   // mép diềm mái bạt bánh mì
    // ghế nhựa đỏ (loại cao, hợp với bàn inox) cho khách ngồi chờ cơm ở đầu bàn
    { const g = new T.CylinderGeometry(.13, .18, .46, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(X(1.28), .23, 18.12); B.add(caster(g), MAT.stool);
      const t = new T.CylinderGeometry(.16, .16, .04, 18); t.translate(X(1.28), .48, 18.12); B.add(caster(t), MAT.stool); }
    // cà phê: bạt xanh căng nghiêng, ghế nhựa đỏ, bàn thấp, ly cà phê sữa đá
    let tarpFx = null;
    {
      const tc = canvas(256, 256, (g, w, h) => { g.fillStyle = '#1f57b8'; g.fillRect(0, 0, w, h); for (let k = 0; k < w; k += 4) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(k, 0, 1, h); g.fillRect(0, k, w, 1); } g.setLineDash([10, 8]); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); });
      MAT.tarp = new T.MeshStandardMaterial({ map: ctex(tc), side: T.DoubleSide, roughness: .65, envMapIntensity: .3 });
      const g = new T.PlaneGeometry(1.05, 5.8, 6, 20), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 1.05 + .5, v = p.getY(i) / 5.8 + .5; const xs = -W + u * 1.05; const sagv = .09 * Math.sin(u * Math.PI) * (.6 + .4 * Math.sin(v * Math.PI * 3)); p.setXYZ(i, X(xs), 1.979 - .4286 * xs - sagv, 23.6 + v * 5.8); }
      g.computeVertexNormals();
      world.add(new T.Mesh(g, MAT.tarp));
      tarpFx = { g, base: g.attributes.position.array.slice() };                   // bạt phập phồng theo gió, mép ngoài động nhiều hơn
      [[-.78, 23.62], [-.78, 29.38]].forEach(([x, z]) => B.add(boxG(x - .02, x + .02, 0, 2.32, z - .02, z + .02), MAT.rust));
      const stool = (x, z) => {
        const g = new T.CylinderGeometry(.13, .17, .38, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(X(x), .19, z); B.add(caster(g), MAT.stool);
        const t = new T.CylinderGeometry(.155, .155, .04, 18); t.translate(X(x), .4, z); B.add(caster(t), MAT.stool);
        blob(X(x), z, .46, .46);
      };
      [[-1.48, 24.45], [-1.48, 25.40], [-1.48, 26.35], [-.95, 24.9], [-1.0, 27.3]].forEach(([x, z]) => stool(x, z));
      B.add(caster(boxG(-1.6, -1.06, .46, .5, 27.7, 28.24)), new T.MeshStandardMaterial({ color: 0x3d63a8, roughness: .5, envMapIntensity: .3 }));
      [[-1.57, 27.73], [-1.09, 27.73], [-1.57, 28.21], [-1.09, 28.21]].forEach(([x, z]) => B.add(caster(boxG(x - .015, x + .015, 0, .46, z - .015, z + .015)), MAT.metal));
      blob(X(-1.33), 27.97, .8, .8);
      swing(dbl(-1.79, -.74, 1.86, 2.31, 23.58, 3, 'caphe', .15), -1.265, 2.31, 23.58);
      lamp(-1.25, 2.22, 26.2, 2.42, 0xffb070, 4.5);                               // bóng đèn treo dưới bạt quán cà phê
      sign(wallPlane(-1, 22.7, 23.4, 1.1, 1.65, .012, atlasUV(10)), 'caphe', .1);
      // ly cà phê sữa đá trên bàn
      const glassM = new T.MeshPhysicalMaterial({ color: 0xeef7fb, transparent: true, opacity: .16, roughness: .04, clearcoat: .4, envMapIntensity: .6, depthWrite: false });
      MAT.glassCup = glassM;
      const coffee = new T.MeshStandardMaterial({ color: col(.42, .24, .12), roughness: .15, envMapIntensity: .4 });
      [[-1.42, 27.85], [-1.24, 28.05]].forEach(([x, z]) => {
        const c = new T.CylinderGeometry(.034, .03, .1, 14); c.translate(X(x), .55, z); B.add(c, coffee);
        const gl = new T.Mesh(new T.CylinderGeometry(.04, .034, .14, 16, 1, true), glassM); gl.position.set(X(x), .57, z); gl.renderOrder = 2; world.add(gl);
      });
    }
    // quạt trần trong lòng quán cơm, quán cà phê
    fan(W + .45, 2.56, 15.2); fan(W + .45, 2.56, 16.95); fan(-W - .45, 2.56, 25.0); fan(-W - .45, 2.56, 27.7);
    // sign trên tường: số nhà, tạp hóa, hớt tóc
    sign(wallPlane(-1, .05, .55, 2.28, 2.48, .012, atlasUV(5)), null, .3);
    sign(wallPlane(1, 7.6, 9.0, 2.42, 2.9, .012, atlasUV(6)), null, .45);
    sign(wallPlane(-1, 17.6, 18.6, 2.3, 2.8, .012, atlasUV(7)), null, .35);
    // đèn ống huỳnh quang trên hai khung cửa
    [[-1.76, 2.445, 12.7], [1.76, 2.425, 20.0]].forEach(([x, y, z]) => { const g = new T.CylinderGeometry(.018, .018, .8, 8); g.rotateX(Math.PI / 2); g.translate(X(x), y, z); B.add(g, MAT.tube); });
    // chậu cây trước cửa: tán lá vẽ bằng ảnh có độ trong (lá to, gân lá, nhiều sắc xanh), cắm chéo nhiều tấm như bụi cây thật
    const leafTex = ctex(canvas(256, 256, (g, w) => {
      for (let k = 0; k < 46; k++) {
        const a = -Math.PI / 2 + (rnd() - .5) * 2.4, len = 50 + rnd() * 70, x0 = w / 2 + (rnd() - .5) * 30, y0 = w - 6;
        const x = x0 + Math.cos(a) * len * .9, y = y0 + Math.sin(a) * len * 1.25, ww = 12 + rnd() * 14;
        g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2);
        const gr = g.createLinearGradient(-ww, 0, ww, 0); const c = [[46, 96, 38], [62, 120, 44], [34, 78, 30], [80, 132, 52]][Math.floor(rnd() * 4)];
        gr.addColorStop(0, `rgb(${c[0] * .7 | 0},${c[1] * .7 | 0},${c[2] * .7 | 0})`); gr.addColorStop(.5, `rgb(${c})`); gr.addColorStop(1, `rgb(${c[0] * .8 | 0},${c[1] * .8 | 0},${c[2] * .8 | 0})`);
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, ww, len * .42, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(210,235,170,.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -len * .4); g.lineTo(0, len * .4); g.stroke();
        g.restore();
        g.strokeStyle = 'rgba(40,70,30,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0, (y0 + y) / 2, x, y); g.stroke();
      }
    }));
    MAT.leafCard = new T.MeshStandardMaterial({ map: leafTex, alphaTest: .45, side: T.DoubleSide, roughness: .55, envMapIntensity: .3 });
    [[-1.5, 3.3], [1.5, 10.1], [-1.5, 15.4], [1.52, 21.9]].forEach(([x, z], i) => {
      const p = new T.CylinderGeometry(.17, .12, .34, 16); p.translate(X(x), .17, z); B.add(p, MAT.pot);
      const r = new T.TorusGeometry(.17, .022, 6, 18); r.rotateX(Math.PI / 2); r.translate(X(x), .34, z); B.add(r, MAT.pot);
      for (let k = 0; k < 4; k++) {
        const sz = .78 - k * .08, g = new T.PlaneGeometry(sz, sz * 1.05); g.translate(0, sz * .5, 0);
        g.rotateY(k * Math.PI / 4 + h11(i * 3 + k) * .4); g.translate(X(x), .3, z); B.add(g, MAT.leafCard);
      }
    });

    /* ---------- trời: buổi sáng có nắng và mây trắng (bản đêm: trời thẫm, mây ửng đèn thành phố) ---------- */
    const sky = new T.Mesh(new T.SphereGeometry(160, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.uTime, uSun: { value: new T.Vector3(.25, .72, .6).normalize() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 vD; uniform float uTime; uniform vec3 uSun;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
` + (SANG ? `void main(){ float y = max(vD.y, 0.);
  // trời sáng sớm: chân trời ngả vàng sữa, lên cao xanh dần, quầng nắng quanh mặt trời, mây trắng trôi chậm
  vec3 c = mix(vec3(1.25, 1.12, .9), vec3(.34, .56, .98), smoothstep(0., .55, y));
  float sd = max(dot(vD, uSun), 0.);
  c += vec3(.9, .7, .42) * pow(sd, 6.) + vec3(3., 2.6, 1.9) * pow(sd, 220.);
  vec2 cp = vD.xz / (vD.y + .2) * .75 + vec2(uTime * .01, uTime * .004);
  float cl = smoothstep(.45, .8, n(cp * 2.) * .6 + n(cp * 4.3) * .4);
  c = mix(c, vec3(1.35, 1.32, 1.25) * (.85 + .15 * y), cl * smoothstep(.02, .3, y) * .8);
  gl_FragColor = vec4(c, 1.); }` : `void main(){ float y = max(vD.y, 0.);
  vec3 c = mix(vec3(.06, .034, .02), vec3(.006, .009, .026), smoothstep(0., .6, y));
  vec2 cp = vD.xz / (vD.y + .2) * .75 + vec2(uTime * .01, uTime * .004);
  float cl = smoothstep(.42, .82, n(cp * 2.) * .6 + n(cp * 4.3) * .4);
  c = mix(c, mix(vec3(.08, .046, .03), vec3(.03, .026, .034), smoothstep(.1, .7, y)), cl * smoothstep(0., .3, y) * .85);
  gl_FragColor = vec4(c, 1.); }`)
    }));
    sky.renderOrder = -10; scene.add(sky);

    /* ---------- mưa, khói, hơi nước ---------- */
    const rain = (() => {
      if (reduced) return null;
      const n = coarse ? 700 : 1500, pos = new Float32Array(n * 6), sp = new Float32Array(n);
      const colr = new Float32Array(n * 8);
      for (let i = 0; i < n; i++) {
        const x = (rnd() - .5) * 9, y = rnd() * 8, z = (rnd() - .5) * 14, l = .16 + rnd() * .22; pos.set([x, y, z, x + .02, y - l, z + .01], i * 6); sp[i] = 8 + rnd() * 4;
        // đuôi trong suốt, đầu giọt sáng; giọt ở gần mắt mờ hơn để khỏi thành vạch trắng che cảnh
        const b = .35 + rnd() * .65;
        colr.set([.62, .68, .82, 0, .7 * b, .76 * b, .9 * b, b], i * 8);
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(colr, 4));
      const m = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .34, blending: T.AdditiveBlending, depthWrite: false }));
      m.frustumCulled = false; scene.add(m); return { m, geo, pos, sp, n };
    })();
    const puffTex = ctex(canvas(64, 64, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(.6, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }));
    const puffs = [];
    function emitter(at, color, n, rise, spread, size, op, follow) {
      for (let i = 0; i < n; i++) {
        const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color, transparent: true, opacity: 0, depthWrite: false }));
        scene.add(s); puffs.push({ s, at, t: i / n, rise, spread, size, op, follow, dx: rnd() - .5, dz: rnd() - .5 });
      }
    }
    emitter(new T.Vector3(X(1.28), .9, 16.0), new T.Color(.5, .42, .36), 16, 2.8, .5, 1.0, .3);
    emitter(new T.Vector3(0, 1.2, -.1), new T.Color(.7, .7, .7), 8, 1.2, .2, .55, .22, ganh);

    /* ---------- ánh sáng ---------- */
    scene.add(SANG ? new T.HemisphereLight(col(.8, .88, 1.), col(.6, .5, .38), 1.25) : new T.HemisphereLight(col(.28, .34, .55), col(.12, .08, .05), .35));
    // ban ngày: đèn trong quán, đèn tuýp vẫn bật nhưng chỉ còn chút ấm dưới mái (DK)
    const DK = SANG ? .25 : 1;
    const L = (c, i, d, x, y, z) => { const l = new T.PointLight(c, i * DK, d, 2); l.position.set(X(x), y, z); scene.add(l); return l; };
    // mặt trời sớm chiếu xiên từ phía tường trái: một bên tường bắt nắng, nửa mặt đường còn trong bóng nhà
    const SUND = new T.Vector3(.25, .72, .6);
    // nắng vừa đủ ấm: mạnh quá thì áo trắng, mặt người cháy sáng; tỉ lệ nắng / ánh trời gần với buổi sáng thật trong hẻm hẹp
    const sun = SANG ? new T.DirectionalLight(0xffd9a8, 20) : null;
    if (sun) {
      const dir = SUND.clone().normalize(); sky.material.uniforms.uSun.value.copy(dir);
      sun.target.position.set(0, 0, 17); sun.position.copy(sun.target.position).addScaledVector(dir, 40);
      scene.add(sun, sun.target);
      if (SHADOW) {
        sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
        const sc = sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 16; sc.bottom = -16; sc.near = 4; sc.far = 80;
        sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 2;
      }
    }
    const spanL = [];
    for (let i = 0; i < 10; i += 2) {
      const [a] = o.spanEnds(i), [, b] = o.spanEnds(i + 1);
      spanL.push({ l: L(0xffb060, 0, 12, 0, 2.95, (a[2] + b[2]) / 2), i });
    }
    L(0xbfdcff, 2.4, 8, -1.5, 2.3, 12.7); L(0xbfdcff, 2.4, 8, 1.5, 2.28, 20.0);
    const grillL = L(0xff5a1a, 3, 8, 1.28, 1.1, 16.0);
    L(0xffa04a, 1.6, 9, -1.3, 2.1, 26.5);
    const cartL = L(0xffc27a, 1.2, 5, -1.1, 1.3, 5.6);
    if (!SANG) L(0xff9a50, 90, 45, 0, 6, -9);
    L(0xff9a40, 3, 10, .9, 3.1, 35.6);
    L(0xffb070, 2, 6, 2.4, 1.6, 16.0); L(0xffb070, 1.6, 6, -2.4, 1.6, 26.4);
    // đèn đường lớn
    const lampM = new T.MeshBasicMaterial({ color: SANG ? new T.Color(.55, .55, .52) : new T.Color(9, 5, 1.6) });
    for (const x of [-9, 6]) {
      B.add(boxG(x - .06, x + .06, 0, 6.5, -12.5, -12.38), MAT.metal);
      const g = new T.SphereGeometry(.16, 10, 8); g.translate(X(x), 6.5, -12.1); B.add(g, lampM);
    }

    /* ---------- không khí đêm (canh3d.js · fx): neon, nón sáng, vũng sáng, sương, xe chạy ngoài đường ----------
       Toàn là hình cộng sáng không ghi chiều sâu, không thêm đèn thật: đẹp lên nhiều mà máy gần như không nặng thêm.
       Lượt vẽ phản chiếu của mặt đường ướt vẽ lại cả những thứ này, nên neon và đèn pha in bóng xuống vũng nước. */
    const FXo = C3.fx;
    const flat = (sx, sz, x, z, y) => { const g = new T.PlaneGeometry(sx, sz); g.rotateX(-Math.PI / 2); g.translate(X(x), y == null ? .016 : y, z); return g; };
    const neons = [];
    // biển neon: chữ ống màu trên tấm nền tối, khung sắt; hắt màu lên tường phía sau và xuống mặt đường
    function neon(o) {
      const tex = FXo.neon(o.lines, { color: o.color, w: o.tw, h: o.th, size: o.size });
      tex.encoding = T.sRGBEncoding; tex.anisotropy = 4;
      if (SANG) { o.k *= .16; o.glows = []; o.light = null; }
      const m = new T.MeshBasicMaterial({ map: tex, color: new T.Color(o.k, o.k, o.k), toneMapped: false });
      o.faces.forEach(g => world.add(new T.Mesh(g, m)));
      const glows = (o.glows || []).map(([g, kk]) => { const gm = FXo.glowMat(o.color, kk); world.add(new T.Mesh(g, gm)); return gm; });
      // một đèn điểm cùng màu cạnh biển: tường, mái bạt, cửa cuốn, người đứng gần ửng màu neon (không đổ bóng)
      const l = o.light ? L(new T.Color(o.color), o.light[3], o.light[4], o.light[0], o.light[1], o.light[2]) : null;
      neons.push({ m, k: o.k, flick: !!o.flick, ph: rnd() * 10, glows, l, lk: o.light ? o.light[3] : 0 });
    }
    // nhà nghỉ: biển dọc chìa ra từ tường phải, xanh ngọc
    neon({ lines: ['NHÀ', 'NGHỈ'], color: '#3dffc0', tw: 256, th: 720, k: 2.3, light: [W - .55, 4.3, 9.3, 1.5, 4.5],
      faces: [zPlane(W - .72, W - .08, 3.5, 5.3, 9.265, -1), zPlane(W - .72, W - .08, 3.5, 5.3, 9.335, 1)],
      glows: [[wallPlane(1, 8.2, 10.4, 3.0, 5.8, .02), .35], [flat(2.4, 2.6, W - .5, 9.3), .2]] });
    B.add(boxG(W - .75, W - .05, 3.46, 5.34, 9.27, 9.33), MAT.metal);
    [3.7, 5.1].forEach(y => B.add(boxG(W - .08, W, y, y + .04, 9.28, 9.32), MAT.metal));
    // tiệm hớt tóc: neon hồng nằm ngang trên tường trái
    neon({ lines: ['CẮT TÓC · GỘI ĐẦU'], color: '#ff4fa3', tw: 1024, th: 224, k: 2.1, light: [-1.3, 3.25, 6.1, 1.7, 4.5],
      faces: [wallPlane(-1, 4.9, 7.3, 3.3, 3.82, .035)],
      glows: [[wallPlane(-1, 4.3, 7.9, 2.6, 4.6, .02), .38], [flat(2.6, 3.4, -W + .7, 6.1), .16]] });
    B.add(wallPlane(-1, 4.85, 7.35, 3.26, 3.86, .03), MAT.metal);
    // karaoke cuối hẻm: biển dọc tím, có một bóng chập chờn
    neon({ lines: ['K', 'A', 'R', 'A', 'O', 'K', 'E'], color: '#b45cff', tw: 192, th: 900, k: 2.4, flick: true, light: [W - .5, 4.4, 29.0, 1.7, 4.5],
      faces: [zPlane(W - .62, W - .1, 3.2, 5.6, 28.965, -1), zPlane(W - .62, W - .1, 3.2, 5.6, 29.035, 1)],
      glows: [[wallPlane(1, 27.8, 30.2, 2.8, 6.0, .02), .4], [flat(2.2, 2.8, W - .5, 29.0), .2]] });
    B.add(boxG(W - .65, W - .07, 3.16, 5.64, 28.97, 29.03), MAT.metal);
    // bên kia đường lớn, nhìn từ đầu hẻm ra: quán phở 24 giờ
    neon({ lines: ['PHỞ BÒ 24H'], color: '#ff4a2e', tw: 1024, th: 256, k: 2.2,
      faces: [zPlane(-6.6, -.6, 3.1, 4.6, -13.97, 1)],
      glows: [[zPlane(-7, 0, 2.4, 5.2, -13.95, 1), .3]] });
    B.add(zPlane(-6.68, -.52, 3.04, 4.66, -13.98, 1), MAT.metal);
    if (!SANG) { const gm = FXo.glowMat('#ff5a3a', .22); world.add(new T.Mesh(flat(7, 4.5, -3.5, -11.6), gm)); neons[neons.length - 1].glows.push(gm); }

    // nón sáng dưới mỗi cặp nhịp dây đèn (bật theo dây đèn), dưới hai đèn tuýp, dưới đèn quán cà phê; vũng sáng dưới chân
    const cones = [];
    if (!SANG) spanL.forEach(s => {
      const p = s.l.position, m = FXo.coneMat(0xffb060, 0);
      const me = new T.Mesh(FXo.coneGeo(1.55, 3.15), m); me.position.set(p.x, p.y + .38, p.z); me.scale.set(1, 1, 1.6); world.add(me);
      const pm = FXo.glowMat(0xffa850, .3); pm.opacity = 0; world.add(new T.Mesh(flat(3.2, 5.2, X(p.x), p.z), pm));
      cones.push({ m, pm, i: s.i });
    });
    if (!SANG) [[-1.76, 2.43, 12.7, 0xcfe4ff], [1.76, 2.41, 20.0, 0xcfe4ff], [-1.3, 2.1, 26.5, 0xffb070]].forEach(([x, y, z, c]) => {
      const me = new T.Mesh(FXo.coneGeo(.95, y - .05), FXo.coneMat(c, .16)); me.position.set(X(x * .97), y, z); me.scale.set(1, 1, 1.4); world.add(me);
      world.add(new T.Mesh(flat(2.2, 2.8, x * .8, z), FXo.glowMat(c, .22)));
    });
    // ánh trong quán hắt ra mặt đường trước cửa
    if (!SANG) [[1.6, 16.0, 0xffa050], [-1.6, 26.4, 0xffa050], [-1.1, 6.6, 0xffc27a]].forEach(([x, z, c]) => world.add(new T.Mesh(flat(2.6, 3.2, x, z), FXo.glowMat(c, .24))));
    // sương mỏng dọc hẻm: các lớp xa dần cho chiều sâu, ấm lên dưới ánh đèn
    // sương mỏng dọc hẻm; buổi sáng là hơi sương trắng ngà bắt nắng
    const hazes = SANG ? [FXo.hazeMat(0xfff2dc, .035), FXo.hazeMat(0xfff4e4, .05)] : [FXo.hazeMat(0xffb478, .085), FXo.hazeMat(0xff9a5a, .07)];
    for (let z = 2.5; z < 35; z += 5.2) { const g = new T.PlaneGeometry(2 * W, 6.8); g.translate(0, 3.4, z); world.add(new T.Mesh(g, hazes[0])); }
    { const g = new T.PlaneGeometry(46, 10); g.translate(0, 5, -8.5); world.add(new T.Mesh(g, hazes[1])); }
    // xe máy chạy ngang đường lớn: đèn pha sáng chói, vệt đèn quét trên mặt đường ướt, đèn hậu đỏ
    const bikeBody = new T.MeshStandardMaterial({ color: 0x0b0c0e, roughness: .5, metalness: .4, envMapIntensity: .4 });
    const bikes = [0, 1].map(i => {
      const g = new T.Group(); g.visible = false; scene.add(g);
      const body = new T.Mesh(new T.BoxGeometry(1.7, .55, .32), bikeBody); body.position.y = .55; g.add(body);
      // người lái: buổi sáng mặc áo sơ mi đi làm, bản đêm mặc áo mưa sẫm; đội mũ bảo hiểm
      const rider = new T.Group(); rider.position.set(-.12, 0, 0); g.add(rider);
      const coat = SANG ? new T.MeshStandardMaterial({ color: i ? 0x5b86c0 : 0xd8d2c4, roughness: .85, metalness: 0, envMapIntensity: .2 })
        : new T.MeshStandardMaterial({ color: i ? 0x1d2a3a : 0x2a1f1a, roughness: .35, metalness: 0, envMapIntensity: .6 });
      const torso = new T.Mesh(new T.CapsuleGeometry(.19, .42, 4, 10), coat); torso.position.set(-.05, 1.18, 0); torso.rotation.z = -.18; rider.add(torso);
      const helmet = new T.Mesh(new T.SphereGeometry(.15, 14, 10), new T.MeshStandardMaterial({ color: i ? 0xd8322a : 0xf2efe8, roughness: .25, envMapIntensity: .8 })); helmet.position.set(.06, 1.62, 0); rider.add(helmet);
      [-1, 1].forEach(sd => { const leg = new T.Mesh(new T.CapsuleGeometry(.08, .38, 3, 8), coat); leg.position.set(.12, .72, sd * .13); leg.rotation.z = 1.2; rider.add(leg); });
      const head = new T.Sprite(new T.SpriteMaterial({ map: FXo.soft(), color: new T.Color(14, 12, 9), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      head.scale.set(.9, .9, 1); head.position.set(.9, .85, 0); g.add(head);
      const tail = new T.Sprite(new T.SpriteMaterial({ map: FXo.soft(), color: new T.Color(5, .3, .15), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      tail.scale.set(.4, .4, 1); tail.position.set(-.9, .78, 0); g.add(tail);
      const beam = new T.Mesh(new T.PlaneGeometry(5, 2.4).rotateX(-Math.PI / 2), FXo.glowMat('#fff0d6', .5)); beam.position.set(3.4, .018, 0); g.add(beam);
      return { g, body, rider, x: 0, v: 0, dir: i ? -1 : 1, lane: i ? -10.2 : -5.4, wait: reduced ? 1e9 : 2.5 + i * 4.5 };
    });

    B.flush(world);
    // bản sao vô hình của ghế, bàn, bếp than: chỉ để đổ bóng (gộp một khối, không tô màu, không ghi chiều sâu)
    if (SHADOW && casters.length) {
      const g = T.BufferGeometryUtils.mergeBufferGeometries(casters.map(c => { const n = c.index ? c.toNonIndexed() : c; Object.keys(n.attributes).forEach(a => { if (a !== 'position') n.deleteAttribute(a); }); return n; }), false);
      if (g) { const m = new T.Mesh(g, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); m.castShadow = true; m.matrixAutoUpdate = false; m.name = 'bong-ghe-ban'; world.add(m); }
    }
    if (SHADOW) world.traverse(o => { if (o.isMesh && o.material && !o.material.isMeshBasicMaterial && !o.material.isShaderMaterial) o.receiveShadow = true; });
    if (SHADOW && SANG) world.traverse(o => { if (o.isMesh && o.name !== 'ground' && o.material && o.material.isMeshStandardMaterial) o.castShadow = true; });
    world.updateMatrixWorld(true);

    /* ---------- renderer ---------- */
    const renderer = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.physicallyCorrectLights = true;
    renderer.setClearColor(0x000000, 1);
    const camera = new T.PerspectiveCamera(60, 1, .05, 220);
    camera.layers.enable(1); camera.layers.enable(3);                            // lớp 3: bóng mềm dưới chân (không vẽ vào ảnh phản chiếu)
    if (SHADOW) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; }
    const post = C3.post(renderer, scene, camera, { bloom: SANG ? [.3, .4, 2.4] : [.62, .42, 1.0], ao: [1.1, .9, 3.4], aoHalf: true, tilt: false, msaa: !coarse, lift: SANG ? 0x0c1a16 : 0x050608, expo: SANG ? 1.0 : 1.15 });
    if (!post) { renderer.dispose(); return null; }
    post.fin.uVig.value = SANG ? .3 : .6; post.fin.uGrain.value = .035; post.fin.uCA.value = .004;
    if (SANG) post.fin.uSat.value = 1.12; // nắng sớm: màu da, áo, biển tươi hơn, đỡ bạc
    // ảnh môi trường chụp ngay trong hẻm cho kim loại, tôn, kính: nồi nhôm, xe, cửa cuốn, mái tôn phản chiếu đúng dây đèn, neon,
    // biển quán quanh chỗ đứng. Chụp sáu mặt, mỗi khung hình một mặt, chỉ khi đi xa chỗ chụp cũ, khi đèn dây bật hay biển quán sáng
    // (ảnh sáu mặt đọc về rồi ghép thành ảnh toàn cảnh 2:1 bằng JS: đường đổi thẳng từ ảnh sáu mặt của Three r147 trên máy thử
    // cho kim loại màu đen đặc, đường ảnh toàn cảnh thì đúng như ảnh môi trường HDRI đang dùng)
    const PN = 96, EW = 256, EH = 128;
    const probe = coarse ? null : { rt: new T.WebGLCubeRenderTarget(PN, { type: T.HalfFloatType }), pm: new T.PMREMGenerator(renderer), face: -1, at: new T.Vector3(1e9, 0, 0), key: '', t0: -99, out: null, mats: new Set(),
      buf: [0, 1, 2, 3, 4, 5].map(() => new Uint16Array(PN * PN * 4)), eq: new T.DataTexture(new Float32Array(EW * EH * 4), EW, EH, T.RGBAFormat, T.FloatType) };
    if (probe) {
      probe.cc = new T.CubeCamera(.1, 45, probe.rt); probe.pm.compileEquirectangularShader();
      probe.eq.mapping = T.EquirectangularReflectionMapping; probe.eq.minFilter = probe.eq.magFilter = T.LinearFilter;
      // bảng đổi số thực 16 bit sang số thường
      probe.h2f = new Float32Array(65536).map((_, h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * Math.pow(2, -14) * f / 1024 : e === 31 ? 0 : s * Math.pow(2, e - 15) * (1 + f / 1024); });
    }
    // hướng nhìn, hướng lên, hướng phải của sáu máy quay trong CubeCamera (px, nx, py, ny, pz, nz)
    const CF = [[[1, 0, 0], [0, -1, 0], [0, 0, -1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [1, 0, 0]], [[0, 0, -1], [0, -1, 0], [-1, 0, 0]]];
    function probeEquirect() {
      const out = probe.eq.image.data, h2f = probe.h2f;
      for (let j = 0; j < EH; j++) {
        const lat = ((j + .5) / EH - .5) * Math.PI, cy = Math.sin(lat), cl = Math.cos(lat);
        for (let i = 0; i < EW; i++) {
          const lon = ((i + .5) / EW - .5) * Math.PI * 2, dx = cl * Math.cos(lon), dz = cl * Math.sin(lon), ax = Math.abs(dx), ay = Math.abs(cy), az = Math.abs(dz);
          const fi = ax >= ay && ax >= az ? (dx > 0 ? 0 : 1) : ay >= az ? (cy > 0 ? 2 : 3) : (dz > 0 ? 4 : 5);
          const [f, u, r] = CF[fi], df = dx * f[0] + cy * f[1] + dz * f[2];
          const sx = (dx * r[0] + cy * r[1] + dz * r[2]) / df, sy = (dx * u[0] + cy * u[1] + dz * u[2]) / df;
          const col = Math.min(PN - 1, Math.max(0, Math.floor((sx + 1) * .5 * PN))), row = Math.min(PN - 1, Math.max(0, Math.floor((sy + 1) * .5 * PN)));
          const b = probe.buf[fi], k = (row * PN + col) * 4, o = (j * EW + i) * 4;
          out[o] = h2f[b[k]]; out[o + 1] = h2f[b[k + 1]]; out[o + 2] = h2f[b[k + 2]]; out[o + 3] = 1;
        }
      }
      probe.eq.needsUpdate = true;
    }
    const probeUse = m => { if (!probe || !m || !m.isMeshStandardMaterial) return; probe.mats.add(m); if (probe.out) { m.envMap = probe.out.texture; m.needsUpdate = true; } };
    [MAT.steel, MAT.metal, MAT.shutter, MAT.tonMai, MAT.rust, MAT.glassCup, bikeBody].forEach(probeUse);

    /* ---------- mô hình quét thật: tải song song, cái nào xong thì đặt ---------- */
    const envP = C3.env(renderer, SANG ? 'sang' : 'dem').then(t => { if (t) scene.environment = t; });
    const placed = [];
    // hướng đầu xe của từng mô hình sau khi canh trục (alignX): 0 nếu đầu xe quay về +x, π nếu quay về −x
    const BIKE_Y = 0, VESPA_Y = 0, MEO_Y = 0;
    const put = (name, size, by, fn, parent) => C3.get(name, size, by, false).then(m => {
      m.traverse(x => { if (x.isMesh) x.material.envMapIntensity = .35; });
      fn(m); (parent || world).add(m); m.updateMatrixWorld(true); placed.push(name); dimEnv(m);
      m.traverse(x => { if (!x.isMesh) return; if (SHADOW && !x.material.transparent && x.layers.mask === 1) x.castShadow = true; if (/xebanhmi|vespa|xecub|hutieu/.test(name)) probeUse(x.material); });
    }).catch(e => console.warn('hem360-3d:', name, e && e.message));
    /* ban ngày: ảnh môi trường là phố mở giữa trời, sáng hơn hẳn trong lòng hẻm hẹp có mái che; để nguyên thì người và đồ vật
       sáng đều như phát sáng, mặt phẳng lì. Giảm phần ánh trời hắt lên người, xe, mèo cho còn khối và bóng tự nhiên. */
    const ENV_K = SANG ? .32 : 1, envDone = new WeakSet();
    function dimEnv(root) {
      if (ENV_K === 1) return;
      root.traverse(o => { if (!o.isMesh || !o.material) return; [].concat(o.material).forEach(m => { if (envDone.has(m) || m.envMapIntensity == null) return; envDone.add(m); m.envMapIntensity *= ENV_K; }); });
    }
    const loads = [
      put('xebanhmi', 1.12, 'x', m => { m.position.set(X(cartAt.x), 0, cartAt.z); m.rotation.y = Math.PI; }),
      // xe đậu sát tường: hai Cub dựng tay, một Vespa quét từ xe thật
      put('xecub', 1.86, 'x', m => { m.position.set(X(-1.45), 0, 8.1); m.rotation.y = BIKE_Y + Math.PI / 2; }),
      put('vespa', 1.78, 'x', m => { m.position.set(X(1.42), 0, 12.3); m.rotation.y = VESPA_Y - Math.PI / 2 + .1; }),
      put('xecub', 1.86, 'x', m => { m.position.set(X(-1.48), 0, 19.6); m.rotation.y = BIKE_Y + Math.PI / 2 - .08; }),
      put('comtam', .5, 'max', m => { m.position.set(X(1.28), .76, 17.25); m.rotation.y = .6; }),
      put('hutieu', .3, 'x', m => { m.position.set(X(.66) - X(.55), .88, .14); }, ganh),
      // hai con mèo hoang ngủ trên ghế băng cuối quán cà phê, dưới bạt (ảnh quét mèo thật); thở phập phồng nhẹ, mỗi con một nhịp
      put('meo', 1.05, 'max', m => {
        m.position.set(X(-1.5), 0, 28.86); m.rotation.y = MEO_Y;
        m.traverse(x => {
          if (!x.isMesh) return;
          x.material = x.material.clone(); x.material.envMapIntensity = .2;
          x.material.onBeforeCompile = sh => {
            sh.uniforms.uTime = U.uTime;
            sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec4 mw = modelMatrix * vec4(position, 1.);
  float up = smoothstep(.34, .4, mw.y);
  transformed += objectNormal * up * (.5 + .5 * sin(uTime * 2.4 + mw.z * 6.)) * .0045 / length(modelMatrix[0].xyz);`);
          };
        });
      })
    ];
    blob(X(-1.45), 8.1, .62, 1.9); blob(X(1.42), 12.3, .56, 1.8, .1); blob(X(-1.48), 19.6, .62, 1.9, -.08); blob(X(-1.5), 28.86, .62, 1.2);
    // mặt trước mô hình (+z) quay ra lòng hẻm, lưng áp vào tường
    fixtures.forEach(f => loads.push(put(f.k, f.size, 'x', m => {
      const d = m.userData.size.z * (f.k === 'dienke' ? .35 : .5);
      m.position.set(f.side * (d - W), f.y, f.z); m.rotation.y = f.side * Math.PI / 2;
      m.traverse(x => x.layers.set(1));
    })));
    // xe chạy ngoài đường lớn: thân Cub thật thay cho khối hộp khi tải xong
    loads.push(C3.get('xecub', 1.86, 'x', false).then(src => bikes.forEach(b => { const m = src.clone(true); m.rotation.y = BIKE_Y; b.g.add(m); b.body.visible = false; })).catch(() => {}));

    /* ---------- người trong hẻm (nguoi3d.js lo tải, sửa vật liệu, chỉnh cỡ, mượn hoạt ảnh; CC BY, ghi công ở ghi-cong.html) ----------
       Chú bán hủ tiếu đẩy gánh dọc hẻm: dáng đi mượn của mô hình khác (di-bo.glb), hai tay nắm thanh đẩy bằng IK; tới cuối hẻm
       thì quay đầu xe, chú đi vòng theo; gánh dừng thì chú quay sang người xem. Mỗi quán có người bán; khách ngồi ghế nhựa dùng
       hoạt ảnh ngồi mượn từ tệp khác (ngoi-noi.glb, ngoi-cho.glb chỉ còn khung xương và chuyển động). */
    const NG = window.Nguoi3D, people = [];
    // đặt người tại (hx, hz) theo số đo hem360, mặt nhìn về điểm look; seat: chiều cao mặt ghế để hông ngồi lên
    // o.nhin: mức quay đầu nhìn theo người xem khi tới gần (người bán 1, khách ngồi ít hơn)
    function place(file, hx, hz, look, o) {
      o = Object.assign({ shadow: SHADOW }, o || {});
      return NG.make(file, o).then(p => {
        const yaw = Math.atan2(X(look[0]) - X(hx), look[1] - hz);
        if (o.seat != null && p.by.hips) NG.seatOn(p, X(hx), hz, yaw, o.seat);
        else { p.wrap.position.set(X(hx), 0, hz); p.wrap.rotation.y = yaw; }
        if (o.quat) p.after = NG.quatNan(p, { shadow: SHADOW });
        p.nhin = o.nhin || 0;
        world.add(p.wrap); p.wrap.updateMatrixWorld(true); people.push(p); dimEnv(p.wrap);
        const hp = p.by.hips ? p.by.hips.getWorldPosition(new T.Vector3()) : p.wrap.position;
        blob(hp.x, hp.z, o.seat != null ? .72 : .52, o.seat != null ? .72 : .52);
        return p;
      }).catch(e => console.warn('hem360-3d: không tải được người', file, e && e.message));
    }
    // áo mưa nhựa trùm từ vai xuống quá gối, có mũ trùm (dựng bằng code); gắn vào xương ngực, xương đầu nên đi theo người
    function aoMua(p, color, o) {
      const b = p.by, chest = b.spine2 || b.spine1 || b.spine, head = b.head; if (!chest || !head) return;
      p.wrap.updateMatrixWorld(true);
      const nk = (b.neck || head).getWorldPosition(new T.Vector3()), hp = head.getWorldPosition(new T.Vector3());
      // áo mưa nilon: trong (o.trong) thì thấy lờ mờ quần áo bên trong, đục thì như áo mưa cánh dơi; nếp nhăn dọc ở vạt dưới
      const m = new T.MeshStandardMaterial({ color, roughness: .22, metalness: 0, side: T.DoubleSide, envMapIntensity: .8, transparent: !!o.trong, opacity: o.trong ? .5 : 1, depthWrite: !o.trong }); probeUse(m);
      const L = o.len || 1, w = o.wide || 1, pts = [[.06, .05], [.14, 0], [.22 * w, -.09], [.29 * w, -.28], [.36 * w, -L * .7], [.4 * w, -L]].map(([r, y]) => new T.Vector2(r, y));
      const g = new T.LatheGeometry(pts, 40), gp = g.attributes.position;
      for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), k = 1 + .07 * Math.max(0, Math.min(1, -y / L)) * Math.sin(Math.atan2(z, x) * 11 + y * 4); gp.setX(i, x * k); gp.setZ(i, z * k); }
      g.computeVertexNormals(); g.scale(1, 1, o.deep || 1.12); if (o.front) g.translate(0, 0, o.front);
      const cape = new T.Mesh(g, m); cape.castShadow = SHADOW;
      cape.position.copy(p.wrap.worldToLocal(nk.clone())); p.wrap.add(cape); cape.updateMatrixWorld(true); chest.attach(cape);
      if (o.hood) {
        const hd = new T.Mesh(new T.SphereGeometry(.14, 18, 10, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, Math.PI * .6), m), hl = p.wrap.worldToLocal(hp.clone());
        hd.position.set(hl.x, hl.y + .07, hl.z - .015); hd.scale.set(1, 1.06, 1.12); hd.castShadow = SHADOW; p.wrap.add(hd); hd.updateMatrixWorld(true); head.attach(hd);
      }
    }
    // mũ bảo hiểm nửa đầu kiểu hay đội ở Việt Nam: vỏ tròn bóng ôm đỉnh đầu tới ngang trán, viền đen, lưỡi trai ngắn
    // phía trước, quai đen vòng dưới cằm; gắn vào xương đầu nên quay theo đầu
    function helmet(p, color) {
      const head = p.by.head; if (!head) return;
      p.wrap.updateMatrixWorld(true);
      const hl = p.wrap.worldToLocal(head.getWorldPosition(new T.Vector3()));
      const shell = new T.MeshStandardMaterial({ color, roughness: .28, envMapIntensity: .7 }); probeUse(shell);
      const dark = new T.MeshStandardMaterial({ color: 0x18191b, roughness: .6, envMapIntensity: .25 });
      const g = new T.Group(); g.position.set(hl.x, hl.y + .084, hl.z + .02); g.rotation.x = .22; p.wrap.add(g); // chúi về trước cho vành mũ che kín tóc mái
      const cap = new T.Mesh(new T.SphereGeometry(.133, 28, 12, 0, Math.PI * 2, 0, Math.PI * .5), shell); cap.scale.set(1, .96, 1.13); g.add(cap);
      const rim = new T.Mesh(new T.TorusGeometry(.133, .0075, 6, 40), dark); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.13, 1); g.add(rim);
      const vis = new T.Mesh(new T.RingGeometry(.127, .172, 24, 1, -Math.PI / 2 - .62, 1.24).rotateX(-Math.PI / 2), dark);
      vis.scale.set(1, 1, 1.1); vis.position.y = -.004; vis.rotation.x = .2; g.add(vis);
      const strap = new T.Mesh(new T.TorusGeometry(.105, .0035, 4, 24, Math.PI * .8), dark);
      strap.rotation.set(-.55, 0, Math.PI * 1.1); strap.position.set(0, -.07, .025); g.add(strap);
      [cap, rim, vis].forEach(m => { m.castShadow = SHADOW; });
      g.updateMatrixWorld(true); head.attach(g);
    }
    // chú bán hủ tiếu đi sau gánh; BACK: từ giữa xe tới chỗ chú đứng
    const BACK = .96, TURN = 1.5;
    let seller = null;
    /* ---------- người đi ngang, xe máy chạy vào hẻm ----------
       Ông cụ từ đường lớn đi bộ vào hẻm về nhà (cửa gỗ cuối hẻm), một lúc sau lại đi ra; chiếc Cub có người lái đội mũ bảo
       hiểm thỉnh thoảng quẹo vào (bản đêm trời mưa thì cả hai mặc áo mưa), chạy chậm tới cuối hẻm, dừng một lúc rồi quay đầu chạy ra, đèn pha
       quét trên mặt đường ướt. Cả hai tránh gánh hủ tiếu, tránh nhau, gặp người xem đứng chắn thì dừng (xe bóp còi).
       Tọa độ theo hem360 (x trái âm, z dọc hẻm), hướng h: 0 là đi vào trong hẻm (+z). */
    const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), clampV = (v, a, b) => Math.max(a, Math.min(b, v));
    const walker = { p: null, st: 'wait', t: reduced ? 1e9 : 26 + rnd() * 10, x: -5.2, z: -5.6, h: Math.PI / 2, v: 0, w: 0, bi: -1, r: .3 };
    const moto = { g: new T.Group(), rider: null, st: 'wait', t: reduced ? 1e9 : 12 + rnd() * 8, x: 5.8, z: -6.3, h: -Math.PI / 2, v: 0, honk: 0, hT: 0, wait: 0, bi: -1, r: .5, light: null };
    moto.g.visible = false; world.add(moto.g);
    {
      const sp = new T.SpotLight(0xfff1d8, 0, 16, .42, .55, 1.6); sp.position.set(0, .92, .78); sp.target.position.set(0, -.2, 6); moto.g.add(sp, sp.target); moto.light = sp;
      const glare = new T.Sprite(new T.SpriteMaterial({ map: FXo.soft(), color: SANG ? new T.Color(2.4, 2.2, 1.8) : new T.Color(10, 9, 7), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      glare.scale.setScalar(SANG ? .14 : .5); glare.position.set(0, .92, .86); moto.g.add(glare);
      const tail = new T.Sprite(new T.SpriteMaterial({ map: FXo.soft(), color: SANG ? new T.Color(1.6, .12, .06) : new T.Color(5, .3, .15), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      tail.scale.setScalar(SANG ? .08 : .22); tail.position.set(0, .78, -.88); moto.g.add(tail);
      const beam = new T.Mesh(new T.PlaneGeometry(1.8, 4.2).rotateX(-Math.PI / 2), FXo.glowMat('#fff0d6', .35)); beam.position.set(0, .02, 3.0); moto.g.add(beam);
      moto.fx = [glare, tail, beam];
    }
    // chỗ ngồi và tay lái trên xe (hệ của xe: +z là đầu xe)
    // peg: gác chân (mắt cá đặt lên); ground: chỗ chân trái chống xuống đất khi dừng
    const RIDE = { seat: .9, z: -.18, grip: [.27, 1.0, .46], peg: [.15, .36, .12], ground: [.33, .08, -.02] };
    const XT = (location.search.match(/[?&]xethu=([^&]+)/) || [])[1]; // thử: z,hướng,vận tốc,tốc độ quẹo (chỉ để canh dáng)
    // làn chạy theo chỗ: tránh xe bánh mì, quán cơm, quán cà phê; gánh hủ tiếu ở gần thì nép sang trái
    const narrowL = z => (z > 4.4 && z < 7.8) || (z > 23.2 && z < 29.8);      // bên trái có quán bày ra
    function laneB(z, gz) {
      let x = 0;
      if (z > 4.4 && z < 7.8) x = .24; else if (z > 13.8 && z < 19.2) x = -.32; else if (z > 23.2 && z < 29.8) x = .12;
      if (Math.abs(gz - z) < 3) x = Math.min(x, -.55);
      return x;
    }
    function laneW(z, gz, bike) {
      let x = .32;
      if (z > 13.8 && z < 19.2) x = -.2; else if (z > 4.4 && z < 7.8) x = .4;
      if (Math.abs(gz - z) < 2.6) x = -.45;
      // xe máy tới gần thì nép hẳn vào một bên chờ xe qua: bên trái có quán thì nép phải
      if (bike && Math.abs(bike.z - z) < 6) x = narrowL(z) ? 1.15 : (bike.x > -.1 ? -1.15 : 1.15);
      return x;
    }
    function steer(a, tx, tz, vDes, dt, rate) {
      const dh = wrapA(Math.atan2(tx - a.x, tz - a.z) - a.h);
      a.h = wrapA(a.h + clampV(dh, -rate * dt, rate * dt));
      a.v += clampV(vDes - a.v, -3.2 * dt, 1.8 * dt);
      a.x += Math.sin(a.h) * a.v * dt; a.z += Math.cos(a.h) * a.v * dt;
    }
    // vật cản gần nhất phía trước (trong tầm reach, lệch ngang không quá bán kính vật + wide)
    function ahead(a, obs, reach, wide) {
      const fx = Math.sin(a.h), fz = Math.cos(a.h); let best = 1e9, who = null;
      obs.forEach(o => { if (!o || o === a) return; const rx = o.x - a.x, rz = o.z - a.z, al = rx * fx + rz * fz, lat = Math.abs(rx * fz - rz * fx); if (al > -.2 && al < reach && lat < o.r + wide && al < best) { best = al; who = o; } });
      return [best, who];
    }
    if (NG && NG.ok) {
      // chú bán hủ tiếu đội nón lá đẩy gánh dưới dù: dáng đi mượn của mô hình khác (di-bo.glb)
      loads.push(NG.make('ong-quan-short', { non: true, walk: 'di-bo', phase: 1, shadow: SHADOW }).then(p => {
        p.wrap.position.set(0, 0, -BACK); ganh.add(p.wrap);
        const b = p.by;
        if (p.walk && p.nat > .1 && b.leftarm && b.leftforearm && b.lefthand && b.rightarm && b.rightforearm && b.righthand)
          p.arms = [[b.leftarm, b.leftforearm, b.lefthand, 1], [b.rightarm, b.rightforearm, b.righthand, -1]];
        p.w = 0; p.yaw = 0; seller = p; dimEnv(p.wrap);
      }).catch(e => console.warn('hem360-3d: không tải được chú bán hủ tiếu', e && e.message)));
      loads.push(place('kana-noi', -1.1, 6.62, [-1.0, 5.0], { phase: .3, nhin: 1 }));          // cô bán bánh mì đứng sau xe kính
      loads.push(place('sophia', 1.28, 16.62, [1.1, 14.6], { h: 1.6, phase: 2, quat: true, nhin: .8 })); // cô bán cơm tấm đứng sau bếp than dưới mái tôn, cầm quạt nan quạt lửa
      loads.push(place('co-ca-phe', -1.42, 23.95, [-.6, 24.1], { h: 1.58, anim: 'kana-noi', phase: 4, nhin: 1 }));   // cô bán cà phê mặc đồ bộ đứng nói chuyện với khách, dưới bạt
      // khách ngồi (dưới mái tôn quán cơm, dưới bạt quán cà phê): điện thoại, máy bảng thì bớt cho nhẹ
      if (!coarse) {
        loads.push(place('eric', 1.28, 18.12, [1.28, 17.2], { h: 1.28, seat: .5, anim: 'ngoi-cho', nhin: .6 }));                // anh dân văn phòng ăn cơm tấm khuya
        loads.push(place('chi-ngoi', -1.48, 25.4, [.3, 25.4], { h: 1.25, seat: .42, anim: 'ngoi-noi', phase: 3, nhin: .6 }));  // chị đội mũ ngồi ghế nhựa ngắm mưa
        loads.push(place('ong-mu', -1.0, 27.3, [-1.33, 27.97], { h: 1.24, seat: .42, anim: 'ngoi-noi', phase: 17 })); // ông cụ uống cà phê, quay vào bàn
        // ông cụ đi bộ về nhà (bản đêm mặc áo mưa xanh): dáng đi mượn di-bo.glb, đứng chờ thì mượn dáng đứng của chú hủ tiếu
        loads.push(NG.make('ong-ao-mua', { walk: 'di-bo', anim: 'ong-quan-short', h: 1.64, shadow: SHADOW, phase: 5 }).then(p => {
          if (!SANG) aoMua(p, 0x7fd2a8, { hood: true, len: 1.0, trong: true });
          p.wrap.visible = false; world.add(p.wrap); walker.p = p; dimEnv(p.wrap);
          walker.nat = p.nat > .3 ? p.nat : .95;
          walker.bi = blob(0, -40, .5, .5);
        }).catch(e => console.warn('hem360-3d: không tải được người đi bộ', e && e.message)));
        // xe máy vào hẻm: Cub quét từ xe thật, người lái ngồi (dáng ngồi mượn), mũ bảo hiểm đỏ (bản đêm thêm áo mưa cánh dơi xanh dương)
        loads.push(C3.get('xecub', 1.86, 'x', false).then(src => {
          const m = src.clone(true); m.rotation.y = BIKE_Y - Math.PI / 2; moto.g.add(m);
          m.traverse(x => { if (x.isMesh) { x.castShadow = SHADOW; probeUse(x.material); } });
          moto.bi = blob(0, -40, .7, 1.9);
          return NG.make('anh-xe-may', { anim: 'ngoi-cho', h: 1.28, shadow: SHADOW, phase: 2 }).then(p => {
            moto.g.add(p.wrap); p.wrap.updateMatrixWorld(true);
            const hp = p.wrap.worldToLocal(p.by.hips.getWorldPosition(new T.Vector3()));
            p.wrap.position.set(-hp.x, RIDE.seat - hp.y, RIDE.z - hp.z);
            helmet(p, SANG ? 0x27467e : 0xc8241c); if (!SANG) aoMua(p, 0x2456b8, { len: .8, deep: 1.5, front: .12, wide: 1.12 });
            const b = p.by;
            if (b.leftarm && b.leftforearm && b.lefthand && b.rightarm && b.rightforearm && b.righthand) p.arms = [[b.leftarm, b.leftforearm, b.lefthand, 1], [b.rightarm, b.rightforearm, b.righthand, -1]];
            if (b.leftupleg && b.leftleg && b.leftfoot && b.rightupleg && b.rightleg && b.rightfoot) p.legs = [[b.leftupleg, b.leftleg, b.leftfoot, 1], [b.rightupleg, b.rightleg, b.rightfoot, -1]];
            p.spines = [b.spine, b.spine1, b.spine2].filter(Boolean);
            moto.rider = p; dimEnv(moto.g);
          });
        }).catch(e => console.warn('hem360-3d: không tải được xe máy vào hẻm', e && e.message)));
      }
    }
    /* ---------- mèo đi dạo trong hẻm: mèo mướp có khung xương và dáng đi ("cat Walk", syaharanichan, CC BY, ghi công ở ghi-cong.html) ----------
       Mỗi con đi tuần một đoạn sát chân tường chỗ trống (không có xe đậu, không có quán), tới đầu đoạn thì quay đầu đi lại theo
       làn trong. Người xem, gánh hủ tiếu, ông cụ đi bộ hay xe máy tới gần thì đứng lại chờ. Cùng một mô hình, đổi màu lông bằng shader
       (vàng, xám, nâu sẫm). Điện thoại, máy bảng chỉ có một con cho nhẹ. */
    const cats = [];
    if (T.SkeletonUtils && T.GLTFLoader) {
      const CAT_PATHS = [
        { x0: 1.32, x1: 1.02, z0: .6, z1: 10.7, tint: [1, 1, 1], sat: 1 },          // mèo mướp vàng, chân tường phải gần đầu hẻm
        { x0: -1.3, x1: -1.0, z0: 9.7, z1: 18.1, tint: [.95, .97, 1.02], sat: .1 },  // mèo mướp xám, giữa hẻm bên trái
        { x0: 1.32, x1: 1.02, z0: 19.4, z1: 33.6, tint: [.52, .45, .4], sat: .55 }   // mèo nâu sẫm, cuối hẻm bên phải
      ].slice(0, coarse ? 1 : 3);
      loads.push(new Promise(res => new T.GLTFLoader().load('assets/3d/models/meo-di.glb', res, undefined, () => res(null))).then(gl => {
        if (!gl || !gl.animations.length) return;
        gl.scene.updateMatrixWorld(true);
        const bb = new T.Box3().setFromObject(gl.scene), sz = bb.getSize(new T.Vector3()), k = .7 / Math.max(sz.z, .01); // dài 0,7 m kể cả đuôi
        CAT_PATHS.forEach((c, i) => {
          const m = T.SkeletonUtils.clone(gl.scene), g = new T.Group();
          m.scale.setScalar(k); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k);
          g.add(m); world.add(g);
          const U2 = { uSat: { value: c.sat }, uTint: { value: new T.Vector3(c.tint[0], c.tint[1], c.tint[2]) } };
          m.traverse(o => {
            if (o.isLight) { o.visible = false; return; }
            if (!o.isMesh) return;
            o.castShadow = SHADOW; o.receiveShadow = SHADOW; o.frustumCulled = false;
            o.material = o.material.clone(); o.material.envMapIntensity = .25; o.material.roughness = .9; o.material.metalness = 0;
            o.material.onBeforeCompile = sh => {
              Object.assign(sh.uniforms, U2);
              sh.fragmentShader = 'uniform float uSat; uniform vec3 uTint;\n' + sh.fragmentShader.replace('#include <map_fragment>',
                '#include <map_fragment>\n  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))), diffuseColor.rgb, uSat) * uTint;');
            };
          });
          const mixer = new T.AnimationMixer(m), act = mixer.clipAction(gl.animations[0]); act.play();
          const a = { g, mixer, act, c, x: c.x0, z: c.z0 + (c.z1 - c.z0) * (.2 + i * .27), h: 0, dir: i % 2 ? -1 : 1, v: 0, r: .25, bi: blob(0, -40, .01, .01) };
          a.h = a.dir > 0 ? 0 : Math.PI; act.time = i * .55; mixer.update(0);
          g.position.set(X(a.x), 0, a.z); g.rotation.y = -a.h; blob(X(a.x), a.z, .26, .5, -a.h, a.bi);
          dimEnv(g); cats.push(a);
        });
      }));
    }
    const ikT = new T.Vector3(), ikP = new T.Vector3(), ikQ = new T.Quaternion(), ikV = new T.Vector3();
    const duC = new T.Vector3();
    let gPrev = null, gSpeed = 0, gDir = -1, gYaw = null;
    const ganhBlob = blob(0, -40, .01, .01), sellerBlob = blob(0, -40, .01, .01);
    // chờ tối đa vài giây: chậm thì vẫn mở hẻm, mô hình hiện dần
    await Promise.race([Promise.all(loads.concat([envP])), new Promise(r => setTimeout(r, 6000))]);

    /* ---------- vòng vẽ ---------- */
    const mirCam = new T.PerspectiveCamera();
    const BIAS = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
    const tmpV = new T.Vector3(), upV = new T.Vector3();
    let W2 = 2, H2 = 2, prNow = 1;
    function renderMirror() {
      mirCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
      camera.getWorldDirection(tmpV); tmpV.y *= -1;
      upV.set(0, 1, 0).applyQuaternion(camera.quaternion); upV.y *= -1;
      mirCam.up.copy(upV); mirCam.lookAt(tmpV.add(mirCam.position));
      mirCam.updateMatrixWorld();
      mirCam.projectionMatrix.copy(camera.projectionMatrix); mirCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      U.uReflM.value.copy(BIAS).multiply(mirCam.projectionMatrix).multiply(mirCam.matrixWorldInverse);
      groundMesh.visible = false; if (rain) rain.m.visible = false; puffs.forEach(p => { p.s.visible = false; });
      renderer.setRenderTarget(mirRT); renderer.clear(); renderer.render(scene, mirCam); renderer.setRenderTarget(null);
      groundMesh.visible = true; if (rain) rain.m.visible = rainK > .01; puffs.forEach(p => { p.s.visible = true; });
    }
    /* ---------- người đi bộ, xe máy: mỗi khung hình ---------- */
    const lifeV = new T.Vector3(), lifeP = new T.Vector3(), lifeQ = new T.Quaternion();
    const rA = new T.Vector3(), rB = new T.Vector3(), rC = new T.Vector3(), rAx = new T.Vector3(), rq1 = new T.Quaternion(), rq2 = new T.Quaternion();
    // xoay một xương quanh một trục trong không gian thế giới (cộng thêm vào dáng của hoạt ảnh)
    function bendW(bone, axis, ang) {
      if (!bone || !bone.parent || !ang) return;
      bone.getWorldQuaternion(rq1); rq2.setFromAxisAngle(axis, ang).multiply(rq1);
      bone.parent.getWorldQuaternion(rq1).invert().multiply(rq2); bone.quaternion.copy(rq1); bone.updateMatrixWorld(true);
    }
    const curbY = z => (z > -2.1 && z < -1) ? .12 : 0;                   // bậc vỉa hè ngoài đường lớn
    function walkerStep(dt, eye, gz) {
      const a = walker, p = a.p; if (!p) return;
      if (a.st === 'wait' || a.st === 'home') {
        a.t -= dt;
        if (a.t > 0) { if (p.wrap.visible) { p.wrap.visible = false; blob(0, -40, .01, .01, 0, a.bi); } return; }
        if (a.st === 'wait') { a.st = 'in'; a.x = -5.4; a.z = -5.7; a.h = Math.PI / 2; } else { a.st = 'out'; a.x = .05; a.z = 35.15; a.h = Math.PI; }
        a.v = 0; p.wrap.visible = true;
      }
      const bike = moto.st !== 'wait' && moto.rider ? moto : null;
      // đích: vào thì tới cửa gỗ cuối hẻm, ra thì ra đường lớn rồi rẽ phải
      let tx, tz;
      if (a.st === 'in') { if (a.z < -.3) { tx = 0; tz = .8; } else { tz = Math.min(35.4, a.z + 1.6); tx = a.z > 33.4 ? .05 : laneW(tz, gz, bike); } }
      else if (a.z > .2) { tz = a.z - 1.6; tx = laneW(tz, gz, bike); } else { tx = 6.8; tz = -5.8; }
      // vật cản: người xem, gánh và chú bán, xe máy
      const obs = [{ x: eye[0], z: eye[2], r: .3 }, { x: .55, z: gz, r: .5 }, { x: .55, z: gz - gDir * BACK, r: .3 }, bike ? { x: bike.x, z: bike.z, r: .6 } : null];
      const [dist] = ahead(a, obs, 2.4, .3);
      const nat = a.nat || .95, vDes = dist < 1.1 ? 0 : Math.min(nat, (dist - .9) * 1.2);
      steer(a, tx, tz, vDes, dt, 2.6);
      if (a.st === 'in' && a.z > 35.1) { a.st = 'home'; a.t = 22 + Math.random() * 16; }
      if (a.st === 'out' && a.x > 6.5) { a.st = 'wait'; a.t = 45 + Math.random() * 40; }
      // đi thì dáng đi đúng tốc độ, đứng chờ thì dáng đứng
      a.w += ((a.v > .08 ? 1 : 0) - a.w) * Math.min(1, dt * 4);
      if (p.walk) { p.walk.setEffectiveWeight(a.w); p.walk.timeScale = clampV(a.v / nat, .4, 1.6); }
      if (p.idle) p.idle.setEffectiveWeight(1 - a.w);
      p.mixer.update(dt);
      p.wrap.position.set(X(a.x), curbY(a.z), a.z); p.wrap.rotation.y = -a.h;
      // ngang qua người xem thì liếc nhìn
      NG.look(p, camera.position, Math.hypot(eye[0] - a.x, eye[2] - a.z) < 3 ? .8 : 0, dt);
      blob(X(a.x), a.z, .5, .5, 0, a.bi);
    }
    // mèo đi tuần dọc chân tường; gặp người, gánh, xe thì đứng lại chờ
    const CAT_V = .42;
    function catStep(dt, eye, gz) {
      const obsBase = [{ x: eye[0], z: eye[2], r: .35 }, { x: .55, z: gz, r: .6 }, { x: .55, z: gz - gDir * BACK, r: .35 }];
      if (walker.p && walker.p.wrap.visible) obsBase.push({ x: walker.x, z: walker.z, r: .35 });
      if (moto.st !== 'wait' && moto.rider) obsBase.push({ x: moto.x, z: moto.z, r: .75 });
      cats.forEach(a => {
        const c = a.c;
        if ((a.dir > 0 && a.z > c.z1 - .25) || (a.dir < 0 && a.z < c.z0 + .25)) a.dir = -a.dir;
        const tx = a.dir > 0 ? c.x0 : c.x1, tz = a.z + a.dir * .9;
        const [dist] = ahead(a, obsBase, 1.5, .18);
        steer(a, tx, tz, dist < .65 ? 0 : CAT_V, dt, 3.2);
        a.act.timeScale = clampV(a.v / CAT_V, 0, 1.2);
        a.mixer.update(dt);
        a.g.position.set(X(a.x), 0, a.z); a.g.rotation.y = -a.h;
        blob(X(a.x), a.z, .26, .5, -a.h, a.bi);
      });
    }
    function motoStep(dt, eye, gz) {
      const a = moto, g = a.g, rd = a.rider;
      if (!rd) return;
      if (XT) {
        const q = XT.split(',').map(Number);
        a.st = 'thu'; g.visible = true; a.x = 0; a.z = q[0] || 9; a.v = q[2] || 0; a.h = (a.h0 = a.h0 == null ? (q[1] || 0) : a.h0 + (q[3] || 0) * dt);
      } else if (a.st === 'wait') {
        a.t -= dt;
        if (a.t > 0) { if (g.visible) { g.visible = false; a.light.intensity = 0; blob(0, -40, .01, .01, 0, a.bi); } return; }
        a.st = 'in'; a.x = 6.4; a.z = -6.3; a.h = -Math.PI / 2; a.v = 3.2; g.visible = true;
      }
      let tx = a.x, tz = a.z + 1, vMax = a.z < -.5 ? 3.6 : 2.4;
      if (a.st === 'thu') {
        // đứng yên ở chỗ thử
      } else if (a.st === 'in') {
        if (a.z < -.6 && a.x > .5) { tx = .2; tz = .4; }
        else { tz = a.z + 2.4; tx = a.z > 30.2 ? -.9 : laneB(tz, gz); }
        if (a.z > 31) vMax = Math.max(0, (33.3 - a.z) * 1.3);
        if (a.z > 33.1 && a.v < .15) { a.st = 'park'; a.wait = 5 + Math.random() * 4; }
      } else if (a.st === 'park') {
        vMax = 0; a.wait -= dt;
        if (a.wait <= 0) { a.st = 'turn'; a.arc = Math.PI; a.cz = a.z; a.cx = a.x + .9; }
      } else if (a.st === 'out') {
        if (a.z > -.4) { tz = a.z - 2.4; tx = laneB(tz, gz); } else { tx = -7; tz = -6.4; vMax = 3.6; }
        if (a.x < -6.6) { a.st = 'wait'; a.t = 40 + Math.random() * 35; }
      }
      // vật cản phía trước: người xem đứng chắn thì dừng và bóp còi, gánh hủ tiếu, ông cụ đi bộ
      const obs = [{ x: eye[0], z: eye[2], r: .32, me: 1 }, { x: .55, z: gz, r: .5 }, { x: .55, z: gz - gDir * BACK, r: .3 }, walker.p && walker.p.wrap.visible ? { x: walker.x, z: walker.z, r: .3 } : null];
      const [dist, who] = ahead(a, obs, 4.5, .42);
      a.who = who ? obs.indexOf(who) + ':' + dist.toFixed(2) : '';
      // người xem đứng chắn hơn hai giây: lách sang phía còn trống (xe chậm thì vẫn bẻ lái được)
      a.block = who && who.me ? (a.block || 0) + dt : 0;
      if (a.block > 2 && a.st !== 'turn' && a.st !== 'park') { const sd = eye[0] > a.x ? -1 : 1; tx = clampV(eye[0] + sd * 1.35, -1.05, 1.05); tz = a.z + (a.st === 'out' ? -1.2 : 1.2); }
      if (dist < 4.5) vMax = Math.min(vMax, Math.max(0, (dist - 1.5) * 1.1));
      if (a.block > 2) vMax = Math.max(vMax, Math.abs(wrapA(Math.atan2(tx - a.x, tz - a.z) - a.h)) < .35 ? .6 : 0);
      a.hT -= dt;
      if (vMax < .2 && who && a.hT <= 0 && a.st !== 'park') { a.honk++; a.hT = 3.2 + Math.random() * 2.5; }
      if (a.st === 'turn') {
        // quay đầu cuối hẻm: chạy chậm theo nửa vòng tròn bán kính 0,9 m, ai đứng sát thì chờ
        const near = Math.hypot(eye[0] - a.x, eye[2] - a.z) < 1.3, sp = near ? 0 : .9;
        a.v += clampV(sp - a.v, -3 * dt, 1.5 * dt);
        a.arc -= a.v / .9 * dt;
        if (a.arc <= 0) { a.arc = 0; a.st = 'out'; }
        a.x = a.cx + .9 * Math.cos(a.arc); a.z = a.cz + .9 * Math.sin(a.arc); a.h = Math.atan2(Math.sin(a.arc), -Math.cos(a.arc));
        if (near && a.hT <= 0) { a.honk++; a.hT = 4; }
      } else if (a.st !== 'thu') steer(a, tx, tz, vMax, dt, .5 + a.v * .6);
      // xe nghiêng vào khúc quẹo (nhanh và gắt thì nghiêng nhiều), dừng thì hơi ngả về bên chân chống
      const dh = wrapA(a.h - (a.hPrev == null ? a.h : a.hPrev)); a.hPrev = a.h;
      const turn = dt > 0 ? dh / dt : 0;
      a.footK = (a.footK || 0) + ((a.v < .25 ? 1 : 0) - (a.footK || 0)) * Math.min(1, dt * 4);
      a.roll = (a.roll || 0) + (clampV(turn * a.v * .09, -.26, .26) - .05 * a.footK - (a.roll || 0)) * Math.min(1, dt * 5);
      g.position.set(X(a.x), curbY(a.z), a.z); g.rotation.set(0, -a.h, a.roll);
      g.updateMatrixWorld(true);
      a.light.intensity = SANG ? 2.5 : 14;
      moto.fx[2].material.opacity = SANG ? 0 : .35;
      // người lái: ngồi đổ người về trước cho tay với tới tay lái (chạy nhanh thì đổ thêm), đầu ngẩng nhìn đường;
      // hai tay nắm tay lái, khuỷu chùng xuống; hai chân đặt trên gác chân, đầu gối hướng về trước; dừng thì chống chân trái
      rd.mixer.update(dt); rd.wrap.updateMatrixWorld(true);
      g.getWorldQuaternion(lifeQ);
      const side = rAx.set(1, 0, 0).applyQuaternion(lifeQ);
      const lean = .3 + Math.min(a.v, 3) * .035;
      (rd.spines || []).forEach((bn, i) => bendW(bn, side, lean * [.45, .3, .25][i]));
      bendW(rd.by.neck || rd.by.head, side, -lean * .7);
      if (rd.arms) rd.arms.forEach(([arm, fore, hand, sd]) => {
        g.localToWorld(lifeV.set(sd * RIDE.grip[0], RIDE.grip[1], RIDE.grip[2]));
        arm.getWorldPosition(lifeP); lifeP.add(rB.set(sd * .18, -1, -.3).applyQuaternion(lifeQ));
        NG.ik(arm, fore, hand, lifeV, lifeP, 1);
      });
      if (rd.legs) rd.legs.forEach(([up, lo, ft, sd]) => {
        g.localToWorld(rA.set(sd * RIDE.peg[0], RIDE.peg[1], RIDE.peg[2]));
        const down = sd > 0 ? a.footK : 0;
        if (down > .001) rA.lerp(g.localToWorld(rB.set(sd * RIDE.ground[0], RIDE.ground[1], RIDE.ground[2])), down);
        g.localToWorld(rC.set(sd * .1, .8, 1.0 - down * .5));
        NG.ik(up, lo, ft, rA, rC, 1);
      });
      // dừng gần người xem thì quay sang nhìn; đang chạy thì nhìn đường phía trước, quẹo thì nhìn vào khúc quẹo
      const nearMe = a.v < .3 && Math.hypot(eye[0] - a.x, eye[2] - a.z) < 4;
      if (nearMe) NG.look(rd, camera.position, .9, dt);
      else { const k = clampV(turn * .4, -.6, .6); NG.look(rd, g.localToWorld(rA.set(-Math.sin(k) * 6, 1.2, Math.cos(k) * 6)), a.v > .3 ? .5 : 0, dt); }
      blob(X(a.x), a.z, .72, 1.9, -a.h, a.bi);
    }
    // ảnh môi trường trong hẻm: chụp lại một mặt mỗi khung hình khi cần (xem chú thích chỗ tạo probe)
    function probeStep(st, t) {
      if (!probe) return;
      if (probe.face < 0) {
        const key = Math.round(st.onCount / 6) + ':' + ['banhmi', 'hutieu', 'comtam', 'caphe'].map(k => (st.lit[k] || 0) > .5 ? 1 : 0).join('');
        if (key === probe.key && probe.at.distanceTo(camera.position) < 2.5 && t - probe.t0 < 15) return;
        probe.key = key; probe.at.copy(camera.position); probe.t0 = t; probe.face = 0;
        probe.cc.position.copy(camera.position); probe.cc.updateMatrixWorld(true);
      }
      if (rain) rain.m.visible = false; puffs.forEach(p => { p.s.visible = false; });
      renderer.setRenderTarget(probe.rt, probe.face); renderer.render(scene, probe.cc.children[probe.face]);
      renderer.setRenderTarget(null);                                  // (đọc khi đang gắn đích sáu mặt thì Three r147 trả gắn sai)
      renderer.readRenderTargetPixels(probe.rt, 0, 0, PN, PN, probe.buf[probe.face], probe.face);
      if (rain) rain.m.visible = rainK > .01; puffs.forEach(p => { p.s.visible = true; });
      if (++probe.face === 6) {
        probe.face = -1;
        const first = !probe.out;
        probeEquirect();
        probe.out = probe.pm.fromEquirectangular(probe.eq, probe.out);
        if (first) probe.mats.forEach(m => { m.envMap = probe.out.texture; m.needsUpdate = true; });
      }
    }
    let last = 0;
    // trời mưa hay tạnh (nút Bật/Tắt mưa của hem360.js): mưa thưa dần rồi dứt, đường vẫn ướt; mái, dù còn nhỏ giọt thêm một lúc
    // wetNow: mặt đường ướt tới đâu (0 khô, 1 ướt có vũng): mưa thì ướt dần trong vài giây, tạnh thì khô dần chừng mười giây
    let rainK = SANG ? 0 : 1, dripK = SANG ? 0 : 1, wetNow = SANG ? 0 : 1, frameN = 0;
    function render(st) {
      const t = st.time, dt = Math.min(.1, Math.max(0, t - last)); last = t;
      U.uTime.value = t;
      rainK = reduced ? 0 : st.rain == null ? (SANG ? 0 : 1) : st.rain;
      dripK += ((rainK > .5 ? 1 : 0) - dripK) * Math.min(1, dt * (rainK > .5 ? .8 : .22));
      U.uRain.value = rainK;
      wetNow += ((rainK > .5 ? 1 : 0) - wetNow) * Math.min(1, dt * (rainK > .5 ? .3 : .1));
      U.uWet.value = wetNow < .005 ? 0 : wetNow;
      // máy quay: đổi từ hướng nhìn của hem360.js sang hệ của Three
      const e = st.eye, F = st.F, Uu = st.U;
      camera.position.set(X(e[0]), e[1], e[2]);
      camera.up.set(X(Uu[0]), Uu[1], Uu[2]);
      camera.lookAt(X(e[0]) + X(F[0]), e[1] + F[1], e[2] + F[2]);
      const fov = 2 * Math.atan(st.tanY) * 180 / Math.PI;
      if (Math.abs(camera.fov - fov) > 1e-4 || Math.abs(camera.aspect - st.asp) > 1e-4) { camera.fov = fov; camera.aspect = st.asp; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      // dây đèn bật dần, nhấp nháy mừng khi thắng
      for (let i = 0; i < NB; i++) {
        const on = st.onCount > i ? 1 : 0, span = Math.floor(i / 6);
        const pulse = 1 + st.cele * .5 * (.5 + .5 * Math.sin(span * 3 - t * 6 + i));
        const fl = st.flick ? 1 + .04 * Math.sin(t * 9 + i * 1.7) : 1;
        bulbs.setColorAt(i, on ? tmpC.copy(BON).multiplyScalar(pulse * fl) : BOFF);
      }
      bulbs.instanceColor.needsUpdate = true;
      // bóng đèn đung đưa theo dây (cùng công thức với shader dây điện)
      if (!reduced) {
        for (let i = 0; i < NB; i++) {
          const x = bulbPos[i * 3], y = bulbPos[i * 3 + 1] + .07, z = bulbPos[i * 3 + 2], s = bulbSw[i] * SWAY;
          bulbs.setMatrixAt(i, m4.makeTranslation(x + Math.sin(t * 1.1 + z * .35 + y * .5) * s, y - .07, z + .4 * Math.cos(t * .8 + x * .5 + z * .2) * s));
        }
        bulbs.instanceMatrix.needsUpdate = true;
      }
      spanL.forEach(s => { const on = Math.max(0, Math.min(12, st.onCount - s.i * 6)) / 12; s.l.intensity = (SANG ? 0 : 4.5) * on * (1 + st.cele * .35 * (.5 + .5 * Math.sin(s.i * 3 - t * 6))); });
      // nón sáng, vũng sáng bật theo dây đèn; sương trôi; neon karaoke thỉnh thoảng chập chờn
      cones.forEach(c => { const on = Math.max(0, Math.min(12, st.onCount - c.i * 6)) / 12; c.m.uniforms.uInt.value = .1 * on * (1 + st.cele * .3); c.pm.opacity = on; });
      hazes.forEach(h => { h.uniforms.uTime.value = t; });
      neons.forEach(n => {
        let f = 1;
        if (n.flick && !reduced) { const q = Math.sin(t * 1.7 + n.ph) + Math.sin(t * 6.1 + n.ph * 2.3); if (q > 1.6) f = .15 + .35 * Math.abs(Math.sin(t * 61)); }
        n.m.color.setScalar(n.k * f); n.glows.forEach(g => { g.opacity = f; }); if (n.l) n.l.intensity = n.lk * f;
      });
      // xe máy ngoài đường lớn: chờ một lúc rồi chạy ngang, lúc thì trái sang phải, lúc ngược lại
      bikes.forEach(b => {
        if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) { b.v = 9 + Math.random() * 5; b.x = -b.dir * 34; b.g.rotation.y = b.dir > 0 ? 0 : Math.PI; b.g.visible = true; } return; }
        b.x += b.dir * b.v * dt;
        b.g.position.set(b.x, 0, b.lane);
        if (Math.abs(b.x) > 34) { b.g.visible = false; b.wait = 3 + Math.random() * 7; }
      });
      grillL.intensity = 3 + Math.sin(t * 9.3) * .4 + Math.sin(t * 17.1) * .25;
      coals.material.color.setRGB(1.9 + Math.sin(t * 7) * .35, 1.05 + Math.sin(t * 5.3) * .12, .72);
      cartL.intensity = .7 + 1.1 * (st.lit.banhmi || 0);
      // biển quán sáng đèn khi đã ghé/nhìn
      signs.forEach(s => { s.m.emissiveIntensity = (s.k ? s.base + 1.05 * (st.lit[s.k] || 0) : s.base) * EK; });
      // gánh đi dọc hẻm, đầu có đèn đi trước; đổi chiều thì quay đầu xe, vòng về phía giữa hẻm (góc quay từ 0 tới −π)
      ganh.position.set(X(.55), 0, st.gz);
      ganhLight.intensity = 2.2 + (st.flick ? Math.sin(t * 11) * .25 : 0);
      const gv = gPrev == null || dt <= 0 ? 0 : (st.gz - gPrev) / dt; gPrev = st.gz;
      if (Math.abs(gv) < 5) { gSpeed += (Math.abs(gv) - gSpeed) * Math.min(1, dt * 6); if (Math.abs(gv) > .03) gDir = Math.sign(gv); }
      const yawT = gDir > 0 ? 0 : -Math.PI;
      if (gYaw == null) gYaw = yawT;
      const dYaw = yawT - gYaw, turning = Math.abs(dYaw) > .01;
      gYaw += Math.sign(dYaw) * Math.min(Math.abs(dYaw), TURN * dt);
      ganh.rotation.y = gYaw;
      ganh.updateMatrixWorld(true);
      // người trong quán: chạy hoạt ảnh (giảm chuyển động thì đứng yên)
      people.forEach(p => { if (p.mixer) p.mixer.update(reduced ? 0 : dt); if (p.after) p.after(t, reduced ? 0 : 1); });
      if (seller) {
        const s = seller, moving = turning ? Math.max(gSpeed, TURN * BACK * .75) : gSpeed;
        if (s.walk) {
          s.w += ((moving > .06 ? 1 : 0) - s.w) * Math.min(1, dt * 4);
          s.walk.setEffectiveWeight(s.w); if (s.idle) s.idle.setEffectiveWeight(1 - s.w);
          s.walk.timeScale = Math.max(.35, Math.min(1.8, moving / s.nat));
        }
        // gánh dừng: chú quay sang phía người xem
        let yl = 0;
        if (s.w < .5) { tmpV.copy(camera.position); ganh.worldToLocal(tmpV); yl = Math.max(-2.2, Math.min(2.2, Math.atan2(tmpV.x, tmpV.z + BACK))); }
        s.yaw += (yl - s.yaw) * Math.min(1, dt * 2.5);
        s.wrap.rotation.y = s.yaw;
        s.mixer.update(dt);
        s.wrap.updateMatrixWorld(true);
        // hai tay nắm thanh đẩy khi đang đi
        const wIK = s.arms ? s.w * Math.max(0, 1 - Math.abs(s.yaw) * 2) : 0;
        if (wIK > .01) {
          s.wrap.getWorldQuaternion(ikQ);
          s.arms.forEach(([arm, fore, hand, sd]) => {
            ganh.localToWorld(ikT.set(sd * .17, .87, -.66));
            arm.getWorldPosition(ikP); ikP.add(ikV.set(sd * .35, -1, -.45).applyQuaternion(ikQ));
            NG.ik(arm, fore, hand, ikT, ikP, wIK);
          });
        }
        // gánh dừng, người xem ở gần: chú quay đầu nhìn
        NG.look(s, camera.position, s.w < .5 && camera.position.distanceTo(s.wrap.getWorldPosition(lifeV)) < 4.5 ? 1 : 0, dt);
        s.wrap.getWorldPosition(lifeV); ganh.localToWorld(lifeP.set(0, 0, 0));
        blob(lifeP.x, lifeP.z, .8, 1.2, gYaw, ganhBlob); blob(lifeV.x, lifeV.z, .52, .52, 0, sellerBlob);
      }
      // người bán quay đầu nhìn theo khi người xem tới gần, ai có mí mắt thì chớp mắt
      people.forEach(p => {
        if (p.nhin) { const dd = Math.hypot(p.wrap.position.x - camera.position.x, p.wrap.position.z - camera.position.z); if (dd < 9) NG.look(p, camera.position, dd < 3.8 ? p.nhin : 0, dt); }
        NG.blink(p, reduced ? 0 : dt);
      });
      // ông cụ đi bộ, xe máy vào hẻm
      if (!reduced) { walkerStep(dt, e, st.gz); motoStep(dt, e, st.gz); catStep(dt, e, st.gz); }
      // gió: bạt quán cà phê phập phồng, biển treo đung đưa, quạt trần quay
      if (tarpFx && !reduced) {
        const P = tarpFx.g.attributes.position, A = P.array, B0 = tarpFx.base;
        for (let i = 0; i < A.length; i += 3) { const x = B0[i], z = B0[i + 2], u = Math.max(0, (W - x) / 1.05); A[i + 1] = B0[i + 1] + (Math.sin(t * 2.3 + z * 1.7) * .018 + Math.sin(t * 5.3 + z * 3.1 + x * 4) * .008) * u; }
        P.needsUpdate = true; tarpFx.g.computeVertexNormals();
      }
      swings.forEach(s => { const a = reduced ? 0 : .045 * Math.sin(t * 1.4 + s.ph) + .018 * Math.sin(t * 3.3 + s.ph * 2); s.ms.forEach(m => { m.rotation.x = a; }); });
      fans.forEach((f, i) => { f.rotation.y += reduced ? 0 : dt * (5.5 + i * .3); });
      // mưa đi theo người xem; dưới mái tôn quán cơm, dưới dù xe hủ tiếu, dưới bạt quán cà phê và mái bạt xe bánh mì thì không có hạt mưa
      if (rain) { rain.m.visible = rainK > .01; rain.m.material.opacity = .34 * rainK; }
      if (rain && rain.m.visible) {
        rain.m.position.set(camera.position.x, 0, camera.position.z);
        const p = rain.pos, ca = rain.geo.attributes.color.array;
        if (!rain.a0) { rain.a0 = new Float32Array(rain.n); for (let i = 0; i < rain.n; i++) rain.a0[i] = ca[i * 8 + 7]; }
        ganh.localToWorld(duC.set(0, 0, DU.z));
        const ox = rain.m.position.x, oz = rain.m.position.z;
        for (let i = 0; i < rain.n; i++) {
          const d = rain.sp[i] * dt, k = i * 6; p[k + 1] -= d; p[k + 4] -= d;
          if (p[k + 4] < -.2) { const l = p[k + 1] - p[k + 4]; p[k + 1] = 7.5 + Math.random(); p[k + 4] = p[k + 1] - l; }
          const wx = ox + p[k + 3], wz = oz + p[k + 5], y = p[k + 4], hx = -wx;
          let under = false;
          if (hx > AW.x0 && hx < AW.x1 && wz > AW.z0 && wz < AW.z1) under = y < awY(hx);
          else if (hx < -.75 && hx > -W && wz > 23.6 && wz < 29.4) under = y < 1.98 - .4286 * hx;
          else if (hx < BM.x1 && hx > BM.x0 && wz > BM.z0 && wz < BM.z1) under = y < bmY(hx);
          if (!under) { const dx = wx - duC.x, dz = wz - duC.z; under = dx * dx + dz * dz < DU.r * DU.r && y < DU.rim; }
          ca[i * 8 + 7] = under ? 0 : rain.a0[i];
        }
        rain.geo.attributes.position.needsUpdate = true; rain.geo.attributes.color.needsUpdate = true;
      }
      // giọt nước nhỏ từ mép mái, vành dù; tạnh mưa thì thưa dần rồi thôi
      if (!reduced) drips.forEach(D => {
        D.m.visible = dripK > .02; D.m.material.opacity = .55 * dripK;
        if (!D.m.visible) return;
        const p = D.pos;
        D.pts.forEach((q, i) => {
          const H = q[1] + .3, f = (t * D.sp[i] + D.ph[i] * H) % H, y = q[1] - f;
          p.set([q[0], Math.max(0, y), q[2], q[0], Math.max(0, y - .13), q[2]], i * 6);
        });
        D.geo.attributes.position.needsUpdate = true;
      });
      puffs.forEach(pf => {
        pf.t = (pf.t + dt / (pf.rise * 1.5)) % 1;
        const k = pf.t, base = pf.follow ? pf.follow.localToWorld(tmpV.copy(pf.at)) : pf.at;
        pf.s.position.set(base.x + pf.dx * pf.spread * k, base.y + pf.rise * k, base.z + pf.dz * pf.spread * k);
        const sz = pf.size * (.4 + k * 1.3); pf.s.scale.set(sz, sz, 1);
        pf.s.material.opacity = reduced ? pf.op * .4 : pf.op * Math.sin(k * Math.PI);
      });
      post.fin.uExpo.value = (SANG ? 1.1 : 1.15) * (1 - (st.fade || 0)) * (1 + st.cele * .08);
      if (post.bloom) post.bloom.strength = (SANG ? .18 : .62) + st.cele * .25; // buổi sáng nắng đã sáng, bớt lóa quanh áo trắng, tường trắng
      renderer.info.reset();
      // bóng tính cách một khung hình một lần (người, xe chuyển động chậm nên mắt không thấy trễ), các lượt vẽ trong khung dùng lại
      if (SHADOW) renderer.shadowMap.needsUpdate = (frameN++ & 1) === 0;
      probeStep(st, t);
      if (wetNow > .005) renderMirror(); // đường khô thì bỏ lượt vẽ phản chiếu cho nhẹ máy
      post.render(t);
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    }
    const tmpC = new T.Color(), stats = { calls: 0, tris: 0 };
    renderer.info.autoReset = false;
    function resize(w, h, dpr) {
      prNow = dpr;
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      post.setSize(w, h, dpr);
      W2 = Math.max(2, Math.round(w * dpr * .5)); H2 = Math.max(2, Math.round(h * dpr * .5));
      mirRT.setSize(W2, H2);
    }
    function setAtlas(c) { atlasTex.image = c; atlasTex.needsUpdate = true; }
    // biên dịch trước mọi vật liệu để lần vẽ đầu không khựng
    try { renderer.compile(scene, camera); } catch (e) { /* bỏ qua */ }
    window.__alley3d = { scene, world, post, ganh, people: () => people, seller: () => seller, moto, walker, probe, renderer }; // cho bộ kiểm thử
    return {
      renderer, render, resize, setAtlas,
      info: () => ({ calls: stats.calls, tris: stats.tris, placed: placed.length, cats: cats.map(a => [+a.x.toFixed(2), +a.z.toFixed(2), +a.v.toFixed(2)]), wet: +wetNow.toFixed(2), people: people.length + (seller ? 1 : 0), pr: prNow, rain: +rainK.toFixed(2), drip: +dripK.toFixed(2),
        moto: moto.st + (moto.rider ? '' : '-chua-tai') + ' ' + moto.z.toFixed(1), walker: walker.st + (walker.p ? '' : '-chua-tai') + ' ' + walker.z.toFixed(1), probe: !!(probe && probe.out), shadow: SHADOW }),
      // người, xe đang đi trong hẻm (hệ hem360) cho phần va chạm và tiếng xe ở hem360.js
      dyn: () => ({ bike: moto.st === 'wait' || !moto.rider ? null : { x: moto.x, z: moto.z, h: moto.h, v: moto.v, honk: moto.honk }, walker: walker.p && walker.p.wrap.visible ? { x: walker.x, z: walker.z } : null }),
      dispose() { renderer.dispose(); }
    };
  }
  window.HemAlley3D = { create };
})();
