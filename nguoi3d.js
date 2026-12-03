/* Người trong hai cảnh 3D (hẻm thu nhỏ đầu trang và hẻm 360°): tải mô hình người có khung xương, sửa vật liệu, chỉnh cỡ,
   đặt chân chạm đất, chạy hoạt ảnh, và mượn hoạt ảnh của mô hình khác (chuyển khung xương, "retarget").
   - Tên xương mỗi nơi một kiểu (Mixamo: mixamorig:LeftUpLeg; Renderpeople: upperleg_l; Sketchfab thêm số đuôi _12):
     canon() đưa về một tên chung (leftupleg) để ghép xương của hai người với nhau.
   - Chuyển hoạt ảnh: lấy độ xoay của từng xương so với tư thế gốc của người mẫu, theo hệ thế giới, rồi đặt sang xương cùng
     tên của người nhận. Hai người có tư thế gốc khác nhau (dang tay chữ T hay chữ A) thì bù thêm phép xoay đưa hướng từng
     đoạn tay chân của người nhận về đúng hướng của người mẫu. Hông giữ nhịp nhấp nhô, bỏ phần tiến về trước.
   - Vật liệu: nhiều tệp để cả quần áo ở chế độ trong suốt (thấy xuyên qua chân, lộn thứ tự vẽ): chỉ tóc, mi mắt mới được
     cắt theo độ trong; còn lại vẽ đặc. Tất cả mô hình người: CC BY, ghi công ở hồ sơ mục 11. */
