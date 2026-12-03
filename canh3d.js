/* Đồ nghề 3D dùng chung cho hẻm thu nhỏ ở đầu trang (hem3d.js) và hẻm 360° (hem360-3d.js).
   - Mô hình quét từ đồ thật (.glb trong assets/3d/models, giấy phép CC BY, ghi công ở hồ sơ mục 11): tải một lần,
     sửa vật liệu, cắt phần nền dính theo lúc quét, rồi thu về đúng kích thước thật.
   - Vật liệu ảnh thật (assets/3d/tex, Poly Haven CC0): màu, độ gồ ghề (normal), độ nhám.
   - Ánh sáng môi trường (assets/3d/env/sang.hdr buổi sáng, dem.hdr bản đêm; Poly Haven CC0): phản chiếu trên kính, vũng nước, kim loại.
   - Hậu kỳ như máy quay: quầng sáng quanh đèn (bloom), nhòe trên dưới kiểu tilt-shift, tông màu phim, hạt nhiễu,
     viền tối. Vẽ vào ảnh trung gian dải động cao (half float), tự lùi về cách vẽ thường nếu máy không hỗ trợ.
   - Mở trang bằng file:// thì trình duyệt chặn tải tư liệu: Canh3D.ok = false, hai cảnh tự dùng hình dựng bằng code. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const BASE = 'assets/3d/';
  const C = window.Canh3D = { T, ok: location.protocol !== 'file:' && !!T.GLTFLoader };
  const lin = v => Math.pow(v, 2.2);
  C.linColor = hex => { const c = new T.Color(hex); return c.setRGB(lin(c.r), lin(c.g), lin(c.b)); };

  /* ---------- vật liệu ảnh thật ---------- */
  const texL = new T.TextureLoader(), texCache = {};
  C.tex = function (file, srgb) {
    const key = file + (srgb ? '|s' : '');
    if (texCache[key]) return texCache[key];
    const t = texL.load(BASE + 'tex/' + file);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.encoding = T.sRGBEncoding;
    return (texCache[key] = t);
  };
  // name: tên bộ ảnh (vd 'nhua-duong'); o: { color, roughness, metalness, normal, rough (có ảnh độ nhám), env }
  C.pbr = function (name, o) {
    o = o || {};
    const m = new T.MeshStandardMaterial({
      color: o.color != null ? o.color : 0xffffff, roughness: o.roughness != null ? o.roughness : .9, metalness: o.metalness || 0,
      map: C.ok ? C.tex(name + '-diff.jpg', true) : null, normalMap: C.ok ? C.tex(name + '-nor.jpg') : null,
      envMapIntensity: o.env != null ? o.env : .18
    });
    if (m.normalMap) m.normalScale.set(o.normal || 1, o.normal || 1);
    if (o.rough && C.ok) m.roughnessMap = C.tex(name + '-rough.jpg');
    return m;
  };
  // gán tọa độ ảnh theo mét thật cho hình hộp / mặt phẳng / khối đùn: ảnh không bị kéo giãn theo kích thước vật
  C.uv = function (geo, perMeter, keep) {
    const p = geo.attributes.position, n = geo.attributes.normal, s = perMeter || 1, old = geo.attributes.uv;
    if (!n) geo.computeVertexNormals();
    const nn = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      if (keep && old && keep(nn.getX(i), nn.getY(i), nn.getZ(i))) { uv[i * 2] = old.getX(i); uv[i * 2 + 1] = old.getY(i); continue; }
      const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
      let u, v;
      if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
      uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return geo;
  };

  /* ---------- ánh sáng môi trường ---------- */
  const envP = {};
  // name: 'sang' (mặc định, phố buổi sáng có nắng) hoặc 'dem'
  C.env = function (renderer, name) {
    if (!C.ok || !T.RGBELoader) return Promise.resolve(null);
    name = name || 'sang';
    if (envP[name]) return envP[name];
    return (envP[name] = new Promise(res => {
      new T.RGBELoader().load(BASE + 'env/' + name + '.hdr', hdr => {
        try { const pm = new T.PMREMGenerator(renderer); const t = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose(); res(t); } catch (e) { res(null); }
      }, undefined, () => res(null));
    }));
  };

  /* ---------- mô hình quét ---------- */
  const gltfL = C.ok ? new T.GLTFLoader() : null, raw = {};
  // bỏ các tam giác không thỏa keep(cx, cy, cz) (tọa độ trọng tâm trong không gian gốc của mô hình)
  function crop(root, keep) {
    root.updateMatrixWorld(true);
    const v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      const n = idx ? idx.count : pos.count, out = [];
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        v.fromBufferAttribute(pos, i0).applyMatrix4(o.matrixWorld);
        a.fromBufferAttribute(pos, i1).applyMatrix4(o.matrixWorld);
        b.fromBufferAttribute(pos, i2).applyMatrix4(o.matrixWorld);
        v.add(a).add(b).multiplyScalar(1 / 3);
        if (keep(v.x, v.y, v.z)) out.push(i0, i1, i2);
      }
      o.geometry = compact(g, out);
    });
  }
  // chỉ giữ các đỉnh còn dùng: khung bao (và kích thước thật) tính đúng phần còn lại
  function compact(g, tri) {
    const map = new Map(), order = [];
    const idx = tri.map(i => { let j = map.get(i); if (j === undefined) { j = order.length; map.set(i, j); order.push(i); } return j; });
    const ng = new T.BufferGeometry();
    Object.keys(g.attributes).forEach(name => {
      const a = g.attributes[name], k = a.itemSize, arr = new Float32Array(order.length * k);
      const get = [a.getX, a.getY, a.getZ, a.getW];
      order.forEach((src, n) => { for (let c = 0; c < k; c++) arr[n * k + c] = get[c].call(a, src); });
      ng.setAttribute(name, new T.BufferAttribute(arr, k));
    });
    ng.setIndex(idx);
    return ng;
  }
  // mặt phẳng chiếm nhiều diện tích nhất (đếm theo diện tích tam giác, vì mặt phẳng sau khi giảm lưới còn rất ít đỉnh)
  function groundPlane(root) {
    root.updateMatrixWorld(true);
    const cs = [], ar = [], A = new T.Vector3(), B = new T.Vector3(), Cc = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : p.count;
      for (let i = 0; i < n; i += 3) {
        A.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld);
        B.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(o.matrixWorld);
        Cc.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(o.matrixWorld);
        const area = e1.subVectors(B, A).cross(e2.subVectors(Cc, A)).length() / 2;
        cs.push(A.clone().add(B).add(Cc).multiplyScalar(1 / 3)); ar.push(area);
      }
    });
    if (cs.length < 50) return null;
    const bb = new T.Box3().setFromPoints(cs), tol = (bb.max.y - bb.min.y) * .02;
    let best = null, bestA = 0, seed = 11, tot = 0;
    const cum = ar.map(a => (tot += a));
    const pick = () => { const r = (seed = (seed * 16807) % 2147483647) / 2147483647 * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; } return cs[lo]; };
    for (let it = 0; it < 400; it++) {
      const a = pick(), b = pick(), c = pick();
      const n = e1.subVectors(b, a).cross(e2.subVectors(c, a));
      if (n.lengthSq() < 1e-12) continue;
      n.normalize(); if (n.y < 0) n.negate();
      if (n.y < .7) continue;
      const d = n.dot(a); let s = 0;
      for (let i = 0; i < cs.length; i++) if (Math.abs(n.dot(cs[i]) - d) < tol) s += ar[i];
      if (s > bestA) { bestA = s; best = { n: n.clone(), d }; }
    }
    return best;
  }
  function alignX(root) {
    root.updateMatrixWorld(true);
    let n = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0;
    const v = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); n++; mx += v.x; mz += v.z; xx += v.x * v.x; zz += v.z * v.z; xz += v.x * v.z; }
    });
    if (!n) return;
    mx /= n; mz /= n; xx = xx / n - mx * mx; zz = zz / n - mz * mz; xz = xz / n - mx * mz;
    const ang = .5 * Math.atan2(2 * xz, xx - zz);
    root.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ang));
  }
  function boxOf(o) { o.updateMatrixWorld(true); return new T.Box3().setFromObject(o); }
  // sửa riêng từng mô hình: vật liệu xuất sai, nền dính theo
  const FIX = {
    comtam(root) {
      root.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (m.emissiveMap && !m.map) { m.map = m.emissiveMap; m.emissiveMap = null; m.emissive.setRGB(0, 0, 0); m.color.setRGB(1, 1, 1); }
        m.roughness = .55; m.metalness = 0;
      });
      // giữ dĩa cơm và chén canh, bỏ mặt bàn và giấy lót quét dính theo (vị trí đo trên ảnh nhìn từ trên xuống)
      const bb = boxOf(root), sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
      const at = (u, v) => [bb.min.x + u * sx, bb.min.z + v * sz];
      const plate = at(.77, .57), bowl = at(.39, .66);
      crop(root, (x, y, z) => Math.hypot(x - plate[0], z - plate[1]) < .127 || Math.hypot(x - bowl[0], z - bowl[1]) < .05);
    },
    cub(root) {
      // nền gạch quét dính theo nằm nghiêng: dò mặt phẳng lớn nhất (RANSAC), bỏ mọi thứ sát mặt đó, rồi dựng xe thẳng lại
      const pl = groundPlane(root);
      if (pl) {
        const bb = boxOf(root), tol = (bb.max.y - bb.min.y) * .035;
        crop(root, (x, y, z) => pl.n.x * x + pl.n.y * y + pl.n.z * z - pl.d > tol);
        root.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(pl.n, new T.Vector3(0, 1, 0)));
      }
      root.traverse(o => { if (o.isMesh) { o.material.roughness = .5; o.material.metalness = .1; } });
    },
    caphe(root) {
      root.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (m.transparent || m.opacity < 1 || (m.name || '').match(/material_[12]/)) {
          o.material = new T.MeshPhysicalMaterial({ color: 0xf4fbff, roughness: .04, metalness: 0, transparent: true, opacity: .16, depthWrite: false, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: .03, side: T.DoubleSide });
          o.renderOrder = 3;
        } else { m.roughness = .3; }
      });
    },
    banhmi(root) {
      alignX(root);
      root.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        if (m.transparent) { m.transparent = false; m.alphaTest = .45; m.depthWrite = true; }
        m.roughness = Math.max(m.roughness, .55);
      });
    },
    hutieu(root) { root.traverse(o => { if (o.isMesh && o.material.emissiveMap) o.material.emissiveIntensity = .15; }); },
    // Honda Super Cub 125 dựng tay (thay bản quét cũ loang lổ): sơn bóng, kim loại vừa phải, trục dài về trục x
    xecub(root) {
      // tệp gốc dựng xe bằng hoạt ảnh; không chạy hoạt ảnh thì xe nằm nghiêng: xoay nút thân xe cho đứng trên hai bánh,
      // rồi quay đầu xe (đang hướng −z) về +x cho giống các mô hình khác
      root.traverse(o => { if (o.name === 'pCylinder12001') o.rotation.set(-Math.PI / 2, 0, 0); });
      root.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2));
      root.traverse(o => {
        if (!o.isMesh) return;
        const m = o.material;
        m.roughness = Math.min(m.roughness != null ? m.roughness : .5, .45); m.metalness = Math.min(m.metalness || 0, .45);
      });
    },
    // Vespa PX125 quét từ xe thật: tệp gốc không có pháp tuyến và để vật liệu "không nhận sáng" (sáng như ban ngày giữa đêm),
    // nên tính lại pháp tuyến và đổi sang vật liệu PBR để xe ăn đèn hẻm, in bóng trên mặt đường ướt
    vespa(root) {
      alignX(root);
      root.traverse(o => {
        if (!o.isMesh) return;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        const old = o.material;
        o.material = new T.MeshStandardMaterial({ map: old.map || null, roughness: .38, metalness: .12, side: T.DoubleSide });
      });
    },
    xebanhmi(root) { root.traverse(o => { if (o.isMesh && o.material.transparent) { o.material.depthWrite = false; o.renderOrder = 2; } }); }
  };
  C.load = function (name) {
    if (!gltfL) return Promise.reject(new Error('no-gltf'));
    if (!raw[name]) raw[name] = new Promise((res, rej) => gltfL.load(BASE + 'models/' + name + '.glb', g => {
      const root = g.scene;
      try { if (FIX[name]) FIX[name](root); } catch (e) { console.warn('Canh3D fix', name, e); }
      // đặt gốc: giữa đáy mô hình
      const bb = boxOf(root), c = bb.getCenter(new T.Vector3());
      const wrap = new T.Group(); root.position.sub(new T.Vector3(c.x, bb.min.y, c.z)); wrap.add(root);
      wrap.userData.size = bb.getSize(new T.Vector3());
      res(wrap);
    }, undefined, rej));
    return raw[name];
  };
  // bản sao đã thu về kích thước: by = 'x' | 'y' | 'z' | 'max' (cạnh nào dài đúng `size` mét)
  C.get = function (name, size, by, shadow) {
    return C.load(name).then(src => {
      const o = src.clone(true), s = src.userData.size;
      const ref = by === 'x' ? s.x : by === 'y' ? s.y : by === 'z' ? s.z : Math.max(s.x, s.y, s.z);
      const k = size / (ref || 1);
      const g = new T.Group(); o.scale.setScalar(k); g.add(o);
      g.userData.size = s.clone().multiplyScalar(k);
      o.traverse(m => { if (m.isMesh) { m.castShadow = !!shadow; m.receiveShadow = !!shadow; } });
      return g;
    });
  };

  /* ---------- không khí đêm: dùng chung cho hai cảnh ----------
     Toàn bộ vẽ bằng code, không cần tải thêm gì, và rẻ cho máy: cộng sáng (additive), không ghi chiều sâu,
     không thêm đèn thật (mỗi đèn thật làm mọi bề mặt tốn thêm một lượt tính). */
  const FX = C.fx = {};
  function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  // vệt sáng tròn rất mềm (gần hình chuông): vũng sáng trên mặt đường, quầng đèn hắt lên tường
  let softTex = null;
  FX.soft = function () {
    if (softTex) return softTex;
    softTex = new T.CanvasTexture(cv(128, 128, (g, w) => {
      const img = g.createImageData(w, w);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
        const dx = (x + .5) / w * 2 - 1, dy = (y + .5) / w * 2 - 1, r = Math.min(1, Math.sqrt(dx * dx + dy * dy));
        const a = Math.exp(-r * r * 4.2) * (1 - r * r);
        const i = (y * w + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
      }
      g.putImageData(img, 0, 0);
    }));
    return softTex;
  };
  // vật liệu cộng sáng cho vũng sáng / quầng: color tính theo năng lượng tuyến tính (có thể > 1 để quầng bloom bắt)
  FX.glowMat = function (color, k, o) {
    const c = new T.Color(color).convertSRGBToLinear().multiplyScalar(k == null ? 1 : k);
    return new T.MeshBasicMaterial(Object.assign({ map: FX.soft(), color: c, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, o || {}));
  };
  // nón ánh sáng tỏa xuống từ bóng đèn trong không khí ẩm: sáng ở đỉnh, tắt dần xuống dưới, mờ ở viền (nhìn nghiêng thì mỏng)
  FX.coneMat = function (color, k) {
    const c = new T.Color(color).convertSRGBToLinear();
    return new T.ShaderMaterial({
      uniforms: { uColor: { value: c }, uInt: { value: k == null ? .12 : k } },
      vertexShader: `varying float vH; varying vec3 vN, vV;
void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uInt; varying float vH; varying vec3 vN, vV;
void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.); float a = f * pow(clamp(vH, 0., 1.), 1.7) * uInt; gl_FragColor = vec4(uColor * max(a, 0.), 1.); }`,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
  };
  // hình nón mở đáy, đỉnh ở gốc tọa độ, loe xuống dưới (đặt rồi dịch tới bóng đèn)
  FX.coneGeo = function (r, h) { const g = new T.CylinderGeometry(r * .06, r, h, 20, 1, true); g.translate(0, -h / 2, 0); return g; };
  // sương mỏng: tấm đứng có vân nhiễu trôi chậm; lại gần thì tan để khỏi thấy mép tấm
  FX.hazeMat = function (color, k) {
    return new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(color).convertSRGBToLinear() }, uInt: { value: k == null ? .05 : k }, uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying float vD;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uInt, uTime; varying vec2 vUv; varying float vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 p = vUv * vec2(3., 2.) + vec2(uTime * .02, -uTime * .012);
  float v = n(p) * .55 + n(p * 2.3 + 4.1) * .3 + n(p * 5.1 - 2.7) * .15;
  float edge = smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x) * smoothstep(0., .18, vUv.y) * smoothstep(1., .45, vUv.y);
  float a = v * v * edge * uInt * smoothstep(1.2, 4.5, vD);
  gl_FragColor = vec4(uColor * a, 1.);
}`,
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide
    });
  };
  // biển neon: chữ ống neon (quầng màu loang, lõi trắng nóng) trên tấm nền tối; trả về ảnh để làm emissiveMap
  FX.neon = function (lines, o) {
    o = o || {};
    const W = o.w || 512, H = o.h || 256, col = o.color || '#ff3d8b';
    return new T.CanvasTexture(cv(W, H, (g) => {
      g.fillStyle = o.bg || '#07070a'; g.fillRect(0, 0, W, H);
      if (o.frame !== false) { g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 18; g.strokeRect(14, 14, W - 28, H - 28); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const n = lines.length;
      lines.forEach((t, i) => {
        let s = o.size || Math.min(H / n * .62, 120);
        const fam = o.font || '"Anton","Be Vietnam Pro",sans-serif';
        do { g.font = `${s}px ${fam}`; s -= 4; } while (g.measureText(t).width > W * .84 && s > 16);
        const y = H * (i + .5) / n;
        // ba lớp: quầng rộng, ống màu, lõi trắng
        g.shadowColor = col; g.shadowBlur = 30; g.lineWidth = Math.max(3, s * .09); g.strokeStyle = col; g.strokeText(t, W / 2, y);
        g.shadowBlur = 12; g.fillStyle = col; g.fillText(t, W / 2, y);
        g.shadowBlur = 0; g.lineWidth = Math.max(1.5, s * .03); g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(t, W / 2, y);
      });
    }));
  };
  // dấu vết đời sống trên tường (một tấm atlas 1024×512): vệt nước loang, rêu chân tường, giấy "khoan cắt bê tông", quảng cáo rách
  let grime = null;
  FX.grime = function () {
    if (grime) return grime;
    let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const c = cv(1024, 512, (g) => {
      // 0: vệt nước chảy dọc (0..256 x 0..512)
      for (let k = 0; k < 9; k++) {
        const x = 20 + r() * 216, w = 6 + r() * 26, len = 160 + r() * 340;
        const gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, 'rgba(20,16,10,.55)'); gr.addColorStop(.6, 'rgba(20,16,10,.25)'); gr.addColorStop(1, 'rgba(20,16,10,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w * .6, len); g.lineTo(x + w * .3, len); g.closePath(); g.fill();
      }
      // 1: rêu, ẩm chân tường (256..768 x 384..512), loang không đều
      for (let k = 0; k < 900; k++) {
        const x = 256 + r() * 512, top = 384 + Math.pow(r(), .5) * 128, rad = 4 + r() * 14;
        const gr = g.createRadialGradient(x, top, 0, x, top, rad); gr.addColorStop(0, `rgba(${18 + r() * 20},${28 + r() * 26},${12 + r() * 10},.28)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - rad, top - rad, rad * 2, rad * 2);
      }
      // 2..5: giấy dán quảng cáo (256..1024 x 0..384), mỗi ô 192×192
      const ads = [['KHOAN CẮT', 'BÊ TÔNG', '0903.xxx.xxx', '#fff7d6', '#c8201a'], ['THÔNG CỐNG', 'HÚT HẦM CẦU', '0918.xxx.xxx', '#f4f4ee', '#1f4fa8'],
        ['CHO THUÊ', 'PHÒNG', 'LH 0938.xxx', '#ffe14a', '#17140f'], ['SỬA MÁY LẠNH', 'TẠI NHÀ', '0909.xxx.xxx', '#dfeee6', '#1d6b3a']];
      ads.forEach(([a, b, ph, bg, fg], i) => {
        const x0 = 256 + (i % 4) * 192, y0 = 0;
        g.save(); g.translate(x0 + 96, y0 + 96); g.rotate((r() - .5) * .12);
        g.fillStyle = bg; g.fillRect(-80, -70, 160, 140);
        g.fillStyle = fg; g.textAlign = 'center'; g.font = '700 26px "Be Vietnam Pro",sans-serif'; g.fillText(a, 0, -30); g.fillText(b, 0, 2);
        g.font = '800 22px "Be Vietnam Pro",sans-serif'; g.fillText(ph, 0, 44);
        // giấy cũ: ố vàng, rách góc
        g.fillStyle = 'rgba(120,90,40,.18)'; for (let k = 0; k < 30; k++) g.fillRect(-80 + r() * 150, -70 + r() * 130, 6 + r() * 14, 4 + r() * 10);
        g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(80, 70); g.lineTo(80 - 20 - r() * 30, 70); g.lineTo(80, 70 - 20 - r() * 30); g.fill();
        g.restore(); g.globalCompositeOperation = 'source-over';
      });
      // 6: mảng vữa bong tróc, lộ gạch (256..512 x 192..384)
      g.save(); g.beginPath();
      for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, rr = 70 + r() * 40; g.lineTo(384 + Math.cos(a) * rr, 288 + Math.sin(a) * rr * .7); }
      g.closePath(); g.clip();
      g.fillStyle = '#7a3e2a'; g.fillRect(256, 192, 256, 192);
      g.strokeStyle = 'rgba(40,30,25,.8)'; g.lineWidth = 3;
      for (let y = 196; y < 384; y += 16) { g.beginPath(); g.moveTo(256, y); g.lineTo(512, y); g.stroke(); for (let x = 256 + ((y / 16) % 2) * 22; x < 512; x += 44) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); } }
      g.restore();
    });
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    // ô trong atlas: [u0, v0, u1, v1] theo tỉ lệ 0..1 (v tính từ dưới lên)
    const R = (x0, y0, x1, y1) => [x0 / 1024, 1 - y1 / 512, x1 / 1024, 1 - y0 / 512];
    grime = { tex: t, streak: R(0, 0, 256, 512), moss: R(256, 384, 768, 512), ad: i => R(256 + (i % 4) * 192 + 8, 8, 256 + (i % 4) * 192 + 184, 184), brick: R(276, 200, 492, 376) };
    return grime;
  };

  /* ---------- hậu kỳ ---------- */
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const TILT = {
    uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2(1, 0) }, uCenter: { value: .5 }, uBand: { value: .18 }, uAmt: { value: 0 } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uCenter, uBand, uAmt; varying vec2 vUv;