(function () {
  'use strict';
  const T = window.THREE;
  if (!T || !T.GLTFLoader || !T.SkeletonUtils || location.protocol === 'file:') { window.Nguoi3D = { ok: false }; return; }
  const BASE = 'assets/3d/models/nguoi/';
  const loader = new T.GLTFLoader(), texL = new T.TextureLoader(), cache = {};
  const load = f => cache[f] || (cache[f] = new Promise((res, rej) => loader.load(BASE + f + '.glb', res, undefined, rej)));
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- tên xương chung ---------- */
  // Renderpeople (hip, spine_01, upperarm_l…), Daz Genesis 8 (hip, abdomenLower, lShldrBend…), khung có Pelvis/Spine3 (bản dựng tay)
  const RP = { hip: 'hips', pelvis: 'hips', spine_01: 'spine', spine_02: 'spine1', spine_03: 'spine2', neck: 'neck', neck_01: 'neck', head: 'head',
    abdomenlower: 'spine', abdomenupper: 'spine1', chestlower: 'spine2', necklower: 'neck' };
  const LIMB = { shoulder: 'shoulder', clavicle: 'shoulder', upperarm: 'arm', lowerarm: 'forearm', hand: 'hand', upperleg: 'upleg', thigh: 'upleg', lowerleg: 'leg', calf: 'leg', foot: 'foot', ball: 'toebase' };
  const G8 = { collar: 'shoulder', shldrbend: 'arm', forearmbend: 'forearm', hand: 'hand', thighbend: 'upleg', shin: 'leg', foot: 'foot', toe: 'toebase' };
  const FING = { thumb: 'thumb', index: 'index', mid: 'middle', middle: 'middle', ring: 'ring', pinky: 'pinky' };
  function canon(n) {
    let s = n.replace(/^mixamorig[:_]?/i, '').replace(/^rp_[a-z]+_(?:rigged|animated|posed)_\d+_(?:[a-z]+_)?(?=[a-z])/i, '').replace(/_\d+$/, '');
    // Genesis 8: tiền tố l/r chữ thường rồi tới chữ hoa (lShldrBend, rThumb2)
    let m = s.match(/^([lr])([A-Z][A-Za-z]*?)(\d?)$/);
    if (m) {
      const side = m[1] === 'l' ? 'left' : 'right', part = m[2].toLowerCase();
      if (!m[3] && G8[part]) return side + G8[part];
      if (m[3] && FING[part]) return side + 'hand' + FING[part] + m[3];
    }
    s = s.toLowerCase();
    if (RP[s]) return RP[s];
    m = s.match(/^([a-z]+)_([lr])$/);
    if (m && LIMB[m[1]]) return (m[2] === 'l' ? 'left' : 'right') + LIMB[m[1]];
    m = s.match(/^(thumb|index|middle|ring|pinky)_0(\d)_([lr])$/);
    if (m) return (m[3] === 'l' ? 'left' : 'right') + 'hand' + m[1] + m[2];
    return s;
  }
  const skinOf = r => { let s = null; r.traverse(m => { if (!s && m.isSkinnedMesh) s = m; }); return s; };
  const skelOf = r => { const m = skinOf(r); return m ? m.skeleton : null; };
  const byName = sk => { const o = {}; sk.bones.forEach(b => { const k = canon(b.name); if (!o[k]) o[k] = b; }); return o; };
  // tư thế gốc (lúc gắn lưới) của từng xương, theo hệ của mô hình
  const bindOf = sk => { const o = new Map(), M = new T.Matrix4(), s = new T.Vector3(); sk.bones.forEach((b, i) => { const p = new T.Vector3(), q = new T.Quaternion(); M.copy(sk.boneInverses[i]).invert().decompose(p, q, s); o.set(b, { p, q }); }); return o; };
  // hướng mặt ở tư thế gốc: vuông góc với đường nối hai hông (trái là +x khi mặt nhìn về +z)
  const faceYaw = (by, B) => { const l = B.get(by.leftupleg), r = B.get(by.rightupleg); if (!l || !r) return 0; return Math.atan2(-(l.p.z - r.p.z), l.p.x - r.p.x); };
  const poseYaw = by => { const l = by.leftupleg.getWorldPosition(new T.Vector3()), r = by.rightupleg.getWorldPosition(new T.Vector3()); return Math.atan2(-(l.z - r.z), l.x - r.x); };
  // đoạn xương con dùng để đo hướng tay chân, sống lưng
  const CHILD = { spine: 'spine1', spine1: 'spine2', spine2: 'neck', neck: 'head' };
  ['left', 'right'].forEach(s => {
    Object.assign(CHILD, { [s + 'shoulder']: s + 'arm', [s + 'arm']: s + 'forearm', [s + 'forearm']: s + 'hand', [s + 'upleg']: s + 'leg', [s + 'leg']: s + 'foot', [s + 'foot']: s + 'toebase' });
    ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach(f => { CHILD[s + 'hand' + f + '1'] = s + 'hand' + f + '2'; CHILD[s + 'hand' + f + '2'] = s + 'hand' + f + '3'; });
  });

  /* ---------- khung bao theo tư thế đang chạy (tính như card đồ họa uốn lưới) ---------- */
  const comp = (a, i, j) => j === 0 ? a.getX(i) : j === 1 ? a.getY(i) : j === 2 ? a.getZ(i) : a.getW(i);
  function posedBox(root) {
    root.updateMatrixWorld(true);
    const box = new T.Box3(), v = new T.Vector3(), t = new T.Vector3(), acc = new T.Vector3(), M = new T.Matrix4();
    root.traverse(m => {
      if (!m.isMesh || !m.visible) return;
      const g = m.geometry, pos = g.attributes.position, step = Math.max(1, Math.floor(pos.count / 900));
      if (!m.isSkinnedMesh || !g.attributes.skinIndex) { for (let i = 0; i < pos.count; i += step) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)); return; }
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, sk = m.skeleton;
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); acc.set(0, 0, 0);
        for (let j = 0; j < 4; j++) { const w = comp(sw, i, j); if (!w) continue; const bi = comp(si, i, j); M.multiplyMatrices(sk.bones[bi].matrixWorld, sk.boneInverses[bi]); acc.addScaledVector(t.copy(v).applyMatrix4(M), w); }
        box.expandByPoint(acc);
      }
    });
    return box;
  }

  /* ---------- chuyển hoạt ảnh của src sang khung xương dRoot ---------- */
  function retarget(src, dRoot, clipIdx) {
    const clip = src.animations[clipIdx || 0], sRoot = src.scene, sMesh = skinOf(sRoot), dMesh = skinOf(dRoot);
    if (!clip || !sMesh || !dMesh) return null;
    const sSk = sMesh.skeleton, dSk = dMesh.skeleton;
    sRoot.updateMatrixWorld(true); dRoot.updateMatrixWorld(true);
    const sB = bindOf(sSk), dB = bindOf(dSk), sBy = byName(sSk), dBy = byName(dSk);
    if (!sBy.hips || !dBy.hips || !sBy.leftfoot || !dBy.leftfoot) return null;
    const UP = new T.Vector3(0, 1, 0);
    const R = new T.Quaternion().setFromAxisAngle(UP, faceYaw(dBy, dB) - faceYaw(sBy, sB)), Ri = R.clone().invert();
    // tỉ lệ chân: đo từ khớp đùi xuống bàn chân (có khung đặt xương hông sát đất nên không đo từ hông)
    const leg = (by, B) => { const u = B.get(by.leftupleg || by.hips), f = B.get(by.leftfoot); return Math.max(1e-6, u.p.y - f.p.y); };
    const k = leg(dBy, dB) / leg(sBy, sB);
    const order = []; dRoot.traverse(b => { if (b.isBone) order.push(b); });
    const pairs = new Map(), fix = new Map();
    order.forEach(b => {
      const key = canon(b.name), s = sBy[key];
      if (!s || !sB.has(s) || !dB.has(b) || dBy[key] !== b) return;
      pairs.set(b, s);
      // bù tư thế gốc khác nhau: xoay hướng đoạn xương của người nhận về hướng của người mẫu (đã xoay theo hướng mặt)
      const ck = CHILD[key], sc = ck && sBy[ck], dc = ck && dBy[ck];
      let C = new T.Quaternion();
      if (sc && dc && sB.has(sc) && dB.has(dc)) {
        const ds = sB.get(sc).p.clone().sub(sB.get(s).p).applyQuaternion(R).normalize(), dd = dB.get(dc).p.clone().sub(dB.get(b).p).normalize();
        if (ds.lengthSq() > .5 && dd.lengthSq() > .5) C.setFromUnitVectors(dd, ds);
      }
      fix.set(b, C.multiply(dB.get(b).q));
    });
    // xương xoắn gắn lệch cha (LeftArmRoll nằm dưới vai chứ không dưới cánh tay): cho xoay y như xương chính cùng tên,
    // không thì đứng yên ở tư thế gốc trong khi tay cử động, kéo lưới thành gai
    order.forEach(b => {
      const key = canon(b.name), m = key.match(/^(.*?)(roll|twist)\d*$/);
      if (pairs.has(b) || !m) return;
      const main = dBy[m[1]], s = main && pairs.get(main);
      if (!s || main === b.parent || !dB.has(b)) return;
      pairs.set(b, s); fix.set(b, fix.get(main).clone().multiply(dB.get(main).q.clone().invert()).multiply(dB.get(b).q));
    });
    const mx = new T.AnimationMixer(sRoot); mx.clipAction(clip).play();
    const D = clip.duration || 1 / 30, N = Math.max(2, Math.round(D * 30)), times = new Float32Array(N + 1);
    const qv = new Map(); pairs.forEach((s, b) => qv.set(b, new Float32Array((N + 1) * 4)));
    const hp = new Float32Array((N + 1) * 3), P0 = new T.Vector3(), P1 = new T.Vector3(), P = new T.Vector3(), off = new T.Vector3();
    const at = t => { mx.setTime(Math.min(t, Math.max(0, D - 1e-4))); sRoot.updateMatrixWorld(true); };
    at(0); sBy.hips.getWorldPosition(P0); at(D); sBy.hips.getWorldPosition(P1);
    const run = P1.clone().sub(P0); run.y = 0;
    const Wq = new Map(), qa = new T.Quaternion(), loc = new T.Quaternion(), prev = new T.Quaternion();
    for (let f = 0; f <= N; f++) {
      const t = f / N * D; times[f] = t; at(t); Wq.clear();
      for (const b of order) {
        const pw = Wq.get(b.parent) || b.parent.getWorldQuaternion(new T.Quaternion());
        const s = pairs.get(b);
        let w;
        if (s) { s.getWorldQuaternion(qa); w = R.clone().multiply(qa.multiply(sB.get(s).q.clone().invert())).multiply(Ri).multiply(fix.get(b)); }
        else w = pw.clone().multiply(b.quaternion);
        Wq.set(b, w);
        if (!s) continue;
        loc.copy(pw).invert().multiply(w);
        const arr = qv.get(b);
        if (f) { prev.fromArray(arr, (f - 1) * 4); if (prev.dot(loc) < 0) loc.set(-loc.x, -loc.y, -loc.z, -loc.w); }
        loc.toArray(arr, f * 4);
      }
      sBy.hips.getWorldPosition(P);
      off.copy(P).sub(P0).addScaledVector(run, -t / D); off.y = P.y - sB.get(sBy.hips).p.y;
      off.applyQuaternion(R).multiplyScalar(k);
      dBy.hips.parent.worldToLocal(P.copy(dB.get(dBy.hips).p).add(off)).toArray(hp, f * 3);
    }
    mx.stopAllAction(); mx.uncacheRoot(sRoot);
    const tracks = [];
    pairs.forEach((s, b) => tracks.push(new T.QuaternionKeyframeTrack(b.name + '.quaternion', times, qv.get(b))));
    const hipT = new T.VectorKeyframeTrack(dBy.hips.name + '.position', times, hp); tracks.push(hipT);
    return { clip: new T.AnimationClip('muon', D, tracks), dist: run.length() * k, D, hipT, hips: dBy.hips };
  }

  /* ---------- vật liệu ---------- */
  // ảnh màu gần như không có chỗ trong suốt thì vẽ đặc
  function solidMap(t) {
    const im = t && t.image; if (!im || !im.width) return true;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 48, 48);
      const d = g.getImageData(0, 0, 48, 48).data; let lo = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) lo++;
      return lo < 48 * 48 * .03;
    } catch (e) { return true; }
  }
  function fixMaterials(root, o) {
    root.traverse(m => {
      if (!m.isMesh) return;
      if (o.shadow) m.castShadow = true;
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      ms.forEach(x => {
        if (/cornea/i.test(x.name)) { m.visible = false; return; }
        x.metalness = 0;
        x.roughness = Math.min(.9, Math.max(x.roughness != null ? x.roughness : .7, .5));
        x.envMapIntensity = o.env != null ? o.env : .4;
        if (x.isMeshPhysicalMaterial && x.specularIntensity != null) x.specularIntensity = Math.min(x.specularIntensity, .5);
        if (x.transparent || x.alphaTest > 0) {
          const thin = /hair|lash|brow|tóc/i.test(x.name) || !solidMap(x.map);
          x.transparent = false; x.depthWrite = true;
          x.alphaTest = thin ? .5 : 0; x.alphaToCoverage = thin;
          x.side = thin ? T.DoubleSide : x.side;
          x.needsUpdate = true;
        }
      });
    });
  }

  /* ---------- nón lá: xoay một đường cong quanh trục đứng, vân lá cọ đan theo vòng ---------- */
  let nonMat = null, nonGeo = null;
  function nonLa() {
    if (!nonMat) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
      g.fillStyle = '#d8c08a'; g.fillRect(0, 0, 64, 256);
      for (let y = 0; y < 256; y += 2) { g.fillStyle = `rgba(${120 + rnd() * 40 | 0},${90 + rnd() * 30 | 0},40,${.08 + rnd() * .14})`; g.fillRect(0, y, 64, 1); }
      for (let y = 10; y < 256; y += 22) { g.fillStyle = 'rgba(110,80,40,.35)'; g.fillRect(0, y, 64, 2); }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
      nonMat = new T.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: .82, side: T.DoubleSide, envMapIntensity: .3 });
      const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new T.Vector2(.25 * u, .2 * (1 - Math.pow(u, .95)))); }
      nonGeo = new T.LatheGeometry(pts, 28);
    }
    return new T.Mesh(nonGeo, nonMat);
  }

  /* ---------- dựng một người ----------
     o.h: chiều cao khung bao ở tư thế đang chạy (đứng ≈ 1,62; ngồi ≈ 1,22–1,28)
     o.anim: tên tệp để mượn hoạt ảnh chính (thay cho hoạt ảnh của chính mô hình); o.walk: tệp mượn dáng đi
     o.phase: lệch pha hoạt ảnh; o.non: đội nón lá; o.shadow: đổ bóng; o.env: độ phản chiếu môi trường */
  async function make(file, o) {
    o = o || {};
    const gl = await load(file), root = T.SkeletonUtils.clone(gl.scene), wrap = new T.Group();
    fixMaterials(root, o);
    root.traverse(m => { if (m.isMesh) m.frustumCulled = false; });
    // nhuộm màu từng phần theo tên vật liệu: o.tint = [[/top|sleeve/i, 0xa9bccf], ...]
    if (o.tint) root.traverse(m => {
      if (!m.isMesh || !m.material) return;
      const hit = o.tint.find(([re]) => re.test(m.material.name)); if (!hit) return;
      m.material = m.material.clone(); m.material.color.setHex(hit[1]).convertSRGBToLinear();
    });
    // ảnh vật liệu riêng cho người này (cùng mô hình mà khác màu tóc, áo, quần): vật liệu dùng chung giữa các bản sao nên tách ra
    if (o.tex) {
      const t = await texL.loadAsync(BASE + o.tex + '.webp').catch(() => null);
      if (t) t.flipY = false; if (t) { t.encoding = T.sRGBEncoding; t.anisotropy = 4; }
      if (t) root.traverse(m => { if (m.isMesh && m.material && m.material.map) { m.material = m.material.clone(); m.material.map = t; } });
    }
    wrap.add(root);
    const skm = skinOf(root), sk = skm ? skm.skeleton : null, by = sk ? byName(sk) : {};
    let main = null, walk = null;
    if (o.anim) { const s = await load(o.anim).catch(() => null); if (s) main = retarget(s, root, o.animIdx); }
    if (o.walk) { const s = await load(o.walk).catch(() => null); if (s) walk = retarget(s, root); }
    if (sk) root.rotation.y = -faceYaw(by, bindOf(sk));
    const own = gl.animations && gl.animations[0] && gl.animations[0].duration > 0 ? gl.animations[0] : null;
    let mixer = null, idle = null, wa = null;
    if (main || own || walk) mixer = new T.AnimationMixer(root);
    if (main) idle = mixer.clipAction(main.clip); else if (own) idle = mixer.clipAction(own.clone());
    if (idle) idle.play();
    if (walk) { wa = mixer.clipAction(walk.clip); wa.play(); wa.setEffectiveWeight(0); }
    const phase = () => { if (mixer) mixer.setTime((o.phase || 0) + rnd() * 2); };
    phase();
    // hoạt ảnh của chính tệp quay lệch hướng tư thế gốc (có tệp lệch 180°): đo rồi xoay lại
    if (idle && !main && by.hips && by.leftupleg && by.rightupleg) {
      root.updateMatrixWorld(true);
      const yi = poseYaw(by);
      if (Math.abs(yi) > .35 && !wa) root.rotation.y -= yi;
      else if (Math.abs(yi) > .35) {
        const Pq = by.hips.parent.getWorldQuaternion(new T.Quaternion());
        const Ql = Pq.clone().invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -yi)).multiply(Pq), q = new T.Quaternion(), v = new T.Vector3();
        idle.getClip().tracks.forEach(tr => {
          const x = tr.values;
          if (tr.name === by.hips.name + '.quaternion') for (let i = 0; i < x.length; i += 4) q.fromArray(x, i).premultiply(Ql).toArray(x, i);
          else if (tr.name === by.hips.name + '.position') {
            const c = new T.Vector3(); for (let i = 0; i < x.length; i += 3) c.add(v.fromArray(x, i)); c.multiplyScalar(3 / x.length);
            for (let i = 0; i < x.length; i += 3) v.fromArray(x, i).sub(c).applyQuaternion(Ql).add(c).toArray(x, i);
          }
        });
        phase();
      }
    }
    // chỉnh cỡ và đặt chân chạm đất theo đúng tư thế đang chạy (đo ba lượt vì mỗi tệp một kiểu đơn vị)
    const want = o.h || 1.62;
    for (let pass = 0; pass < 3; pass++) {
      if (mixer) mixer.update(1 / 60);
      const fb = posedBox(root), have = fb.max.y - fb.min.y;
      if (have > 1e-5) root.scale.multiplyScalar(want / have);
      const fb2 = posedBox(root);
      root.position.sub(new T.Vector3((fb2.min.x + fb2.max.x) / 2, fb2.min.y, (fb2.min.z + fb2.max.z) / 2));
    }
    const p = { wrap, root, mixer, idle, walk: wa, by, file };
    if (walk) {
      // bước chân chạm đất: thử vài khung hình đi, đo chỗ thấp nhất rồi nâng hạ hông cho khớp
      wa.setEffectiveWeight(1); if (idle) idle.setEffectiveWeight(0);
      let lo = 0;
      for (let i = 0; i < 6; i++) { mixer.setTime(walk.D * i / 6); lo += posedBox(root).min.y / 6; }
      const hp = walk.hips.parent, a = hp.worldToLocal(new T.Vector3(0, 0, 0)), b = hp.worldToLocal(new T.Vector3(0, -lo, 0)), d = b.sub(a), v = walk.hipT.values;
      for (let i = 0; i < v.length; i += 3) { v[i] += d.x; v[i + 1] += d.y; v[i + 2] += d.z; }
      wa.setEffectiveWeight(0); if (idle) idle.setEffectiveWeight(1);
      phase();
      p.nat = walk.dist * root.scale.x / walk.D;      // tốc độ đi tự nhiên của dáng đi (m/s)
    }
    // khung cầu bao quanh người (nới rộng cho tay chân cử động): người ngoài khung nhìn thì card đồ họa bỏ qua
    {
      const fb = posedBox(root), c = fb.getCenter(new T.Vector3()), r = fb.getSize(new T.Vector3()).length() * .5 * 1.35 + .25, inv = new T.Matrix4();
      root.traverse(m => {
        if (!m.isMesh) return;
        inv.copy(m.matrixWorld).invert();
        m.geometry.boundingSphere = new T.Sphere(c.clone().applyMatrix4(inv), r / m.matrixWorld.getMaxScaleOnAxis());
        m.frustumCulled = true;
      });
    }
    if (o.non && by.head) {
      // đặt nón theo đỉnh đầu thật (xương đỉnh đầu nếu có), dựng thẳng đứng, rồi gắn vào xương đầu giữ nguyên chỗ:
      // trục của xương đầu mỗi khung một kiểu nên không đặt theo trục xương
      root.updateMatrixWorld(true);
      const hp = by.head.getWorldPosition(new T.Vector3()), topB = by.headtop_end || by.head_end;
      const top = topB ? topB.getWorldPosition(new T.Vector3()) : hp.clone().add(new T.Vector3(0, .2, 0));
      if (top.y - hp.y < .08) top.y = hp.y + .2;
      const hat = nonLa(); hat.castShadow = !!o.shadow;
      hat.position.set(top.x, top.y - .09, top.z); wrap.add(hat); hat.updateMatrixWorld(true);
      by.head.attach(hat);
    }
    return p;
  }
  // đặt người ngồi: hông nằm ngay trên mặt ghế (x, z là chỗ ghế theo hệ của wrap.parent, seat: chiều cao mặt ghế)
  function seatOn(p, x, z, yaw, seat) {
    const hp = p.by.hips.getWorldPosition(new T.Vector3());
    p.wrap.updateMatrixWorld(true);
    p.wrap.worldToLocal(hp); hp.applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
    p.wrap.position.set(x - hp.x, Math.max(-.12, Math.min(.12, seat + .11 - hp.y)), z - hp.z);
    p.wrap.rotation.y = yaw;
  }

  /* ---------- IK hai đoạn xương: vai → khuỷu → cổ tay chạm điểm đích, khuỷu chĩa về phía điểm pole ---------- */
  const iv = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new T.Vector3()), iq = [0, 1, 2].map(() => new T.Quaternion());
  function aim(bone, from, to, w) {
    const p = bone.getWorldPosition(iv[5]), d = iv[6].subVectors(from, p).normalize(), e = iv[7].subVectors(to, p).normalize();
    iq[0].setFromUnitVectors(d, e).multiply(bone.getWorldQuaternion(iq[1]));
    bone.parent.getWorldQuaternion(iq[2]).invert().multiply(iq[0]);
    bone.quaternion.slerp(iq[2], w); bone.updateMatrixWorld(true);
  }
  function ik(arm, fore, hand, target, pole, w) {
    const a = arm.getWorldPosition(iv[0]), b = fore.getWorldPosition(iv[1]), c = hand.getWorldPosition(iv[2]);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c), dir = iv[3].subVectors(target, a), dist = Math.max(.05, Math.min(dir.length(), (l1 + l2) * .995));
    dir.normalize();
    const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const pv = iv[4].subVectors(pole, a); pv.addScaledVector(dir, -pv.dot(dir)).normalize();
    aim(arm, b, pv.multiplyScalar(h).add(a).addScaledVector(dir, x), w);
    aim(fore, hand.getWorldPosition(iv[2]), target, w);
  }

  /* ---------- quạt nan: tay phải đưa ra trước quạt bếp than (IK), quạt đi theo cổ tay, mặt quạt nghiêng qua lại ----------
     Trả về hàm gọi mỗi khung hình sau khi chạy hoạt ảnh: f(time, w) với w là mức đè lên hoạt ảnh (0 thì để tay như cũ). */
  let quatMat = null, canMat = null;
  function quatNan(p, o) {
    o = o || {};
    const b = p.by; if (!b.rightarm || !b.rightforearm || !b.righthand) return null;
    if (!quatMat) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#c9a56a'; g.fillRect(0, 0, 128, 128);
      // nan tre đan chéo: hai lớp sọc sáng tối xen kẽ
      for (let i = -128; i < 256; i += 8) {
        g.strokeStyle = (i / 8) % 2 ? 'rgba(120,82,38,.45)' : 'rgba(240,214,160,.5)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
        g.strokeStyle = (i / 8) % 2 ? 'rgba(235,205,150,.35)' : 'rgba(110,75,35,.35)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
      }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
      quatMat = new T.MeshStandardMaterial({ map: t, roughness: .8, side: T.DoubleSide, envMapIntensity: .3 });
      canMat = new T.MeshStandardMaterial({ color: 0x6b4423, roughness: .6, envMapIntensity: .3 });
    }
    const fan = new T.Group();
    fan.add(new T.Mesh(new T.CircleGeometry(.14, 28), quatMat));
    const rim = new T.Mesh(new T.TorusGeometry(.14, .007, 6, 36), canMat); fan.add(rim);
    const can = new T.Mesh(new T.CylinderGeometry(.009, .011, .17, 8), canMat); can.position.y = -.215; fan.add(can);
    fan.traverse(m => { if (m.isMesh) m.castShadow = !!o.shadow; });
    p.wrap.add(fan);
    const Y = new T.Vector3(0, 1, 0), axis = new T.Vector3(0, -.38, .92).normalize(), qa = new T.Quaternion().setFromUnitVectors(Y, axis);
    const tgt = new T.Vector3(), pole = new T.Vector3(), hp = new T.Vector3(), wq = new T.Quaternion(), qs = new T.Quaternion(), pv = new T.Vector3();
    const side = o.side || 1, rate = o.rate || 2.3;
    return function (time, w) {
      w = w == null ? 1 : w;
      fan.visible = w > .05;
      if (!fan.visible) return;
      const s = Math.sin(time * Math.PI * 2 * rate);
      p.wrap.updateMatrixWorld(true);
      // điểm đích trong hệ của người (mặt nhìn về +z, tay phải ở phía −x): trước bụng, lệch phải, đưa qua lại
      tgt.set(-.16 * side + s * .06, .97 + Math.abs(s) * .02, .3);
      p.wrap.localToWorld(tgt);
      b.rightarm.getWorldPosition(pole); pole.add(pv.set(-.5 * side, -1, -.25).applyQuaternion(p.wrap.getWorldQuaternion(wq)));
      ik(b.rightarm, b.rightforearm, b.righthand, tgt, pole, w);
      // quạt: cán nằm trong lòng bàn tay, mặt quạt dựng đứng chúc về phía bếp, phẩy qua lại quanh cán theo nhịp tay
      b.righthand.getWorldPosition(hp); p.wrap.worldToLocal(hp);
      fan.position.copy(hp).addScaledVector(axis, .21);
      fan.quaternion.copy(qa).multiply(qs.setFromAxisAngle(Y, Math.PI / 2 + s * .6));
    };
  }

  /* ---------- nhìn theo và chớp mắt (gọi mỗi khung hình, sau khi chạy hoạt ảnh) ----------
     look(p, đích, muốn, dt): cổ quay một phần, đầu quay nốt, mắt (nếu mô hình có xương mắt) nhìn đúng vào đích trong thế giới.
     "muốn" 0..1 là mức muốn nhìn, đổi dần cho êm. Hướng nhìn thẳng của từng xương lấy ở lần gọi đầu, lúc người đang nhìn về
     trước mặt (+z của wrap). Góc quay giới hạn như cổ người: ngang 70°, ngẩng 20°, cúi 30°; đích ở sau lưng thì thôi nhìn.
     blink(p, dt): mô hình có xương mí mắt (Renderpeople) thì vài giây chớp một lần, thỉnh thoảng chớp đôi. */
  const lv = [0, 1, 2, 3, 4].map(() => new T.Vector3()), lq = [0, 1, 2, 3, 4].map(() => new T.Quaternion()), QI = new T.Quaternion();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function lookSetup(p) {
    const b = p.by;
    p.wrap.updateMatrixWorld(true);
    const f = new T.Vector3(0, 0, 1).applyQuaternion(p.wrap.getWorldQuaternion(new T.Quaternion()));
    // xương không có trong hoạt ảnh thì mỗi khung phải trả về tư thế cũ trước khi xoay, kẻo góc xoay cộng dồn
    const clips = [p.idle, p.walk].filter(Boolean).map(a => a.getClip()), has = bone => clips.some(c => c.tracks.some(t => t.name === bone.name + '.quaternion'));
    const mk = (bone, k) => ({ bone, k, q0: bone.quaternion.clone(), anim: has(bone), fwd: f.clone().applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert()).normalize() });
    const chain = []; if (b.neck) chain.push(mk(b.neck, .35)); if (b.head) chain.push(mk(b.head, 1));
    const eyes = [b.lefteye || b.eye_l, b.righteye || b.eye_r].filter(Boolean).map(e => mk(e, 1));
    const lids = [b.eyelid_l, b.eyelid_r].filter(Boolean).map(bone => ({ bone, q0: bone.quaternion.clone(), anim: has(bone) }));
    p.lk = { chain, eyes, lids, w: 0, next: 1 + Math.random() * 3, bt: -1 };
  }
  // xoay xương sao cho hướng nhìn thẳng của nó tiến về dir một phần amt (trong thế giới)
  function turn(c, dir, amt) {
    const wq = c.bone.getWorldQuaternion(lq[0]), cur = lv[0].copy(c.fwd).applyQuaternion(wq);
    lq[1].setFromUnitVectors(cur, dir); lq[2].copy(QI).slerp(lq[1], amt).multiply(wq);
    c.bone.quaternion.copy(c.bone.parent.getWorldQuaternion(lq[3]).invert().multiply(lq[2]));
    c.bone.updateMatrixWorld(true);
  }
  function look(p, target, want, dt) {
    if (!p.by.head) return;
    if (!p.lk) lookSetup(p);
    const L = p.lk;
    p.wrap.updateMatrixWorld(true);
    const hp = p.by.head.getWorldPosition(lv[1]), dir = lv[2].subVectors(target, hp).normalize();
    const wq = p.wrap.getWorldQuaternion(lq[4]), loc = lv[3].copy(dir).applyQuaternion(lq[3].copy(wq).invert());
    let yaw = Math.atan2(loc.x, loc.z), pit = Math.asin(clamp(loc.y, -1, 1));
    if (Math.abs(yaw) > 2) want = 0;
    yaw = clamp(yaw, -1.2, 1.2); pit = clamp(pit, -.5, .35);
    loc.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).applyQuaternion(wq);
    L.w += (want - L.w) * Math.min(1, dt * 2.2);
    L.chain.concat(L.eyes).forEach(c => { if (!c.anim) { c.bone.quaternion.copy(c.q0); c.bone.updateMatrixWorld(true); } });
    if (L.w < .01) return;
    L.chain.forEach(c => turn(c, loc, c.k * L.w));
    L.eyes.forEach(c => {
      const e = lv[4].subVectors(target, c.bone.getWorldPosition(lv[1])).normalize();
      const cur = lv[0].copy(c.fwd).applyQuaternion(c.bone.getWorldQuaternion(lq[0]));
      if (cur.angleTo(e) < .45) turn(c, e, L.w);
    });
  }
  function blink(p, dt) {
    if (!p.lk) lookSetup(p);
    const L = p.lk; if (!L.lids.length) return;
    L.next -= dt;
    if (L.next <= 0 && L.bt < 0) L.bt = 0;
    let k = 0;
    if (L.bt >= 0) {
      L.bt += dt; const u = L.bt / .17; k = u < .45 ? u / .45 : Math.max(0, 1 - (u - .45) / .55);
      if (u >= 1) { L.bt = -1; L.next = Math.random() < .18 ? .22 : 2.2 + Math.random() * 3.5; }
    }
    L.lids.forEach(l => { if (!l.anim) l.bone.quaternion.copy(l.q0); if (k > 0) l.bone.rotateZ(-.62 * k); l.bone.updateMatrixWorld(true); });
  }

  window.Nguoi3D = { ok: true, load, make, seatOn, ik, posedBox, canon, retarget, quatNan, look, blink };
})();