void main(){
  float k = smoothstep(uBand, uBand + .32, abs(vUv.y - uCenter)) * uAmt;
  vec2 o1 = uDir * k * 1.3846, o2 = uDir * k * 3.2308;
  vec4 s = texture2D(tDiffuse, vUv) * .2270;
  s += (texture2D(tDiffuse, vUv + o1) + texture2D(tDiffuse, vUv - o1)) * .3162;
  s += (texture2D(tDiffuse, vUv + o2) + texture2D(tDiffuse, vUv - o2)) * .0703;
  gl_FragColor = s;
}`
  };
  /* nhòe kiểu ống kính (tilt-shift như chụp mô hình thu nhỏ): một lượt, 48 mẫu rải theo vòng xoắn góc vàng trong một hình tròn
     nên điểm sáng nhỏ ở vùng nhòe loang thành đốm tròn đều như ống kính thật (bokeh). Bán kính nhòe tăng dần ra xa dải nét.
     Mẫu sáng được tính nặng hơn để đèn nổi thành đĩa sáng; mẫu nét hơn chỗ đang vẽ thì chỉ lấy khi đốm của nó phủ tới. */
  const BOKEH = {
    uniforms: { tDiffuse: { value: null }, uTexel: { value: new T.Vector2(1, 1) }, uCenter: { value: .5 }, uBand: { value: .18 }, uAmt: { value: 0 } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uCenter, uBand, uAmt; varying vec2 vUv;
float coc(float y) { return smoothstep(uBand, uBand + .36, abs(y - uCenter)) * uAmt; }
void main(){
  vec4 c0 = texture2D(tDiffuse, vUv);
  float rad = coc(vUv.y);
  if (rad < .6) { gl_FragColor = c0; return; }
  vec3 acc = c0.rgb; float ws = 1.;
  for (int i = 0; i < 48; i++) {
    float fi = float(i) + .5, rr = sqrt(fi / 48.) * rad, a = fi * 2.39996323;
    vec2 o = vec2(cos(a), sin(a)) * rr * uTexel;
    vec3 s = texture2D(tDiffuse, vUv + o).rgb;
    float cover = smoothstep(rr - 1.5, rr + .5, coc(vUv.y + o.y) + .75);
    float l = dot(s, vec3(.2126, .7152, .0722));
    float w = cover * (1. + 5. * smoothstep(.7, 2.6, l));
    acc += s * w; ws += w;
  }
  gl_FragColor = vec4(acc / ws, 1.);
}`
  };
  const FINAL = {
    uniforms: { tDiffuse: { value: null }, uExpo: { value: 1 }, uVig: { value: .5 }, uGrain: { value: .035 }, uCA: { value: .006 }, uTime: { value: 0 },
      uRes: { value: new T.Vector2(1, 1) }, uLift: { value: new T.Color(0x0d0f12) }, uWarm: { value: .5 }, uSat: { value: 1.05 } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uExpo, uVig, uGrain, uCA, uTime, uWarm, uSat; uniform vec2 uRes; uniform vec3 uLift; varying vec2 vUv;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 toSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main(){
  vec2 d = vUv - .5;
  float ca = uCA * dot(d, d) * 4.;
  vec3 c = vec3(texture2D(tDiffuse, vUv - d * ca).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + d * ca).b);
  c = aces(c * uExpo);
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, uSat);
  // bóng tối hơi xanh lạnh, vùng sáng ngả vàng ấm như đèn sợi đốt
  c *= mix(vec3(.93, .99, 1.07), vec3(1.07, 1., .9), mix(.5, smoothstep(.05, .6, l), uWarm));
  c *= mix(1., smoothstep(1.05, .2, length(d * vec2(1., .85))), uVig);
  c = toSrgb(clamp(c, 0., 1.));
  // đen nâng lên đúng màu nền trang: cảnh liền với trang, không lộ mép
  c = uLift + c * (1. - uLift);
  float n = fract(sin(dot(vUv * uRes + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - .5) * uGrain;
  gl_FragColor = vec4(c, 1.);
}`
  };
  /* ---------- hậu kỳ bằng thư viện (assets/vendor/postfx.min.js) ----------
     - N8AO: bóng tiếp xúc tính trên ảnh độ sâu (ambient occlusion): góc tường, gầm xe, chân ghế, chỗ đồ vật chạm
       nhau tối lại như ngoài đời, đồ vật thôi trông như lơ lửng.
     - pmndrs postprocessing: quầng sáng lấy mẫu nhiều tầng (mipmap blur) mềm và loang tự nhiên hơn, khử răng cưa SMAA
       cho dây điện, song sắt khi máy không bật khử răng cưa phần cứng.
     Các lớp tilt-shift và tông phim tự viết ở trên vẫn giữ nguyên, chỉ chạy trong bộ ghép mới.
     Thiếu thư viện, máy chỉ có WebGL1, hay thêm ?pp=0 vào địa chỉ thì dùng lại bộ hậu kỳ cũ bên dưới. */
  const VS_FS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  function modernPost(PP, renderer, scene, camera, o) {
    if (!renderer.capabilities.isWebGL2) return null;
    const comp = new PP.EffectComposer(renderer, { frameBufferType: T.HalfFloatType, multisampling: o.msaa ? 4 : 0, stencilBuffer: !!o.stencil });
    comp.addPass(new PP.RenderPass(scene, camera));
    let ao = null;
    if (o.ao) {
      ao = new PP.N8AOPostPass(scene, camera, 2, 2);
      Object.assign(ao.configuration, { aoRadius: o.ao[0], distanceFalloff: o.ao[1], intensity: o.ao[2], color: new T.Color(0, 0, 0), gammaCorrection: false, halfRes: !!o.aoHalf,
        // sương, nón sáng, quầng neon là vật trong suốt: vẽ lại sau bóng tiếp xúc để chúng không bị tối theo góc tường phía sau
        transparencyAware: true });
      if (ao.setQualityMode) ao.setQualityMode(o.aoQuality || 'Medium');
      comp.addPass(ao);
    }
    // lọc điểm ảnh hỏng: một điểm NaN/vô cực (vd phép tính ánh sáng ở mép một vật) đi vào quầng sáng nhiều tầng
    // sẽ loang ra làm đen cả khung hình; thay nó bằng 0 và chặn trần độ sáng ở mức dải động cao vẫn dùng được
    {
      const m = new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null } }, vertexShader: VS_FS, depthTest: false, depthWrite: false,
        fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
void main(){ vec4 c = texture2D(tDiffuse, vUv);
  // so sánh với NaN luôn ra sai nên điểm ảnh hỏng không lọt qua (cách này không bị trình biên dịch D3D bỏ như isnan)
  bool ok = c.r >= 0. && c.g >= 0. && c.b >= 0. && c.r < 1e4 && c.g < 1e4 && c.b < 1e4;
  gl_FragColor = ok ? vec4(min(c.rgb, vec3(24.)), 1.) : vec4(0., 0., 0., 1.); }` });
      comp.addPass(new PP.ShaderPass(m, 'tDiffuse'));
    }
    let bloomFx = null;
    if (o.bloom) {
      bloomFx = new PP.BloomEffect({ mipmapBlur: true, intensity: o.bloom[0] * 1.4, luminanceThreshold: o.bloom[2] * .95, luminanceSmoothing: .3, radius: .78, levels: 8 });
      comp.addPass(new PP.EffectPass(camera, bloomFx));
    }
    const shaderPass = def => {
      const m = new T.ShaderMaterial({ uniforms: T.UniformsUtils.clone(def.uniforms), vertexShader: VS_FS, fragmentShader: def.fragmentShader, depthTest: false, depthWrite: false });
      return { pass: new PP.ShaderPass(m, 'tDiffuse'), u: m.uniforms };
    };
    let th = null, tv = null, bk = null;
    if (o.tilt === 'bokeh') { bk = shaderPass(BOKEH); comp.addPass(bk.pass); }
    else if (o.tilt) { th = shaderPass(TILT); tv = shaderPass(TILT); comp.addPass(th.pass); comp.addPass(tv.pass); }
    const fin = shaderPass(FINAL); comp.addPass(fin.pass);
    // không có khử răng cưa phần cứng thì khử bằng SMAA, sau khi đã ra ảnh cuối (dải sáng thấp, đúng chỗ SMAA làm tốt nhất)
    if (!o.msaa) comp.addPass(new PP.EffectPass(camera, new PP.SMAAEffect({ preset: PP.SMAAPreset.HIGH, edgeDetectionMode: PP.EdgeDetectionMode.COLOR })));
    if (o.lift != null) fin.u.uLift.value.set(o.lift);
    if (o.expo) fin.u.uExpo.value = o.expo;
    renderer.toneMapping = T.NoToneMapping; renderer.outputEncoding = T.LinearEncoding;
    const k = 1.4;
    return {
      comp, ao, fin: fin.u, tilt: th ? th.u : bk ? bk.u : null, modern: true,
      // giữ cách gọi cũ: post.bloom.strength = …
      bloom: bloomFx ? { get strength() { return bloomFx.intensity / k; }, set strength(v) { bloomFx.intensity = v * k; } } : null,
      // amt: với nhòe ống kính là bán kính đốm lớn nhất tính bằng điểm ảnh; với tilt-shift cũ là bước lấy mẫu
      setTilt(center, band, amt) { [th, tv, bk].forEach(p => { if (!p) return; p.u.uCenter.value = center; p.u.uBand.value = band; p.u.uAmt.value = amt; }); },
      bokeh: !!bk,
      setSize(w, h, pr) {
        comp.setSize(w, h, false);
        const W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr));
        if (th) { th.u.uDir.value.set(1 / W, 0); tv.u.uDir.value.set(0, 1 / H); }
        if (bk) bk.u.uTexel.value.set(1 / W, 1 / H);
        fin.u.uRes.value.set(W, H);
      },
      render(t) { fin.u.uTime.value = t || 0; comp.render(); }
    };
  }

  // o: { bloom: [độ mạnh, bán kính, ngưỡng], ao: [bán kính, độ tắt theo khoảng cách, cường độ], tilt: true, msaa: true, lift: 0x.., expo }
  C.post = function (renderer, scene, camera, o) {
    o = o || {};
    const PP = window.PPFX;
    if (PP && !/[?&]pp=0/.test(location.search)) {
      try { const api = modernPost(PP, renderer, scene, camera, o); if (api) return api; } catch (e) { console.warn('Canh3D post (thư viện)', e); }
    }
    const gl2 = renderer.capabilities.isWebGL2;
    const half = gl2 || !!renderer.extensions.get('EXT_color_buffer_half_float');
    if (!T.EffectComposer || !T.RenderPass || !T.ShaderPass || !half) return null;
    try {
      const rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: gl2 && o.msaa ? 4 : 0, stencilBuffer: !!o.stencil });
      const comp = new T.EffectComposer(renderer, rt);
      comp.addPass(new T.RenderPass(scene, camera));
      let bloom = null;
      if (T.UnrealBloomPass && o.bloom) { bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), o.bloom[0], o.bloom[1], o.bloom[2]); comp.addPass(bloom); }
      let th = null, tv = null, bk = null;
      if (o.tilt === 'bokeh') { bk = new T.ShaderPass(BOKEH); comp.addPass(bk); }
      else if (o.tilt) { th = new T.ShaderPass(TILT); tv = new T.ShaderPass(TILT); comp.addPass(th); comp.addPass(tv); }
      const fin = new T.ShaderPass(FINAL); comp.addPass(fin);
      if (o.lift != null) fin.uniforms.uLift.value.set(o.lift);
      if (o.expo) fin.uniforms.uExpo.value = o.expo;
      renderer.toneMapping = T.NoToneMapping; renderer.outputEncoding = T.LinearEncoding;
      const api = {
        comp, bloom, fin: fin.uniforms, tilt: th ? th.uniforms : bk ? bk.uniforms : null, bokeh: !!bk,
        setTilt(center, band, amt) { [th, tv, bk].forEach(p => { if (!p) return; p.uniforms.uCenter.value = center; p.uniforms.uBand.value = band; p.uniforms.uAmt.value = amt; }); },
        setSize(w, h, pr) {
          comp.setPixelRatio(pr); comp.setSize(w, h);
          const W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr));
          if (th) { th.uniforms.uDir.value.set(1 / W, 0); tv.uniforms.uDir.value.set(0, 1 / H); }
          if (bk) bk.uniforms.uTexel.value.set(1 / W, 1 / H);
          fin.uniforms.uRes.value.set(W, H);
        },
        render(t) { fin.uniforms.uTime.value = t || 0; comp.render(); }
      };
      return api;
    } catch (e) { console.warn('Canh3D post', e); return null; }
  };
})();
