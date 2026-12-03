/* Hẻm 360°: đứng giữa hẻm, kéo để nhìn quanh, nghe từng quán từ đúng hướng của nó.
   - Hình: trình xem tự viết bằng WebGL, không dùng thư viện. Khi chưa có ảnh 360° nhóm chụp, shader dựng con hẻm
     bằng phép dò tia (ray tracing): mỗi điểm ảnh bắn một tia vào tường nhà, dây đèn, bốn quán; tia chạm mặt đường ướt
     thì bắn thêm một tia phản chiếu, nên bóng đèn in xuống vũng nước.
   - Ảnh thật: đặt assets/anh/hem-360-1.jpg (-2, -3) và chỉnh assets/anh/hem-360.js; trình xem tự chiếu ảnh lên mặt cầu
     (ảnh 2:1 của máy 360°) hoặc mặt trụ (ảnh toàn cảnh chụp bằng điện thoại). Mở trang với ?chinh-360 để gắn biển quán.
   - Tiếng: mỗi quán là một nguồn âm HRTF (audio.js); người nghe đứng ở chỗ camera và quay theo hướng nhìn. */
(function () {
  'use strict';
  const root = document.getElementById('pano');
  if (!root) return;
  const q = s => root.querySelector(s);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const A = window.HemAudio || null;
  const APP = window.SGCV || {};
  const CALIB = /[?&]chinh-360\b/.test(location.search) || /chinh-360/.test(location.hash);
  const TAU = Math.PI * 2;

  const canvas = q('#pano-canvas'), spotsEl = q('#pano-spots'), cardEl = q('#pano-card'), loadEl = q('#pano-load');
  const hintEl = q('#pano-hint'), earEl = q('#pano-ear'), sayEl = q('#pano-say'), tagEl = q('#pano-tag');
  const mapSvg = q('#pano-map-svg'), stopsEl = q('#pano-stops'), soundBtn = q('[data-pano-sound]'), fullBtn = q('[data-pano-full]');
  const listEl = document.getElementById('pano-list');
  const startEl = q('#pano-start'), questEl = q('#pano-quest'), actEl = q('#pano-act'), joyEl = q('#pano-joy'), winEl = q('#pano-win');

  /* ---------- con hẻm: số đo dùng chung cho shader, điểm bấm và âm thanh (mét) ---------- */
  const EYE = 1.55;
  const POINTS = [{ ten: 'Đầu hẻm', z: 1.4 }, { ten: 'Giữa hẻm', z: 11.0 }, { ten: 'Cuối hẻm', z: 20.6 }];
  const STALLS = [
    { k: 'banhmi', ten: 'Bánh mì', mat: 'glass', href: '#banh-mi', sign: [-1.1, 1.62, 5.6], src: [-1.1, 1.1, 5.95], map: [5.9, -1.1],
      loi: 'Xe kính đứng ngay đầu hẻm. Ổ bánh nướng lại cho giòn, nghe tiếng rắc trước khi nếm.' },
    { k: 'hutieu', ten: 'Hủ tiếu gõ', mat: 'carton', href: '#hu-tieu-go', sign: null, src: null, map: null,
      loi: 'Gánh không đứng yên một chỗ. Nghe tiếng gõ tới gần thì gọi vọng ra.' },
    { k: 'comtam', ten: 'Cơm tấm', mat: 'tin', href: '#com-tam', sign: [1.31, 3.32, 15.0], src: [1.28, 0.95, 16.0], map: [16.0, 1.3],
      loi: 'Khói than bay ra tận hẻm. Sườn, bì, chả, trứng và chén nước mắm ngọt.' },
    { k: 'caphe', ten: 'Cà phê', mat: 'tarp', href: '#ca-phe', sign: [-1.26, 2.48, 23.55], src: [-1.3, 0.9, 26.0], map: [26.4, -1.3],
      loi: 'Ghế nhựa dưới tấm bạt xanh, quay mặt ra hẻm. Ngồi chờ phin nhỏ giọt.' }
  ];
  const byK = {}; STALLS.forEach(s => { byK[s.k] = s; });
  const MAT_CLASS = { glass: 'm-glass', carton: 'm-carton', tin: 'm-tin', tarp: 'm-tarp' };
  function spanEnds(i) { const sd = i % 2 ? 1 : -1; return [[sd * 1.72, 3.45, -0.6 + i * 3.6], [-sd * 1.72, 3.45, -0.6 + (i + 1) * 3.6]]; }
  const BULBS = 60;

  // gánh hủ tiếu đi dọc hẻm, gọi thì ghé lại
  const GANH = { z: 31, dir: -1, speed: .6, state: 'walk', until: 0, min: .6, max: 33.4 };
  const ganhPos = (y) => [.55, y == null ? 1.0 : y, GANH.z];

  /* ---------- shader ---------- */
  const VS = 'attribute vec2 aP; varying vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, 0.0, 1.0); }';
  const FS_BODY = `
#define PI 3.14159265
#define W 1.8
#define Z0 -1.0
#define Z1 36.0
#define SEG 4.6
#define FOGC vec3(0.0016, 0.0019, 0.0026)
varying vec2 vP;
uniform vec3 uCam;
uniform vec3 uR;
uniform vec3 uU;
uniform vec3 uF;
uniform float uTanY;
uniform float uAsp;
uniform float uTime;
uniform float uMode;
uniform float uFade;
uniform float uOn;
uniform float uGz;
uniform float uPix;
uniform float uFlick;
uniform float uExpo;
uniform vec4 uLit;
uniform vec4 uL[18];
uniform vec3 uLc[18];
uniform float uRain;
uniform float uCele;
uniform sampler2D uAtlas;
uniform sampler2D uPano;
uniform vec4 uPanoP;
uniform vec2 uSeed;

struct Hit { float t; vec3 n; float m; float id; vec2 uv; float s; };

float h11(float n) { return fract(sin(n) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return s;
}
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 57.0 + i.z * 113.0;
  return mix(mix(mix(h11(n), h11(n + 1.0), f.x), mix(h11(n + 57.0), h11(n + 58.0), f.x), f.y),
             mix(mix(h11(n + 113.0), h11(n + 114.0), f.x), mix(h11(n + 170.0), h11(n + 171.0), f.x), f.y), f.z);
}
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }

float bh(float side, float s) { return 7.4 + floor(h11(s * 7.13 + side * 31.7) * 3.0) * 3.1; }
float segOf(float side, float z) { return floor((z - Z0 + (side > 0.0 ? 2.2 : 0.0)) / SEG); }
vec3 spanA(float i) { float sd = mod(i, 2.0) < 0.5 ? -1.0 : 1.0; return vec3(sd * 1.72, 3.45, -0.6 + i * 3.6); }
vec3 spanB(float i) { float sd = mod(i, 2.0) < 0.5 ? -1.0 : 1.0; return vec3(-sd * 1.72, 3.45, -0.6 + (i + 1.0) * 3.6); }

/* ---- hình học: giao tia với từng vật ---- */
void boxT(vec3 ro, vec3 rd, vec3 a, vec3 b, float id, inout Hit h) {
  vec3 inv = 1.0 / rd;
  vec3 t0 = (a - ro) * inv, t1 = (b - ro) * inv;
  vec3 tn = min(t0, t1), tf = max(t0, t1);
  float tN = max(max(tn.x, tn.y), tn.z), tF = min(min(tf.x, tf.y), tf.z);
  if (tF < tN || tN <= 0.001 || tN >= h.t) return;
  h.t = tN; h.m = 5.0; h.id = id;
  h.n = -sign(rd) * step(tn.yzx, tn.xyz) * step(tn.zxy, tn.xyz);
  vec3 p = ro + rd * tN;
  h.uv = vec2(p.x + p.z, p.y);
}
void glassT(vec3 ro, vec3 rd, vec3 a, vec3 b, inout Hit h) {
  float t0 = h.t;
  boxT(ro, rd, a, b, 0.0, h);
  if (h.t < t0) h.m = 6.0;
}
void sgZ(vec3 ro, vec3 rd, float zc, vec4 r, float id, inout Hit h) {
  if (abs(rd.z) < 1e-5) return;
  float t = (zc - ro.z) / rd.z;
  if (t <= 0.001 || t >= h.t) return;
  vec3 p = ro + rd * t;
  if (p.x < r.x || p.x > r.y || p.y < r.z || p.y > r.w) return;
  float u = (p.x - r.x) / (r.y - r.x);
  if (rd.z < 0.0) u = 1.0 - u;
  h.t = t; h.m = 7.0; h.id = id; h.n = vec3(0.0, 0.0, -sign(rd.z));
  h.uv = vec2(u, (p.y - r.z) / (r.w - r.z));
}
void sgX(vec3 ro, vec3 rd, float xc, vec4 r, float id, inout Hit h) {
  if (abs(rd.x) < 1e-5) return;
  float t = (xc - ro.x) / rd.x;
  if (t <= 0.001 || t >= h.t) return;
  vec3 p = ro + rd * t;
  if (p.z < r.x || p.z > r.y || p.y < r.z || p.y > r.w) return;
  float u = (p.z - r.x) / (r.y - r.x);
  if (rd.x > 0.0) u = 1.0 - u;
  h.t = t; h.m = 7.0; h.id = id; h.n = vec3(-sign(rd.x), 0.0, 0.0);
  h.uv = vec2(u, (p.y - r.z) / (r.w - r.z));
}
void stool(vec3 ro, vec3 rd, vec2 c, inout Hit h) {
  boxT(ro, rd, vec3(c.x - 0.16, 0.38, c.y - 0.16), vec3(c.x + 0.16, 0.43, c.y + 0.16), 5.0, h);
  boxT(ro, rd, vec3(c.x - 0.115, 0.0, c.y - 0.115), vec3(c.x + 0.115, 0.38, c.y + 0.115), 9.0, h);
}
void diskX(vec3 ro, vec3 rd, vec3 c, float r, inout Hit h) {
  if (abs(rd.x) < 1e-5) return;
  float t = (c.x - ro.x) / rd.x;
  if (t <= 0.001 || t >= h.t) return;
  vec3 p = ro + rd * t;
  vec2 d = p.yz - c.yz;
  float q = dot(d, d);
  if (q > r * r) return;
  h.t = t; h.m = 5.0; h.id = q < r * r * 0.3 ? 6.0 : 8.0; h.n = vec3(-sign(rd.x), 0.0, 0.0); h.uv = p.zy;
}
void sphT(vec3 ro, vec3 rd, vec3 c, float r, inout Hit h) {
  vec3 oc = ro - c;
  float b = dot(oc, rd), cc = dot(oc, oc) - r * r, d = b * b - cc;
  if (d < 0.0) return;
  float t = -b - sqrt(d);
  if (t <= 0.001 || t >= h.t) return;
  h.t = t; h.m = 9.0; h.id = 0.0; h.n = normalize(ro + rd * t - c); h.uv = vec2(0.0);
}
// xe máy dựng sát tường, thân xe dọc theo hẻm
void moto(vec3 ro, vec3 rd, vec3 b, float paint, inout Hit h) {
  diskX(ro, rd, vec3(b.x + 0.06, 0.27, b.z - 0.62), 0.27, h);
  diskX(ro, rd, vec3(b.x - 0.06, 0.27, b.z - 0.62), 0.27, h);
  diskX(ro, rd, vec3(b.x + 0.06, 0.27, b.z + 0.62), 0.27, h);
  diskX(ro, rd, vec3(b.x - 0.06, 0.27, b.z + 0.62), 0.27, h);
  boxT(ro, rd, vec3(b.x - 0.12, 0.28, b.z - 0.55), vec3(b.x + 0.12, 0.62, b.z + 0.42), paint, h);
  boxT(ro, rd, vec3(b.x - 0.13, 0.62, b.z - 0.44), vec3(b.x + 0.13, 0.74, b.z + 0.30), 8.0, h);
  boxT(ro, rd, vec3(b.x - 0.11, 0.55, b.z + 0.42), vec3(b.x + 0.11, 1.0, b.z + 0.56), paint, h);
  boxT(ro, rd, vec3(b.x - 0.32, 0.98, b.z + 0.47), vec3(b.x + 0.32, 1.02, b.z + 0.51), 6.0, h);
}
// chậu cây trước cửa nhà
void plant(vec3 ro, vec3 rd, vec3 b, inout Hit h) {
  boxT(ro, rd, vec3(b.x - 0.15, 0.0, b.z - 0.15), vec3(b.x + 0.15, 0.32, b.z + 0.15), 13.0, h);
  sphT(ro, rd, b + vec3(0.0, 0.56, 0.0), 0.26, h);
  sphT(ro, rd, b + vec3(0.04, 0.84, 0.05), 0.17, h);
}
void tarpT(vec3 ro, vec3 rd, inout Hit h) {
  vec3 nn = vec3(0.4286, 1.0, 0.0);
  float dn = dot(nn, rd);
  if (abs(dn) < 1e-5) return;
  float t = (1.979 - dot(nn, ro)) / dn;
  if (t <= 0.001 || t >= h.t) return;
  vec3 p = ro + rd * t;
  if (p.x < -W || p.x > -0.75 || p.z < 23.6 || p.z > 29.4) return;
  h.t = t; h.m = 8.0; h.id = 0.0; h.n = normalize(nn) * -sign(dn); h.uv = vec2(p.z, p.x);
}

Hit trace(vec3 ro, vec3 rd) {
  Hit h;
  h.t = 1e4; h.m = 0.0; h.id = 0.0; h.n = vec3(0.0, 1.0, 0.0); h.uv = vec2(0.0); h.s = 0.0;
  // mặt đường: trong hẻm và ngoài phố lớn
  if (rd.y < -1e-5) {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    if (p.z > -14.0 && p.z < Z1 && (abs(p.x) < W || (p.z < Z0 && abs(p.x) < 40.0))) {
      h.t = t; h.m = 1.0; h.n = vec3(0.0, 1.0, 0.0); h.uv = p.xz;
    }
  }
  // hai dãy nhà ống, mỗi căn một chiều cao
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0;
    if (rd.x * side <= 0.0) continue;
    float t = (side * W - ro.x) / rd.x;
    if (t >= h.t) continue;
    vec3 p = ro + rd * t;
    if (p.z <= Z0 || p.z >= Z1 || p.y <= 0.0) continue;
    float s = segOf(side, p.z);
    if (p.y > bh(side, s)) continue;
    h.t = t; h.m = 2.0; h.id = side; h.n = vec3(-side, 0.0, 0.0); h.s = s;
    h.uv = vec2(p.z - Z0 + (side > 0.0 ? 2.2 : 0.0) - s * SEG, p.y);
  }
  // nhà ở góc phố và dãy nhà bên kia đường lớn
  if (rd.z < -1e-5) {
    float t = (Z0 - ro.z) / rd.z;
    if (t < h.t) {
      vec3 p = ro + rd * t;
      if (abs(p.x) > W && abs(p.x) < 14.0 && p.y > 0.0 && p.y < (p.x < 0.0 ? 10.5 : 13.6)) {
        h.t = t; h.m = 3.0; h.n = vec3(0.0, 0.0, 1.0); h.uv = p.xy; h.id = 0.0; h.s = 0.0;
      }
    }
    t = (-14.0 - ro.z) / rd.z;
    if (t < h.t) {
      vec3 p = ro + rd * t;
      float sx = floor(p.x / 5.0);
      if (abs(p.x) < 60.0 && p.y > 0.0 && p.y < 9.5 + floor(h11(sx * 3.1) * 3.0) * 3.1) {
        h.t = t; h.m = 3.0; h.n = vec3(0.0, 0.0, 1.0); h.uv = p.xy; h.id = 1.0; h.s = sx;
      }
    }
  }
  // tường cuối hẻm
  if (rd.z > 1e-5) {
    float t = (Z1 - ro.z) / rd.z;
    if (t < h.t) {
      vec3 p = ro + rd * t;
      if (abs(p.x) < W && p.y > 0.0 && p.y < 10.0) { h.t = t; h.m = 4.0; h.n = vec3(0.0, 0.0, -1.0); h.uv = p.xy; }
    }
  }
  // xe bánh mì kính
  boxT(ro, rd, vec3(-1.66, 0.0, 5.70), vec3(-0.54, 0.30, 6.18), 8.0, h);
  boxT(ro, rd, vec3(-1.74, 0.30, 5.62), vec3(-0.46, 0.92, 6.26), 0.0, h);
  glassT(ro, rd, vec3(-1.70, 0.92, 5.66), vec3(-0.50, 1.46, 6.22), h);
  boxT(ro, rd, vec3(-1.76, 1.46, 5.60), vec3(-0.44, 1.52, 6.28), 1.0, h);
  // gánh hủ tiếu
  boxT(ro, rd, vec3(0.30, 0.0, uGz - 0.40), vec3(0.80, 0.32, uGz + 0.40), 8.0, h);
  boxT(ro, rd, vec3(0.26, 0.32, uGz - 0.46), vec3(0.84, 0.88, uGz + 0.46), 2.0, h);
  boxT(ro, rd, vec3(0.38, 0.88, uGz - 0.20), vec3(0.72, 1.16, uGz + 0.20), 3.0, h);
  boxT(ro, rd, vec3(0.53, 1.16, uGz + 0.30), vec3(0.57, 1.72, uGz + 0.34), 8.0, h);
  // bếp than cơm tấm và thanh treo biển
  boxT(ro, rd, vec3(1.0, 0.0, 15.6), vec3(1.56, 0.78, 16.4), 4.0, h);
  boxT(ro, rd, vec3(0.84, 2.92, 14.98), vec3(1.79, 2.97, 15.02), 8.0, h);
  // cột điện
  boxT(ro, rd, vec3(-1.78, 0.0, 10.9), vec3(-1.56, 8.6, 11.12), 7.0, h);
  boxT(ro, rd, vec3(1.56, 0.0, 27.0), vec3(1.78, 8.3, 27.22), 7.0, h);
  // xe máy, chậu cây: những thứ hẻm nào cũng có
  moto(ro, rd, vec3(-1.45, 0.0, 8.1), 11.0, h);
  moto(ro, rd, vec3(1.45, 0.0, 12.3), 12.0, h);
  plant(ro, rd, vec3(-1.5, 0.0, 3.3), h);
  plant(ro, rd, vec3(1.5, 0.0, 10.1), h);
  plant(ro, rd, vec3(-1.5, 0.0, 15.4), h);
  plant(ro, rd, vec3(1.52, 0.0, 21.9), h);
  // quán cà phê: ghế nhựa đỏ, bàn thấp
  if (abs(ro.z + rd.z * 4.0 - 26.0) < 40.0) {
    stool(ro, rd, vec2(-1.48, 24.45), h);
    stool(ro, rd, vec2(-1.48, 25.40), h);
    stool(ro, rd, vec2(-1.48, 26.35), h);
    stool(ro, rd, vec2(-0.95, 24.90), h);
    boxT(ro, rd, vec3(-1.60, 0.46, 27.70), vec3(-1.06, 0.50, 28.24), 6.0, h);
    boxT(ro, rd, vec3(-1.40, 0.0, 27.90), vec3(-1.26, 0.46, 28.04), 6.0, h);
  }
  // biển hiệu (texture vẽ bằng canvas)
  sgZ(ro, rd, 5.598, vec4(-1.66, -0.54, 0.96, 1.42), 0.0, h);
  sgZ(ro, rd, uGz - 0.47, vec4(0.29, 0.81, 0.40, 0.84), 1.0, h);
  sgZ(ro, rd, uGz + 0.47, vec4(0.29, 0.81, 0.40, 0.84), 1.0, h);
  sgZ(ro, rd, 15.0, vec4(0.84, 1.78, 2.32, 2.92), 2.0, h);
  sgZ(ro, rd, 23.58, vec4(-1.79, -0.74, 1.86, 2.31), 3.0, h);
  sgX(ro, rd, W - 0.012, vec4(14.1, 17.9, 2.95, 3.33), 4.0, h);
  sgX(ro, rd, -W + 0.012, vec4(0.05, 0.55, 2.28, 2.48), 5.0, h);
  sgX(ro, rd, W - 0.012, vec4(7.6, 9.0, 2.42, 2.9), 6.0, h);
  sgX(ro, rd, -W + 0.012, vec4(17.6, 18.6, 2.3, 2.8), 7.0, h);
  // thực đơn viết tay trên carton, dán ở từng quán
  sgZ(ro, rd, 5.612, vec4(-1.52, -1.02, 0.42, 0.82), 8.0, h);
  sgX(ro, rd, W - 0.012, vec4(13.3, 13.95, 1.2, 1.78), 9.0, h);
  sgX(ro, rd, -W + 0.012, vec4(22.7, 23.4, 1.1, 1.65), 10.0, h);
  // đèn ống huỳnh quang trên hai khung cửa: chút ánh lạnh giữa hẻm vàng
  boxT(ro, rd, vec3(-1.80, 2.42, 12.3), vec3(-1.72, 2.47, 13.1), 14.0, h);
  boxT(ro, rd, vec3(1.72, 2.40, 19.6), vec3(1.80, 2.45, 20.4), 14.0, h);
  tarpT(ro, rd, h);
  return h;
}

/* ---- vật liệu ---- */
vec4 atlas4(float id, vec2 uv) {
  vec4 r = vec4(1024.0, 1024.0, 512.0, 403.0);
  if (id < 0.5) r = vec4(0.0, 0.0, 1024.0, 440.0);
  else if (id < 1.5) r = vec4(1024.0, 0.0, 512.0, 376.0);
  else if (id < 2.5) r = vec4(0.0, 448.0, 768.0, 496.0);
  else if (id < 3.5) r = vec4(1024.0, 384.0, 1024.0, 440.0);
  else if (id < 4.5) r = vec4(768.0, 832.0, 1280.0, 128.0);
  else if (id < 5.5) r = vec4(1536.0, 0.0, 512.0, 192.0);
  else if (id < 6.5) r = vec4(1536.0, 192.0, 512.0, 192.0);
  else if (id < 7.5) r = vec4(768.0, 448.0, 256.0, 128.0);
  else if (id < 8.5) r = vec4(0.0, 1024.0, 512.0, 410.0);
  else if (id < 9.5) r = vec4(512.0, 1024.0, 512.0, 457.0);
  vec2 px = r.xy + vec2(3.0) + vec2(uv.x, 1.0 - uv.y) * (r.zw - vec2(6.0));
  return texture2D(uAtlas, vec2(px.x / 2048.0, 1.0 - px.y / 2048.0));
}
vec3 atlas(float id, vec2 uv) { return lin(atlas4(id, uv).rgb); }
// nhìn xuyên mặt kính xe bánh mì: hai kệ ổ bánh dưới đèn vàng trong tủ
vec3 loaves(vec2 uv) {
  float lt = 0.55 + 0.45 * uLit.x;
  vec3 c = lin(vec3(1.0, 0.72, 0.42)) * (0.03 + 0.06 * uv.y) * lt;
  for (int r = 0; r < 2; r++) {
    float vy = r == 0 ? 0.1 : 0.31;
    if (uv.y > vy - 0.022 && uv.y < vy) c = vec3(0.012);
    for (int k = 0; k < 5; k++) {
      float cx = 0.14 + float(k) * 0.18 + (r == 0 ? 0.0 : 0.08);
      vec2 d = (uv - vec2(cx, vy + 0.075)) / vec2(0.085, 0.07);
      float e = dot(d, d);
      if (e < 1.0) {
        c = lin(vec3(0.88, 0.58, 0.27)) * (0.12 + 0.3 * (1.0 - e)) * lt;
        if (abs(fract((d.x + 1.0) * 2.0) - 0.5) < 0.08 && d.y > -0.1) c *= 0.65;
      }
    }
  }
  return c;
}
float litOf(float id) {
  if (id < 0.5) return uLit.x;
  if (id < 1.5) return uLit.y;
  if (id < 2.5) return uLit.z;
  if (id < 3.5) return uLit.w;
  if (id < 4.5) return uLit.z;
  return -1.0;
}
// trời đêm Sài Gòn: xanh thẫm trên đỉnh, chân trời hắt ánh đèn thành phố, mây thấp ửng cam trôi chậm
vec3 sky(vec3 rd) {
  float y = max(rd.y, 0.0);
  vec3 c = mix(vec3(0.060, 0.034, 0.020), vec3(0.008, 0.012, 0.032), ss(0.0, 0.62, y));
  vec2 cp = rd.xz / (rd.y + 0.2) * 0.75 + vec2(uTime * 0.01, uTime * 0.004);
  float cl = ss(0.42, 0.82, fbm(cp));
  c = mix(c, mix(vec3(0.075, 0.045, 0.03), vec3(0.03, 0.026, 0.034), ss(0.1, 0.7, y)), cl * ss(0.0, 0.3, y) * 0.85);
  return c;
}
// ánh trời lạnh hắt xuống: tầng cao thấy nhiều trời hơn tầng trệt
vec3 skyFill(vec3 p, vec3 n) {
  float open = ss(1.5, 10.0, p.y) * (p.z < Z0 ? 1.6 : 1.0);
  return vec3(0.42, 0.52, 0.86) * (0.008 + 0.075 * open) * (0.7 + 0.3 * max(n.y, 0.0));
}
vec3 lightAt(vec3 p, vec3 n) {
  vec3 acc = vec3(0.0022, 0.0026, 0.0036) + skyFill(p, n);
  for (int i = 0; i < 18; i++) {
    vec3 L = uL[i].xyz - p;
    float d2 = dot(L, L);
    float nd = max(dot(n, L) * inversesqrt(d2), 0.0);
    float att = i == 14 ? 1.0 / (d2 + 0.35) : 1.0 / (0.35 + d2 + 0.07 * d2 * d2);
    acc += uLc[i] * (uL[i].w * nd * att);
  }
  return acc;
}
vec3 facade(vec2 uv, float s, float side, vec3 p, out vec3 em) {
  em = vec3(0.0);
  float hs = h11(s * 3.7 + side * 11.0);
  vec3 paint = hs < 0.2 ? vec3(0.78, 0.66, 0.36) : hs < 0.4 ? vec3(0.56, 0.70, 0.63) : hs < 0.6 ? vec3(0.79, 0.55, 0.55) : hs < 0.8 ? vec3(0.54, 0.65, 0.77) : vec3(0.80, 0.78, 0.72);
  paint = lin(paint) * 0.66;
  float g = fbm(vec2(uv.x * 0.9, uv.y * 1.7) + s * 5.3);
  float streak = n2(vec2(uv.x * 6.0, uv.y * 0.35 + s));
  paint *= mix(0.45, 1.0, g) * mix(1.0, 0.55, ss(0.55, 0.8, streak) * ss(9.0, 3.0, uv.y));
  vec3 col = paint;
  float hgt = bh(side, s);
  if (uv.y > hgt - 0.35) col *= 1.3;
  if (uv.x < 0.07 || uv.x > SEG - 0.04) col *= 0.3;
  if (uv.y < 3.0) {
    bool comtam = side > 0.0 && p.z > 14.0 && p.z < 18.0;
    bool caphe = side < 0.0 && p.z > 23.6 && p.z < 29.3;
    if (comtam || caphe) {
      if (uv.y < 2.65) {
        col = vec3(0.01);
        float back = ss(0.2, 2.5, p.y) * (0.75 + 0.25 * n2(p.zy * vec2(1.5, 2.0)));
        em = lin(vec3(1.0, 0.62, 0.3)) * (0.025 + 0.11 * back);
        if (comtam) {
          if (p.y > 0.72 && p.y < 1.02) em *= 0.18;                                   // quầy
          if (p.y < 0.72 && fract(p.z * 0.9) < 0.42) em *= 0.35;                       // bàn ghế
          if (p.y > 1.6 && p.y < 2.25 && p.z > 15.2 && p.z < 16.8) {                    // bảng thực đơn
            em = lin(vec3(1.0, 0.86, 0.62)) * 0.3 * (0.6 + 0.4 * step(0.45, fract(p.y * 13.0)));
            if (abs(p.z - 16.0) > 0.74 || abs(p.y - 1.925) > 0.3) em *= 0.2;
          }
        } else {
          em *= 0.7;
          if (p.y > 1.25 && p.y < 1.3) em *= 0.2;                                      // kệ ly
          if (p.y > 1.3 && p.y < 1.46 && fract(p.z * 6.0) < 0.35) em = lin(vec3(1.0, 0.9, 0.75)) * 0.12;
        }
        if (uv.y > 2.5) em *= 0.35;
      }
    } else {
      float kind = h11(s * 9.1 + side * 4.3);
      if (uv.x > 0.45 && uv.x < SEG - 0.4 && uv.y < 2.55) {
        if (kind < 0.45) {
          float rib = 0.6 + 0.4 * sin(uv.y * 68.0);
          col = vec3(0.05, 0.055, 0.06) * rib * (0.75 + 0.5 * n2(uv * vec2(0.5, 3.0) + s));
          if (uv.y < 0.12) col *= 0.4;
        } else if (kind < 0.7) {
          col = vec3(0.008);
          em = lin(vec3(1.0, 0.66, 0.36)) * 0.035 * ss(0.3, 2.2, uv.y);
          if (fract(uv.x * 9.0) > 0.78 || fract(uv.y * 2.2) > 0.9) { col = vec3(0.045, 0.05, 0.055); em *= 0.1; }
        } else {
          if (uv.x < 1.9) {
            col = lin(vec3(0.42, 0.24, 0.13)) * 0.42 * (0.8 + 0.2 * step(0.5, fract(uv.x * 3.2)));
            if (abs(uv.x - 1.17) < 0.02) col *= 0.3;
          } else if (uv.x > 2.4 && uv.x < 3.8 && uv.y > 0.9 && uv.y < 2.0) {
            col = vec3(0.006);
            em = lin(vec3(1.0, 0.72, 0.42)) * 0.12 * (0.7 + 0.3 * n2(uv * 3.0 + s));
            if (fract((uv.x - 2.4) / 0.14) < 0.14) { col = vec3(0.02); em *= 0.1; }
          }
          if (uv.x > 2.0 && uv.x < 2.24 && uv.y > 2.08 && uv.y < 2.22) col = lin(vec3(0.12, 0.34, 0.72)) * 0.55;
        }
      } else if (uv.y > 2.55 && uv.y < 2.75) col *= 0.5;
      if (h11(s * 4.7 + side) > 0.5 && uv.x > 0.1 && uv.x < 0.42 && uv.y > 1.6 && uv.y < 2.25) {
        col = vec3(0.075, 0.078, 0.075);
        vec2 m = vec2(fract((uv.x - 0.1) / 0.16), fract((uv.y - 1.6) / 0.22));
        if (length(m - 0.5) < 0.18) col = vec3(0.13, 0.13, 0.12);
      }
      // bàn thờ Ông Địa dưới chân cửa, đèn đỏ leo lét
      if (h11(s * 6.1 + side * 2.3) > 0.4 && uv.x > 0.12 && uv.x < 0.42 && uv.y < 0.44) {
        col = lin(vec3(0.5, 0.12, 0.07)) * 0.4;
        if (uv.y > 0.36) col = lin(vec3(0.72, 0.5, 0.18)) * 0.35;
        if (uv.y > 0.1 && uv.y < 0.32 && uv.x > 0.16 && uv.x < 0.38) {
          col = vec3(0.01);
          em = lin(vec3(1.0, 0.16, 0.07)) * (0.32 + 0.06 * sin(uTime * 3.0 + s * 4.0)) * (0.55 + 0.45 * ss(0.1, 0.3, uv.y));
        }
      }
    }
  } else {
    float fl = floor((uv.y - 3.0) / 3.1), fy = uv.y - 3.0 - fl * 3.1;
    if (fy < 0.16) col *= 0.45;
    else if (fy < 0.3) col *= 1.15;
    float wx0 = 0.9 + h11(s + side) * 0.3, wx1 = SEG - 0.9;
    if (uv.x > wx0 && uv.x < wx1 && fy > 0.75 && fy < 2.35 && uv.y < hgt - 0.6) {
      float on = step(0.55, h11(s * 13.1 + fl * 7.7 + side * 3.0));
      float warm = h11(s * 5.3 + fl);
      col = vec3(0.006, 0.007, 0.01);
      em = on * lin(warm > 0.3 ? vec3(1.0, 0.66, 0.34) : vec3(1.0, 0.8, 0.55)) * (0.14 + 0.12 * h11(s + fl * 3.0)) * (0.55 + 0.45 * ss(0.75, 2.2, fy));
      float cur = ss(0.0, 0.3, abs(fract((uv.x - wx0) / (wx1 - wx0) * 2.0) - 0.5));
      em *= mix(1.0, 0.55, cur);
      float gx = fract((uv.x - wx0) / 0.14), gy = fract((fy - 0.75) / 0.4);
      if (gx < 0.12 || gy < 0.06) { col = vec3(0.02); em *= 0.1; }
    } else if (uv.x > 3.75 && uv.x < 4.3 && fy > 0.9 && fy < 1.45 && h11(s * 2.1 + fl) > 0.5 && uv.y < hgt - 0.6) {
      col = vec3(0.12, 0.12, 0.115) * (0.7 + 0.3 * step(0.5, fract(fy * 18.0)));
    }
    // đồ phơi trên ban công
    if (h11(s * 3.3 + fl * 1.7 + side) > 0.55 && fy > 1.7 && fy < 2.45 && uv.x > 0.95 && uv.x < 3.6 && uv.y < hgt - 0.6) {
      float pc = floor((uv.x - 0.95) / 0.34), fx = fract((uv.x - 0.95) / 0.34);
      float len = 0.35 + 0.3 * h11(pc + s * 7.0 + fl);
      if (fx > 0.08 && fx < 0.92 && fy > 2.42 - len && fy < 2.42) {
        float hc = h11(pc * 3.1 + s + fl);
        col = lin(hc < 0.25 ? vec3(0.2, 0.36, 0.7) : hc < 0.5 ? vec3(0.78, 0.22, 0.2) : hc < 0.75 ? vec3(0.86, 0.84, 0.78) : vec3(0.85, 0.7, 0.25)) * 0.45;
        em *= 0.15;
      }
      if (abs(fy - 2.43) < 0.012) col = vec3(0.02);
    }
  }
  return col;
}
vec3 street(vec2 uv, float id, float s, out vec3 em) {
  em = vec3(0.0);
  vec3 col = lin(vec3(0.5, 0.48, 0.44)) * 0.3 * (0.6 + 0.5 * n2(uv * 0.7 + s));
  if (uv.y < 3.0) {
    float shop = step(0.35, h11(floor(uv.x / 4.0) * 1.7 + id));
    float bay = floor(uv.x / 4.0);
    if (uv.y < 2.6 && fract(uv.x / 4.0) > 0.1) {
      col = vec3(0.01);
      em = shop * lin(vec3(1.0, 0.74, 0.45)) * (0.05 + 0.16 * h11(bay * 5.7 + id)) * (0.55 + 0.45 * ss(0.0, 2.4, uv.y)) * (0.8 + 0.2 * n2(uv * 1.5));
      if (uv.y < 0.9) em *= 0.45;
    }
    else if (uv.y >= 2.6) em = shop * lin(vec3(1.0, 0.8, 0.5)) * (0.06 + 0.1 * h11(bay * 2.3 + id));
  } else {
    float fl = floor((uv.y - 3.0) / 3.1), fy = uv.y - 3.0 - fl * 3.1;
    float cx = fract(uv.x / 2.5);
    if (cx > 0.25 && cx < 0.75 && fy > 0.8 && fy < 2.3) { col = vec3(0.006); em = step(0.6, h11(floor(uv.x / 2.5) * 3.3 + fl * 5.1 + id)) * lin(vec3(1.0, 0.7, 0.4)) * 0.16; }
  }
  return col;
}
vec3 surf(Hit h, vec3 ro, vec3 rd) {
  if (h.m < 0.5) return sky(rd);
  vec3 p = ro + rd * h.t;
  vec3 n = h.n;
  vec3 alb = vec3(0.05);
  vec3 em = vec3(0.0);
  if (h.m < 1.5) {
    float pv = fbm(p.xz * vec2(1.3, 0.9));
    alb = vec3(0.020, 0.022, 0.027) * (0.65 + 0.7 * pv);
    float pt = step(0.66, n2(floor(p.xz * vec2(0.7, 0.4)) + 3.0));
    alb = mix(alb, vec3(0.034, 0.033, 0.031), pt * 0.7);
    if (p.z < Z0 - 0.2) {
      alb = vec3(0.014, 0.015, 0.018) * (0.75 + 0.5 * pv);
      if (abs(p.z + 7.5) < 0.08 && fract(p.x / 3.0) < 0.55) alb = vec3(0.30, 0.27, 0.20);
      if (abs(p.z + 1.6) < 0.25) alb = vec3(0.05, 0.05, 0.048);
    }
    if (abs(p.x) < 0.32 && abs(p.z - 8.6) < 0.32) alb = vec3(0.012) * (0.6 + 0.4 * step(0.5, fract((p.x + p.z) * 8.0)));
  } else if (h.m < 2.5) {
    alb = facade(h.uv, h.s, h.id, p, em);
  } else if (h.m < 3.5) {
    alb = street(h.uv, h.id, h.s, em);
  } else if (h.m < 4.5) {
    alb = lin(vec3(0.62, 0.56, 0.48)) * 0.32 * (0.55 + 0.6 * fbm(h.uv * 1.3));
    if (abs(h.uv.x - 0.5) < 0.48 && h.uv.y < 2.2) alb = lin(vec3(0.36, 0.2, 0.11)) * 0.4 * (0.75 + 0.25 * sin(h.uv.x * 50.0));
    if (abs(h.uv.x + 0.9) < 0.45 && h.uv.y > 4.0 && h.uv.y < 5.2) { alb = vec3(0.005); em = lin(vec3(1.0, 0.68, 0.36)) * 0.2; }
  } else if (h.m < 5.5) {
    float id = h.id;
    if (id < 0.5) { alb = lin(vec3(0.6, 0.68, 0.78)) * 0.5 * (0.88 + 0.12 * n2(vec2((p.x + p.z) * 3.0, p.y * 90.0))); if (fract((p.x + p.z) * 1.6) < 0.022 || abs(p.y - 0.61) < 0.007) alb *= 0.45; }
    else if (id < 1.5) alb = lin(vec3(0.62, 0.7, 0.8)) * 0.62;
    else if (id < 2.5) alb = lin(vec3(0.5, 0.31, 0.16)) * 0.55 * (0.8 + 0.2 * sin(p.y * 60.0 + p.z * 3.0));
    else if (id < 3.5) alb = lin(vec3(0.66, 0.68, 0.7)) * 0.45;
    else if (id < 4.5) {
      alb = vec3(0.02);
      if (n.y > 0.5) {
        alb = vec3(0.0);
        em = lin(vec3(1.0, 0.42, 0.1)) * (0.25 + 1.1 * pow(n2(p.xz * 13.0 + vec2(uTime * 0.5, 0.0)), 3.0)) * (0.85 + 0.15 * sin(uTime * 7.0));
      }
    }
    else if (id < 5.5) { alb = lin(vec3(0.82, 0.23, 0.17)) * 0.75; if (n.y > 0.5) alb *= 1.15; }
    else if (id < 6.5) alb = lin(vec3(0.62, 0.64, 0.66)) * 0.32;
    else if (id < 7.5) alb = lin(vec3(0.58, 0.57, 0.54)) * 0.32 * (0.7 + 0.4 * fbm(vec2(p.y * 2.0, p.z)));
    else if (id < 8.5) alb = vec3(0.012);
    else if (id < 9.5) alb = lin(vec3(0.66, 0.15, 0.11)) * 0.45;
    else if (id < 11.5) alb = lin(vec3(0.7, 0.1, 0.08)) * 0.55;
    else if (id < 12.5) alb = lin(vec3(0.15, 0.3, 0.6)) * 0.5;
    else if (id < 13.5) alb = lin(vec3(0.6, 0.3, 0.18)) * 0.5;
    else { alb = vec3(0.1); em = lin(vec3(0.82, 0.93, 1.0)) * 2.6; }
  } else if (h.m < 6.5) {
    alb = vec3(0.02, 0.025, 0.03);
    float shelf = step(0.5, fract((p.y - 0.92) * 6.0));
    em = lin(vec3(1.0, 0.74, 0.42)) * (0.08 + 0.22 * uLit.x) * (0.6 + 0.4 * shelf) * (0.8 + 0.2 * n2(vec2(p.x * 9.0, p.y * 4.0)));
  } else if (h.m < 7.5) {
    vec4 t4 = atlas4(h.id, h.uv);
    vec3 tx = lin(t4.rgb);
    float L = litOf(h.id);
    if (L >= 0.0) {
      float lum = dot(tx, vec3(0.2126, 0.7152, 0.0722));
      alb = mix(mix(vec3(lum), tx, 0.55) * 0.45, tx, L);
      em = tx * 0.26 * L;
    } else alb = tx * 0.75;
    if (h.id < 0.5) {
      float a = t4.a;
      alb = mix(vec3(0.02, 0.025, 0.03), alb, a);
      em = mix(loaves(h.uv), em, a) + (1.0 - a) * lin(vec3(1.0, 0.8, 0.55)) * 0.05 * ss(0.12, 0.0, abs(h.uv.x - h.uv.y * 0.5 - 0.3));
    }
  } else if (h.m < 8.5) {
    alb = lin(vec3(0.12, 0.34, 0.72)) * 0.6 * (0.78 + 0.22 * sin(h.uv.x * 22.0 + sin(h.uv.y * 6.0)));
    em = lin(vec3(0.12, 0.34, 0.72)) * 0.025 * uLit.w;
  } else {
    float nz = n3(p * 9.0);
    n = normalize(n + (vec3(n3(p * 7.0 + 3.1), n3(p * 7.0 + 5.7), nz) - 0.5) * 0.9);
    alb = lin(vec3(0.3, 0.5, 0.2)) * 0.7 * (0.55 + 0.7 * nz);
  }
  // góc khuất tối lại: chân tường, mép nhà, lề đường sát tường
  float ao = 1.0;
  if (h.m > 1.5 && h.m < 2.5) ao = mix(0.38, 1.0, ss(0.0, 1.2, p.y)) * mix(0.55, 1.0, ss(0.0, 0.3, min(h.uv.x, SEG - h.uv.x)));
  else if (h.m < 1.5 && p.z > Z0) ao = mix(0.4, 1.0, ss(0.0, 0.6, W - abs(p.x)));
  return alb * lightAt(p + n * 0.02, n) * ao + em;
}
// khí trong hẻm: ấm quanh dây đèn, lạnh dần lên cao và ngoài phố
vec3 fogCol(vec3 ro, vec3 rd, float t) {
  float tm = min(t, 40.0);
  float ym = ro.y + rd.y * tm * 0.5;
  float zm = ro.z + rd.z * tm * 0.5;
  float warm = exp(-(ym - 3.0) * (ym - 3.0) / 5.0) * ss(Z0 - 1.0, Z0 + 2.0, zm) * clamp(uOn / 60.0, 0.0, 1.0);
  return mix(vec3(0.005, 0.0072, 0.013), vec3(0.036, 0.021, 0.011), warm);
}

/* ---- ánh sáng phát ra: bóng đèn, đèn gánh, đèn phố, xe máy ---- */
vec3 glow(vec3 ro, vec3 rd, float tmax, vec3 p, vec3 c, float r, float b, float st) {
  vec3 w = p - ro;
  float tb = dot(w, rd);
  if (tb < 0.05 || tb > tmax) return vec3(0.0);
  vec3 q = w - rd * tb;
  q.y *= st;
  float a2 = dot(q, q) / (tb * tb);
  float rr = r / tb;
  float core = ss(rr * 1.3, rr * 0.45, sqrt(a2));
  float bl = b * (0.00032 / (a2 + 0.0005) + 0.00004 / (a2 + 0.00002));
  return c * (core * 5.0 + bl / (1.0 + tb * 0.12));
}
vec3 bulbs(vec3 ro, vec3 rd, float tmax, float st) {
  vec3 acc = vec3(0.0);
  vec3 bc = vec3(1.0, 0.62, 0.26);
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    if (uOn <= fi * 6.0) break;
    vec3 a = spanA(fi), b = spanB(fi);
    vec3 v = (a + b) * 0.5 - ro;
    float tc = dot(v, rd);
    float d2 = dot(v, v) - tc * tc;
    if (tc < -3.0 || d2 > 9.0 + max(tc, 0.0) * max(tc, 0.0) * 0.3) continue;
    for (int k = 0; k < 6; k++) {
      float idx = fi * 6.0 + float(k);
      float on = clamp(uOn - idx, 0.0, 1.0);
      if (on <= 0.0) break;
      float t = (float(k) + 0.5) / 6.0;
      vec3 p = mix(a, b, t);
      p.y -= 0.42 * 4.0 * t * (1.0 - t) + 0.1;
      float fl = 1.0 - uFlick * 0.55 * step(0.994, h11(idx * 1.7 + floor(uTime * 12.0)));
      float wave = 1.0 + uCele * 2.4 * pow(0.5 + 0.5 * sin(idx * 0.5 - uTime * 6.0), 8.0);
      acc += glow(ro, rd, tmax, p, bc, 0.045, 1.0, st) * on * fl * wave;
    }
  }
  acc += glow(ro, rd, tmax, vec3(0.55, 1.78, uGz), vec3(1.0, 0.62, 0.22), 0.05, 0.9, st);
  acc += glow(ro, rd, tmax, vec3(-1.3, 2.12, 26.5), vec3(1.0, 0.6, 0.2), 0.045, 0.9, st);
  acc += glow(ro, rd, tmax, vec3(0.9, 3.1, 35.75), vec3(1.0, 0.6, 0.25), 0.04, 0.6, st);
  acc += glow(ro, rd, tmax, vec3(-7.0, 6.6, -12.5), vec3(1.0, 0.55, 0.2), 0.12, 2.2, st);
  acc += glow(ro, rd, tmax, vec3(7.5, 6.6, -12.5), vec3(1.0, 0.55, 0.2), 0.12, 2.2, st);
  vec3 tc = vec3(0.55, 0.78, 1.0);
  acc += glow(ro, rd, tmax, vec3(-1.70, 2.445, 12.5), tc, 0.025, 0.4, st) + glow(ro, rd, tmax, vec3(-1.70, 2.445, 12.9), tc, 0.025, 0.4, st);
  acc += glow(ro, rd, tmax, vec3(1.70, 2.425, 19.8), tc, 0.025, 0.4, st) + glow(ro, rd, tmax, vec3(1.70, 2.425, 20.2), tc, 0.025, 0.4, st);
  for (int m = 0; m < 3; m++) {
    float fm = float(m);
    float dir = m == 1 ? -1.0 : 1.0;
    float x = (mod(uTime * (7.0 + fm * 2.0) + fm * 23.0, 70.0) - 35.0) * dir;
    float z = -4.5 - fm * 2.2;
    acc += glow(ro, rd, tmax, vec3(x + dir * 0.8, 0.95, z), vec3(1.0, 0.85, 0.6), 0.05, 1.2, st);
    acc += glow(ro, rd, tmax, vec3(x - dir * 0.8, 0.8, z), vec3(1.0, 0.08, 0.04), 0.03, 0.4, st);
  }
  return acc;
}

/* ---- dây điện chằng chịt và dây đèn: mỗi sợi là một đường cong trong một mặt phẳng ---- */
float wires(vec3 ro, vec3 rd, float tmax) {
  float cov = 0.0;
  if (abs(rd.z) > 1e-4) {
    for (int j = 0; j < 7; j++) {
      float fj = float(j);
      float zc = 2.5 + fj * 5.1 + h11(fj * 3.3) * 1.5;
      float t = (zc - ro.z) / rd.z;
      if (t <= 0.0 || t >= tmax) continue;
      vec3 p = ro + rd * t;
      if (abs(p.x) > W) continue;
      float px = t * uPix * 1.2 / max(abs(rd.z), 0.25);
      for (int s = 0; s < 3; s++) {
        float fs = float(s);
        float base = 5.4 + h11(fj * 7.1 + fs) * 1.6, sag = 0.35 + h11(fj + fs * 5.0) * 0.5;
        float yc = base - sag * (1.0 - (p.x / W) * (p.x / W));
        cov = max(cov, 1.0 - ss(0.0024, 0.012 + px, abs(p.y - yc)));
      }
    }
  }
  if (abs(rd.x) > 1e-4) {
    for (int j = 0; j < 4; j++) {
      float fj = float(j);
      float xc = j == 0 ? -1.25 : j == 1 ? -0.95 : j == 2 ? 1.0 : 1.3;
      float t = (xc - ro.x) / rd.x;
      if (t <= 0.0 || t >= tmax) continue;
      vec3 p = ro + rd * t;
      if (p.z < Z0 || p.z > Z1) continue;
      float f = fract((p.z - Z0 - fj * 1.3) / 8.0);
      float yc = 6.6 + fj * 0.18 - 0.55 * 4.0 * f * (1.0 - f);
      float px = t * uPix * 1.2 / max(abs(rd.x), 0.25);
      cov = max(cov, 1.0 - ss(0.003, 0.014 + px, abs(p.y - yc)));
    }
  }
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec3 a = spanA(fi), b = spanB(fi);
    vec2 hd = (b - a).xz;
    vec3 nrm = normalize(vec3(-hd.y, 0.0, hd.x));
    float dn = dot(rd, nrm);
    if (abs(dn) < 1e-4) continue;
    float t = dot(a - ro, nrm) / dn;
    if (t <= 0.0 || t >= tmax) continue;
    vec3 p = ro + rd * t;
    float s = dot(p.xz - a.xz, hd) / dot(hd, hd);
    if (s < 0.0 || s > 1.0) continue;
    float yc = 3.45 - 0.42 * 4.0 * s * (1.0 - s);
    float px = t * uPix * 1.2 / max(abs(dn), 0.25);
    cov = max(cov, 1.0 - ss(0.002, 0.01 + px, abs(p.y - yc)));
  }
  return cov;
}

/* ---- khói, hơi nước: dò theo tia qua một cột khí nở dần khi bay lên ---- */
vec4 plume(vec3 ro, vec3 rd, float tmax, vec3 b, float r0, float grow, float hh, float drift, vec3 c0, vec3 c1, float k) {
  float R = r0 + grow * hh + abs(drift) * hh + 0.1;
  vec2 oc = ro.xz - b.xz;
  vec2 d = rd.xz;
  float a = dot(d, d), bb = dot(oc, d), c = dot(oc, oc) - R * R;
  float disc = bb * bb - a * c;
  if (disc < 0.0 || a < 1e-6) return vec4(0.0);
  float sq = sqrt(disc);
  float t0 = max((-bb - sq) / a, 0.0), t1 = min((-bb + sq) / a, tmax);
  if (t1 <= t0) return vec4(0.0);
  float acc = 0.0, hsum = 0.0;
  float jit = h21(gl_FragCoord.xy * 0.73 + uSeed);
  for (int i = 0; i < 12; i++) {
    float t = mix(t0, t1, (float(i) + jit) / 12.0);
    vec3 p = ro + rd * t;
    float y = p.y - b.y;
    if (y < 0.0 || y > hh) continue;
    vec3 c3 = p - vec3(b.x + y * drift, 0.0, b.z);
    float r = length(c3.xz) / (r0 + y * grow);
    float dens = n3(vec3(c3.x * 3.0, p.y * 2.2 - uTime * 0.9, c3.z * 3.0)) * (1.0 - ss(0.25, 1.0, r)) * (1.0 - ss(hh * 0.45, hh, y)) * ss(0.0, 0.3, y);
    acc += dens * (t1 - t0) / 12.0 * k;
    hsum += dens * y;
  }
  if (acc <= 0.0) return vec4(0.0);
  float hy = hsum / max(acc * 12.0 / ((t1 - t0) * k), 1e-4);
  return vec4(mix(c0, c1, ss(0.0, hh * 0.6, hy)), clamp(acc, 0.0, 0.85));
}

/* ---- ảnh 360° của nhóm: chiếu lên mặt cầu (2:1) hoặc mặt trụ (ảnh toàn cảnh điện thoại) ---- */
vec3 photo(vec3 rd) {
  float yaw = atan(rd.x, rd.z) + uPanoP.w;
  vec2 uv;
  float ok = 1.0;
  if (uPanoP.x < 0.5) {
    uv = vec2(yaw / (2.0 * PI) + 0.5, acos(clamp(rd.y, -1.0, 1.0)) / PI);
  } else {
    yaw = mod(yaw + PI, 2.0 * PI) - PI;
    float hy = rd.y / max(length(rd.xz), 1e-4);
    uv = vec2(yaw / uPanoP.y + 0.5, 0.5 - hy / (2.0 * uPanoP.z));
    if (uPanoP.y < 6.2) ok = ss(0.0, 0.02, uv.x) * ss(1.0, 0.98, uv.x);
    ok *= ss(-0.01, 0.03, uv.y) * ss(1.01, 0.97, uv.y);
  }
  vec2 uvA = vec2(fract(uv.x), clamp(uv.y, 0.0, 1.0));
#ifdef GL_OES_standard_derivatives
  vec2 uvB = vec2(fract(uv.x + 0.5) - 0.5, uvA.y);
  if (fwidth(uvA.x) > fwidth(uvB.x) + 1e-6) uvA = uvB;
#endif
  vec3 c = texture2D(uPano, uvA).rgb;
  return mix(vec3(0.05, 0.055, 0.065), c, ok);
}

/* ---- mưa lất phất ---- */
// vòng gợn khi hạt mưa rơi xuống vũng nước
vec2 ripple(vec2 q) {
  vec2 acc = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 g = q * 2.6 + vec2(float(k) * 0.43, float(k) * 0.71);
    vec2 c = floor(g);
    float h = h21(c + float(k) * 19.0);
    vec2 d = fract(g) - 0.5 - (vec2(h, h21(c + 5.3)) - 0.5) * 0.4;
    float L = length(d);
    float ph = fract(uTime * 0.85 + h * 9.0);
    float r = ph * 0.42;
    float w = sin((L - r) * 55.0) * ss(0.07, 0.0, abs(L - r)) * (1.0 - ph) * (1.0 - ph);
    acc += d / max(L, 1e-3) * w;
  }
  return acc * 0.09;
}
// hạt mưa: ba lớp trên ba mặt trụ quanh người đứng, gắn theo hướng trong thế giới nên quay đầu thì mưa đứng yên;
// hạt sáng lên khi rơi ngang quầng bóng đèn
vec3 rain(vec3 ro, vec3 rd, float tmax, vec3 gw) {
  float a = length(rd.xz);
  if (a < 0.03) return vec3(0.0);
  float ang = atan(rd.x, rd.z);
  vec3 lc = vec3(0.012, 0.014, 0.02) + min(gw, vec3(1.2)) * 0.4 + vec3(0.03, 0.02, 0.01) * clamp(uOn / 60.0, 0.0, 1.0);
  float acc = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float R = 0.9 + fi * 0.8 + fi * fi * 1.6;
    float t = R / a;
    if (t > tmax) continue;
    float y = ro.y + rd.y * t;
    if (y < 0.0 || y > 8.0) continue;
    float cols = floor(110.0 * R);
    float u = (ang / 6.2832 + 0.5) * cols;
    float c = floor(u), fu = fract(u);
    float h = h11(c * 1.31 + fi * 17.7);
    if (h < 0.55) continue;
    float v = y * (0.55 - fi * 0.1) + uTime * (2.2 + h * 1.4) + h * 31.0;
    float seg = fract(v);
    float len = 0.16 + 0.1 * h;
    float wc = uPix * (2.2 - fi * 0.6) * cols / 6.2832 / max(a, 0.3);
    float xl = 1.0 - ss(wc * 0.5, wc * 1.5, abs(fu - 0.3 - 0.4 * h));
    float yl = ss(len, len * 0.4, seg) * ss(0.0, 0.02, seg);
    acc += xl * yl * (0.9 - fi * 0.25);
  }
  return lc * acc;
}

void main() {
  vec3 rd = normalize(uF + vP.x * uTanY * uAsp * uR + vP.y * uTanY * uU);
  vec3 col;
  if (uMode > 0.5) {
    col = photo(rd);
  } else {
    vec3 ro = uCam;
    Hit h = trace(ro, rd);
    col = surf(h, ro, rd);
    if (h.m > 0.5 && h.m < 1.5) {
      vec3 p = ro + rd * h.t;
      float pud = ss(0.58, 0.66, fbm(p.xz * 0.3 + 4.0));
      if (p.z < Z0) pud *= 0.6;
      float rough = mix(0.1, 0.012, pud);
      vec2 rp = uRain > 0.0 ? ripple(p.xz) * uRain * pud : vec2(0.0);
      vec3 n = normalize(vec3((n2(p.xz * 7.0) - 0.5) * rough + rp.x, 1.0, (n2(p.xz * 7.0 + 9.0) - 0.5) * rough + rp.y));
      vec3 rr = reflect(rd, n);
      Hit h2 = trace(p + vec3(0.0, 0.002, 0.0), rr);
      vec3 rc = surf(h2, p, rr);
      rc = mix(rc, fogCol(p, rr, h2.t), h2.m < 0.5 ? 0.0 : 1.0 - exp(-min(h2.t, 60.0) * 0.022));
      rc += bulbs(p, rr, h2.t, mix(0.25, 1.0, pud));
      float fr = 0.04 + 0.96 * pow(1.0 - max(-rd.y, 0.0), 5.0);
      col += rc * mix(0.05 + 0.28 * fr, 0.72, pud);
    }
    col = mix(col, fogCol(ro, rd, h.t), h.m < 0.5 ? 0.0 : 1.0 - exp(-min(h.t, 60.0) * 0.022));
    vec3 gw = bulbs(ro, rd, h.t, 1.0);
    col += gw;
    vec4 sm = plume(ro, rd, h.t, vec3(1.28, 0.8, 16.0), 0.24, 0.26, 3.8, -0.16, lin(vec3(1.0, 0.52, 0.22)) * 0.4, lin(vec3(0.72, 0.7, 0.66)) * 0.2, 2.6);
    col = mix(col, sm.rgb, sm.a);
    vec4 st = plume(ro, rd, h.t, vec3(0.55, 1.16, uGz), 0.12, 0.2, 1.25, 0.0, lin(vec3(0.95, 0.86, 0.72)) * 0.3, lin(vec3(0.85, 0.82, 0.78)) * 0.18, 1.8);
    col = mix(col, st.rgb, st.a);
    float wc = wires(ro, rd, h.t);
    col = mix(col, vec3(0.0015, 0.0015, 0.002) + col * 0.12, wc);
    if (uRain > 0.0) col += rain(ro, rd, h.t, gw) * uRain;
    col *= uExpo;
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
    // chỉnh màu kiểu phim đêm: vùng tối ngả xanh lạnh, vùng sáng ngả vàng ấm, màu sơn nhà tươi lại
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, 1.1);
    col += vec3(-0.006, 0.004, 0.022) * (1.0 - ss(0.0, 0.32, lum)) * ss(0.0, 0.05, lum);
    col += vec3(0.018, 0.006, -0.014) * ss(0.45, 0.9, lum);
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
  }
  vec2 v = vP * vec2(0.85, 1.0);
  col *= 1.0 - 0.32 * dot(v, v) * 0.5;
  col += (h21(gl_FragCoord.xy + uSeed) - 0.5) * 0.02;
  col *= 1.0 - uFade;
  gl_FragColor = vec4(col, 1.0);
}`;

  /* ---------- biển hiệu vẽ bằng canvas, dán vào shader thành texture ---------- */
  const F_SIGN = '"Anton","Be Vietnam Pro",sans-serif', F_MARK = '"Sriracha","Be Vietnam Pro",sans-serif';
  const F_BRUSH = '"Protest Revolution","Be Vietnam Pro",sans-serif', F_BODY = '"Be Vietnam Pro",system-ui,sans-serif';
  function fit(g, txt, fam, size, maxW, weight) {
    let s = size;
    while (s > 12) { g.font = `${weight || ''} ${s}px ${fam}`; if (g.measureText(txt).width <= maxW) break; s -= 4; }
    return s;
  }
  function rough(g, x, y, w, h, j) {
    const r = () => (Math.random() - .5) * j;
    g.beginPath(); g.moveTo(x + r(), y + r());
    for (let i = 1; i <= 6; i++) g.lineTo(x + w * i / 6 + r(), y + r());
    for (let i = 1; i <= 3; i++) g.lineTo(x + w + r(), y + h * i / 3 + r());
    for (let i = 5; i >= 0; i--) g.lineTo(x + w * i / 6 + r(), y + h + r());
    for (let i = 2; i >= 1; i--) g.lineTo(x + r(), y + h * i / 3 + r());
    g.closePath();
  }
  function rivets(g, w, h, m) {
    [[m, m], [w - m, m], [m, h - m], [w - m, h - m]].forEach(([x, y]) => {
      g.fillStyle = '#f0d6c8'; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(x + 2, y + 2, 3, 0, TAU); g.fill();
    });
  }
  function weather(g, w, h, n, a) {
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${Math.random() < .5 ? '40,25,15' : '255,240,220'},${a * Math.random()})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
  }
  function drawAtlas() {
    const c = document.createElement('canvas'); c.width = 2048; c.height = 2048;
    const g = c.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, 2048, 2048);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    // 0 · mặt kính xe bánh mì: khung nhôm, chữ sơn đỏ viền vàng ở nửa trên; phần kính trong suốt để nhìn thấy kệ bánh
    g.save(); g.translate(0, 0); { const w = 1024, h = 440;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#c9d1d8'; g.fillRect(0, 0, w, 22); g.fillRect(0, h - 22, w, 22); g.fillRect(0, 0, 22, h); g.fillRect(w - 22, 0, 22, h);
      g.fillStyle = '#8e979f'; g.fillRect(22, 22, w - 44, 4); g.fillRect(22, h - 26, w - 44, 4); g.fillRect(22, 22, 4, h - 44); g.fillRect(w - 26, 22, 4, h - 44);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.beginPath(); g.moveTo(w * .58, 26); g.lineTo(w * .67, 26); g.lineTo(w * .52, h - 26); g.lineTo(w * .43, h - 26); g.closePath(); g.fill();
      const s = fit(g, 'BÁNH MÌ', F_SIGN, 190, w - 170);
      g.lineWidth = s * .13; g.strokeStyle = '#ffd400'; g.strokeText('BÁNH MÌ', w / 2, h * .5);
      g.fillStyle = '#e1251b'; g.fillText('BÁNH MÌ', w / 2, h * .5);
    } g.restore();
    // 1 · bìa carton gánh hủ tiếu, chữ marker
    g.save(); g.translate(1024, 0); { const w = 512, h = 376;
      g.fillStyle = '#c9a46e'; rough(g, 8, 10, w - 16, h - 20, 10); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 2;
      for (let x = 14; x < w; x += 11) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      weather(g, w, h, 500, .25); g.restore();
      g.fillStyle = '#17140f'; fit(g, 'hủ tiếu gõ', F_MARK, 112, w - 60); g.fillText('hủ tiếu gõ', w / 2, h * .54);
      g.font = `46px ${F_MARK}`; g.fillStyle = '#4a3920'; g.fillText('nghe gõ là gọi', w / 2, h * .82);
    } g.restore();
    // 2 · biển tôn đỏ cơm tấm treo ngang hẻm
    g.save(); g.translate(0, 448); { const w = 768, h = 496;
      g.fillStyle = '#d8322a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f4e9e0'; g.lineWidth = 12; g.strokeRect(24, 24, w - 48, h - 48);
      rivets(g, w, h, 44); weather(g, w, h, 900, .3);
      g.fillStyle = '#fff'; fit(g, 'CƠM TẤM', F_SIGN, 210, w - 130); g.fillText('CƠM TẤM', w / 2, h * .6);
      g.font = `64px ${F_SIGN}`; g.fillText('SƯỜN · BÌ · CHẢ', w / 2, h * .83);
    } g.restore();
    // 3 · diềm bạt xanh quán cà phê
    g.save(); g.translate(1024, 384); { const w = 1024, h = 440;
      g.fillStyle = '#1f57b8'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.045)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
      g.fillStyle = 'rgba(0,0,0,.06)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
      g.setLineDash([22, 14]); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 5; g.strokeRect(22, 22, w - 44, h - 44); g.setLineDash([]);
      g.fillStyle = '#fff'; fit(g, 'Cà phê', F_BRUSH, 240, w - 180); g.fillText('Cà phê', w / 2, h * .6);
      g.font = `700 42px ${F_BODY}`; g.fillStyle = '#ffd400'; g.fillText('sữa đá · đen đá · bạc xỉu', w / 2, h * .84);
    } g.restore();
    // 4 · băng rôn tôn trên mặt tiền cơm tấm
    g.save(); g.translate(768, 832); { const w = 1280, h = 128;
      g.fillStyle = '#d8322a'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f4e9e0'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); weather(g, w, h, 500, .3);
      g.fillStyle = '#fff'; fit(g, 'SƯỜN · BÌ · CHẢ · TRỨNG · CƠM TẤM', F_SIGN, 86, w - 90); g.fillText('SƯỜN · BÌ · CHẢ · TRỨNG · CƠM TẤM', w / 2, h * .76);
    } g.restore();
    // 5 · bảng tên hẻm xanh
    g.save(); g.translate(1536, 0); { const w = 512, h = 192;
      g.fillStyle = '#17448f'; g.fillRect(4, 4, w - 8, h - 8);
      g.strokeStyle = '#f2efe8'; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
      g.fillStyle = '#f2efe8'; g.font = `800 34px ${F_BODY}`; g.fillText('HẺM', w / 2, 72);
      fit(g, 'CHUẨN VỊ', F_BODY, 66, w - 80, 800); g.fillText('CHUẨN VỊ', w / 2, 146);
    } g.restore();
    // 6 · biển tạp hóa cũ, phai màu
    g.save(); g.translate(1536, 192); { const w = 512, h = 192;
      g.fillStyle = '#d9b84a'; g.fillRect(4, 4, w - 8, h - 8); weather(g, w, h, 1400, .45);
      g.fillStyle = '#b3241d'; fit(g, 'TẠP HÓA', F_SIGN, 132, w - 70); g.fillText('TẠP HÓA', w / 2, h * .76);
    } g.restore();
    // 7 · biển hớt tóc
    g.save(); g.translate(768, 448); { const w = 256, h = 128;
      g.fillStyle = '#e9e4da'; g.fillRect(3, 3, w - 6, h - 6); weather(g, w, h, 300, .35);
      g.fillStyle = '#1f57b8'; fit(g, 'HỚT TÓC', F_BODY, 52, w - 36, 800); g.fillText('HỚT TÓC', w / 2, h * .66);
    } g.restore();
    // 8–10 · thực đơn viết tay trên carton, dán ở từng quán (chỉ tên món, không ghi giá)
    const menu = (x, y, w, h, lines) => {
      g.save(); g.translate(x, y);
      g.fillStyle = '#c9a46e'; rough(g, 8, 8, w - 16, h - 16, 9); g.fill();
      g.save(); g.clip(); g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 2;
      for (let i = 14; i < w; i += 11) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
      weather(g, w, h, 400, .22); g.restore();
      g.fillStyle = '#17140f'; g.textAlign = 'left';
      const lh = (h - 60) / lines.length;
      lines.forEach((t, i) => { fit(g, t, F_MARK, Math.min(70, lh * .78), w - 70); g.fillText(t, 36, 30 + lh * (i + .8)); });
      g.restore(); g.textAlign = 'center';
    };
    menu(0, 1024, 512, 410, ['Ổ thập cẩm', 'Ổ pate', 'Ổ chả lụa', 'Bánh mì không']);
    menu(512, 1024, 512, 457, ['Sườn bì chả', 'Sườn ốp la', 'Thêm mỡ hành', 'Canh rau']);
    menu(1024, 1024, 512, 403, ['Sữa đá', 'Đen đá', 'Bạc xỉu', 'Trà đá tự rót']);
    return c;
  }

  /* ---------- hậu kỳ: quầng sáng (bloom) quanh bóng đèn, biển quán, khung cửa ----------
     Cảnh được vẽ vào một tấm ảnh trung gian; lọc lấy vùng sáng, làm nhòe ở 1/4 và 1/8 độ phân giải
     rồi phủ lại kiểu "screen" để đèn tỏa sáng như qua ống kính máy quay mà không cháy trắng. */
  const PP_BRIGHT = `precision mediump float; varying vec2 vP; uniform sampler2D uT; uniform vec2 uPx;
void main() { vec2 uv = vP * 0.5 + 0.5; vec3 c = vec3(0.0);
  c += texture2D(uT, uv + uPx * vec2(-1.0, -1.0)).rgb; c += texture2D(uT, uv + uPx * vec2(1.0, -1.0)).rgb;
  c += texture2D(uT, uv + uPx * vec2(-1.0, 1.0)).rgb; c += texture2D(uT, uv + uPx * vec2(1.0, 1.0)).rgb;
  c *= 0.25; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(c * smoothstep(0.58, 0.96, l), 1.0); }`;
  const PP_BLUR = `precision mediump float; varying vec2 vP; uniform sampler2D uT; uniform vec2 uPx;
void main() { vec2 uv = vP * 0.5 + 0.5; vec3 c = texture2D(uT, uv).rgb * 0.227;
  c += (texture2D(uT, uv + uPx * 1.385).rgb + texture2D(uT, uv - uPx * 1.385).rgb) * 0.316;
  c += (texture2D(uT, uv + uPx * 3.231).rgb + texture2D(uT, uv - uPx * 3.231).rgb) * 0.07;
  gl_FragColor = vec4(c, 1.0); }`;
  const PP_COMP = `precision mediump float; varying vec2 vP; uniform sampler2D uT; uniform sampler2D uB1; uniform sampler2D uB2; uniform float uK;
void main() { vec2 uv = vP * 0.5 + 0.5; vec3 c = texture2D(uT, uv).rgb;
  vec3 b = texture2D(uB1, uv).rgb * 0.85 + texture2D(uB2, uv).rgb * 1.15;
  c = 1.0 - (1.0 - c) * (1.0 - clamp(b * uK, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0); }`;
  let pp = null;
  function makeProg(fsSrc, names) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fsSrc]].forEach(([type, src]) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    });
    gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}; names.forEach(n => { u[n] = gl.getUniformLocation(p, n); });
    return { p, u };
  }
  function initPost() {
    pp = null;
    try {
      const bright = makeProg(PP_BRIGHT, ['uT', 'uPx']), blur = makeProg(PP_BLUR, ['uT', 'uPx']), comp = makeProg(PP_COMP, ['uT', 'uB1', 'uB2', 'uK']);
      if (bright && blur && comp) pp = { bright, blur, comp, t: null, w: 0, h: 0 };
    } catch (e) { pp = null; }
  }
  function makeTarget(w, h) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { tex, fb, w, h } : null;
  }
  function sizePost(w, h) {
    if (!pp || (pp.w === w && pp.h === h && pp.t)) return;
    if (pp.t) Object.values(pp.t).forEach(t => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } });
    const q4 = [Math.max(1, Math.ceil(w / 4)), Math.max(1, Math.ceil(h / 4))], q8 = [Math.max(1, Math.ceil(w / 8)), Math.max(1, Math.ceil(h / 8))];
    const t = { scene: makeTarget(w, h), a: makeTarget(q4[0], q4[1]), b: makeTarget(q4[0], q4[1]), c: makeTarget(q8[0], q8[1]), d: makeTarget(q8[0], q8[1]) };
    if (Object.values(t).some(x => !x)) { pp = null; return; }
    pp.t = t; pp.w = w; pp.h = h;
  }
  function ppPass(pr, dst, src, px) {
    gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.uniform1i(pr.u.uT, 2);
    if (px) gl.uniform2f(pr.u.uPx, px[0], px[1]);
  }
  function post(bloomK) {
    const t = pp.t;
    ppPass(pp.bright, t.a, t.scene, [1 / t.scene.w, 1 / t.scene.h]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.blur, t.b, t.a, [1 / t.a.w, 0]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.blur, t.a, t.b, [0, 1 / t.a.h]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.blur, t.c, t.a, [1.5 / t.a.w, 0]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.blur, t.d, t.c, [0, 1.5 / t.c.h]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.blur, t.c, t.d, [2 / t.c.w, 0]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ppPass(pp.comp, null, t.scene);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t.a.tex); gl.uniform1i(pp.comp.u.uB1, 3);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t.c.tex); gl.uniform1i(pp.comp.u.uB2, 4);
    gl.uniform1f(pp.comp.u.uK, bloomK);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------- WebGL ---------- */
  let alley = null;              // bản Three.js (hem360-3d.js) khi dựng được
  let gl = null, prog = null, U = {}, texAtlas = null, texPano = null, anisoExt = null, maxTex = 4096, ready = false, failed = false;
  function blankTex(unit, rgb) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgb.concat(255)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  function upload(tex, unit, src, flip, wrapS) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!flip);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS || gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (anisoExt) gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  // biên dịch shader: shader lớn có thể mất vài giây trên máy yếu, nên nhờ trình duyệt biên dịch song song
  // (KHR_parallel_shader_compile) để trang không bị đứng; trong lúc chờ, màn hình hiện "Đang lên đèn…"
  let shaders = [];
  function initGL() {
    const opts = { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return null;
    try {
      gl.getExtension('OES_standard_derivatives');
      const par = gl.getExtension('KHR_parallel_shader_compile');
      anisoExt = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      const prec = hp && hp.precision > 0 ? 'highp' : 'mediump';
      const fs = '#ifdef GL_OES_standard_derivatives\n#extension GL_OES_standard_derivatives : enable\n#endif\nprecision ' + prec + ' float;\n' + FS_BODY;
      prog = gl.createProgram();
      shaders = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s;
      });
      gl.bindAttribLocation(prog, 0, 'aP'); gl.linkProgram(prog);
      return new Promise(res => {
        const check = () => {
          if (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) { setTimeout(check, 40); return; }
          res(finishGL());
        };
        check();
      });
    } catch (e) {
      console.warn('Hẻm 360°: không dựng được shader.', e && e.message);
      return null;
    }
  }
  function finishGL() {
    try {
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const logs = shaders.map(s => gl.getShaderInfoLog(s)).filter(Boolean).join('\n');
        throw new Error((logs || '') + (gl.getProgramInfoLog(prog) || 'link'));
      }
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      ['uCam', 'uR', 'uU', 'uF', 'uTanY', 'uAsp', 'uTime', 'uMode', 'uFade', 'uOn', 'uGz', 'uPix', 'uFlick', 'uExpo', 'uLit', 'uL', 'uLc', 'uAtlas', 'uPano', 'uPanoP', 'uSeed', 'uRain', 'uCele']
        .forEach(n => { U[n] = gl.getUniformLocation(prog, n) || gl.getUniformLocation(prog, n + '[0]'); });
      texAtlas = blankTex(0, [20, 20, 22]); texPano = blankTex(1, [12, 13, 16]);
      gl.uniform1i(U.uAtlas, 0); gl.uniform1i(U.uPano, 1);
      initPost();
      return true;
    } catch (e) {
      console.warn('Hẻm 360°: không dựng được shader.', e && e.message);
      return false;
    }
  }

  /* ---------- camera ---------- */
  const cam = { x: 0, y: EYE, z: POINTS[0].z, yaw: -.1, pitch: -.03, zoom: 1, bob: 0 };
  const IDLE_BASE = -.1;
  let F = [0, 0, 1], R = [1, 0, 0], Uv = [0, 1, 0], cw = 1, ch = 1, tanY = .58, asp = 1.6;
  function basis() {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    F = [sy * cp, sp, cy * cp]; R = [cy, 0, -sy];
    Uv = [F[1] * R[2], F[2] * R[0] - F[0] * R[2], -F[1] * R[0]];
    asp = cw / ch;
    const hBase = asp < 1 ? 1.45 : 1.62;
    let v = 2 * Math.atan(Math.tan(hBase / 2) / asp);
    v = Math.min(v, 1.78);
    tanY = Math.tan(v / 2) / cam.zoom;
  }
  const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
  const clampPitch = () => { const lim = mode === 'photo' && photoNow && photoNow.kind === 1 ? Math.atan(photoNow.vtan) * .92 : 1.3; cam.pitch = Math.max(-lim, Math.min(lim, cam.pitch)); };
  function eye() { return [cam.x, cam.y + cam.bob, cam.z]; }
  function project(p) {
    const e = eye(), v = [p[0] - e[0], p[1] - e[1], p[2] - e[2]];
    const z = v[0] * F[0] + v[1] * F[1] + v[2] * F[2];
    if (z < .12) return null;
    const x = (v[0] * R[0] + v[1] * R[1] + v[2] * R[2]) / (z * tanY * asp);
    const y = (v[0] * Uv[0] + v[1] * Uv[1] + v[2] * Uv[2]) / (z * tanY);
    return { x: (x * .5 + .5) * cw, y: (.5 - y * .5) * ch, z, d: Math.hypot(v[0], v[1], v[2]) };
  }
  const yawTo = p => Math.atan2(p[0] - cam.x, p[2] - cam.z);
  const pitchTo = p => { const e = eye(); return Math.atan2(p[1] - e[1], Math.hypot(p[0] - e[0], p[2] - e[2])); };
  const distTo = p => Math.hypot(p[0] - cam.x, p[2] - cam.z);

  // quay camera mượt tới một hướng
  let turn = null;
  function turnTo(yaw, pitch, dur) {
    const y0 = cam.yaw, p0 = cam.pitch, dy = wrap(yaw - y0);
    if (reduced || !dur) { cam.yaw = y0 + dy; cam.pitch = pitch; clampPitch(); turn = null; return; }
    turn = { t: 0, dur, y0, dy, p0, p1: pitch };
  }

  /* ---------- trạng thái ---------- */
  let mode = 'scene';            // 'scene' (hẻm dựng bằng code) hoặc 'photo' (ảnh nhóm chụp)
  let curPt = 0, walking = null, onCount = reduced ? BULBS : 0, litOn = false, firstSeen = false;
  let visible = false, running = false, interacted = false, idleT = 0, time = 0, scale = .75, fade = 0, held = false;
  const lit = {}, litTarget = {}, litStart = {}, lookT = {};
  STALLS.forEach(s => { lit[s.k] = 0; litTarget[s.k] = 0; lookT[s.k] = 0; });
  let stored = {};
  try { stored = JSON.parse(sessionStorage.getItem('sgcv.hem-den') || '{}') || {}; } catch (e) { stored = {}; }
  function visited(k) { try { return !!(APP.so && APP.so.get(k)); } catch (e) { return false; } }
  // nấc của quán trong sổ đi hẻm dùng chung với trang (app.js): 0 chưa ghé · 1 đã ghé · 2 đã gọi món · 3 chuẩn
  function trangThai(k) {
    try { if (APP.trangThai) return APP.trangThai(k); } catch (e) {}
    return visited(k) ? 2 : game.stamps[k] ? 1 : 0;
  }
  function lightSign(k, quiet) {
    if (litTarget[k]) return;
    litTarget[k] = 1; litStart[k] = time;
    if (reduced) lit[k] = 1;
    stored[k] = 1; try { sessionStorage.setItem('sgcv.hem-den', JSON.stringify(stored)); } catch (e) {}
    if (!quiet) {
      if (sp) sp.once('switchOn', anchorOf(byK[k]));
      say(`Biển ${byK[k].ten} đã sáng lên.`);
    }
  }
  STALLS.forEach(s => { if (stored[s.k] || visited(s.k)) { litTarget[s.k] = 1; lit[s.k] = 1; } });
  function anchorOf(s) { return s.k === 'hutieu' ? ganhPos(2.05) : s.sign; }

  /* ---------- ảnh 360° của nhóm ---------- */
  const CFG = window.HEM_360 && Array.isArray(window.HEM_360.diem) ? window.HEM_360 : null;
  let photos = [], photoNow = null;
  const deg = d => (+d || 0) * Math.PI / 180;
  function pot(n) { let p = 1; while (p < n) p *= 2; return p; }
  function loadImg(src) { return new Promise(res => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
  async function tryPhotos() {
    if (!CFG) return false;
    const list = await Promise.all(CFG.diem.map(d => d && d.anh ? loadImg(d.anh) : Promise.resolve(null)));
    photos = [];
    list.forEach((im, i) => {
      if (!im) return;
      const d = CFG.diem[i], ratio = im.naturalWidth / im.naturalHeight;
      const kieu = d.kieu || (Math.abs(ratio - 2) < .12 ? 'cau' : 'tru');
      const ngang = deg(d.ngang || 360), kind = kieu === 'cau' ? 0 : 1;
      const vtan = kind ? (ngang / ratio) / 2 : 1;   // ảnh trụ: chiều cao tương ứng với tan(nửa góc đứng)
      photos.push({ i, d, im, kind, ngang, vtan, huong: deg(d.huong), z: (POINTS[i] || POINTS[POINTS.length - 1]).z, ten: d.ten || (POINTS[i] && POINTS[i].ten) || 'Điểm ' + (i + 1) });
    });
    return photos.length > 0;
  }
  function photoTexture(ph) {
    const cap = Math.min(maxTex, coarse ? 4096 : 8192);
    let w = Math.min(cap, pot(ph.im.naturalWidth)), h = ph.kind ? Math.min(cap, pot(ph.im.naturalHeight)) : w / 2;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(ph.im, 0, 0, w, h);
    upload(texPano, 1, c, false, gl.REPEAT);
    photoNow = ph;
  }
  // hướng (độ) trong ảnh → vị trí 3D cách người xem 6 m, để chiếu điểm bấm lên màn hình
  function dirPoint(yawDeg, pitchDeg, dist) {
    const y = deg(yawDeg), p = deg(pitchDeg), e = [cam.x, EYE, cam.z], dd = dist || 6;
    return [e[0] + Math.sin(y) * Math.cos(p) * dd, e[1] + Math.sin(p) * dd, e[2] + Math.cos(y) * Math.cos(p) * dd];
  }

  /* ---------- điểm bấm: chính biển quán trong cảnh là chỗ bấm ----------
     Bốn góc của từng biển được chiếu lên màn hình thành một vùng bấm trong suốt phủ đúng lên biển.
     Rê chuột hay Tab tới thì biển sáng đèn và viền sáng lên; dưới biển có mẩu carton ghi số bước. */
  const SIGN = {
    banhmi: () => ({ z: 5.598, x: [-1.66, -0.54], y: [0.96, 1.42] }),
    hutieu: () => ({ z: GANH.z + (cam.z < GANH.z ? -0.47 : 0.47), x: [0.29, 0.81], y: [0.40, 0.84] }),
    comtam: () => ({ z: 15.0, x: [0.84, 1.78], y: [2.32, 2.92] }),
    caphe: () => ({ z: 23.58, x: [-1.79, -0.74], y: [1.86, 2.31] })
  };
  const spotEls = {};
  STALLS.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'spot'; b.dataset.k = s.k;
    b.innerHTML = `<span class="spot-frame" aria-hidden="true"></span><span class="spot-chip"><b>${s.ten}</b><small></small><svg aria-hidden="true"><use href="#i-arrow"/></svg></span>`;
    b.addEventListener('click', e => { e.stopPropagation(); interacted = true; hideHint(); openCard(s.k, true, true); });
    b.addEventListener('focus', () => { if (!pointerDown) face(s.k); });
    b.addEventListener('pointerenter', () => { if (mode === 'scene' && litOn) lightSign(s.k); });
    spotsEl.appendChild(b); spotEls[s.k] = b;
  });
  function signBox(s) {
    if (mode === 'scene') {
      const g = SIGN[s.k]();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, d = 0;
      for (const [x, y] of [[g.x[0], g.y[0]], [g.x[1], g.y[0]], [g.x[0], g.y[1]], [g.x[1], g.y[1]]]) {
        const pr = project([x, y, g.z]);
        if (!pr) return null;
        x0 = Math.min(x0, pr.x); x1 = Math.max(x1, pr.x); y0 = Math.min(y0, pr.y); y1 = Math.max(y1, pr.y); d = Math.max(d, pr.d);
      }
      return { x0, y0, x1, y1, d, dist: distTo([(g.x[0] + g.x[1]) / 2, 0, g.z]) };
    }
    const p = stallAt(s), pr = p && project(p);
    if (!pr) return null;
    return { x0: pr.x - 60, y0: pr.y - 26, x1: pr.x + 60, y1: pr.y + 26, d: pr.d, dist: null };
  }
  const bubble = document.createElement('p');
  bubble.className = 'spot-bubble'; bubble.hidden = true; bubble.setAttribute('aria-hidden', 'true');
  spotsEl.appendChild(bubble);
  const walkEls = [];
  [1, -1].forEach(dir => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'walk ' + (dir > 0 ? 'walk-fw' : 'walk-bk'); b.dataset.dir = dir;
    // hai vạch mũi tên sơn trên mặt đường, nằm theo phối cảnh
    b.innerHTML = '<svg aria-hidden="true" viewBox="0 0 48 48"><path class="c1" d="M9 31l15-11 15 11"/><path class="c2" d="M9 43l15-11 15 11"/></svg><span></span>';
    b.addEventListener('click', e => { e.stopPropagation(); walkTo(curPt + dir); });
    spotsEl.appendChild(b); walkEls.push(b);
  });
  function place(el, x, y, s, extra) { el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) ${extra || ''} scale(${s.toFixed(3)})`; }
  function stallAt(s) {
    if (mode === 'scene') return anchorOf(s);
    if (s.k === 'hutieu') return ganhPos(1.6);
    const conf = photoNow && photoNow.d.quan && photoNow.d.quan[s.k];
    return conf ? dirPoint(conf[0], conf[1], 6) : null;
  }
  // biển hay mũi tên đang ẩn thì cũng ra khỏi vòng Tab
  function setOff(el, v) { el.classList.toggle('off', v); el.tabIndex = v ? -1 : 0; }
  function updateSpots() {
    const pad = 24;
    STALLS.forEach(s => {
      const el = spotEls[s.k];
      if (mode === 'photo' && s.k === 'hutieu' && !sp && GANH.state === 'walk') { setOff(el, true); return; }
      const bx = signBox(s);
      const far = bx && mode === 'scene' && bx.d > (s.k === 'hutieu' ? 26 : 21);
      if (!bx || far || bx.x1 < -pad || bx.x0 > cw + pad || bx.y1 < -pad || bx.y0 > ch + pad) { setOff(el, true); return; }
      setOff(el, false);
      // vùng bấm tối thiểu 44 px cho ngón tay
      let w = bx.x1 - bx.x0, h = bx.y1 - bx.y0;
      const cx = (bx.x0 + bx.x1) / 2, cy = (bx.y0 + bx.y1) / 2, readable = h >= 30 && mode === 'scene' && (s.k !== 'hutieu' || bx.dist < 6);
      w = Math.max(w, 44); h = Math.max(h, 44);
      if (cx < 0 || cx > cw) { setOff(el, true); return; }
      el.style.width = w.toFixed(1) + 'px'; el.style.height = h.toFixed(1) + 'px';
      const chip = el.querySelector('.spot-chip'), chw = chip.offsetWidth || 80, left = cx - chw / 2;
      const dx = left < 10 ? 10 - left : left + chw > cw - 10 ? cw - 10 - (left + chw) : 0;
      chip.style.setProperty('--dx', dx.toFixed(1) + 'px');
      el.style.transform = `translate3d(${(cx - w / 2).toFixed(1)}px,${(cy - h / 2).toFixed(1)}px,0)`;
      el.dataset.d = bx.d.toFixed(2);
      el.classList.toggle('near', readable && lit[s.k] > .5);
      const sm = el.querySelector('small');
      const txt = s.k === 'hutieu' && GANH.state !== 'walk' ? 'đang ghé' : bx.dist != null ? buoc(bx.dist) : 'xem quán';
      if (sm.textContent !== txt) sm.textContent = txt;
      const label = `${s.ten}, ${whereOf(s)}${visited(s.k) ? ', đã ghé' : ''}. Bấm để xem quán.`;
      if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    });
    // hai mẩu giấy chồng lên nhau trên màn hình: mẩu của biển xa hơn tạm ẩn
    const shown = STALLS.map(s => spotEls[s.k]).filter(el => !el.classList.contains('off'))
      .map(el => ({ el, r: el.querySelector('.spot-chip').getBoundingClientRect(), f: el.getBoundingClientRect(), d: +el.dataset.d || 0 }))
      .sort((a, b) => a.d - b.d);
    const over = (a, b) => a.left < b.right + 6 && a.right > b.left - 6 && a.top < b.bottom + 4 && a.bottom > b.top - 4;
    // mẩu giấy của quán xa không được đè lên mẩu giấy hay biển của quán gần hơn
    shown.forEach((a, i) => { a.el.classList.toggle('behind', shown.slice(0, i).some(b => over(a.r, b.r) || over(a.r, b.f))); });
    // bong bóng lời chú bán hủ tiếu
    if (!bubble.hidden) {
      const pr = project(ganhPos(2.08));
      if (pr) { bubble.style.opacity = 1; place(bubble, pr.x, pr.y, 1, 'translate(-50%,-100%)'); } else bubble.style.opacity = 0;
    }
    // mũi tên đi tiếp
    walkEls.forEach(el => {
      const dir = +el.dataset.dir, to = curPt + dir, pts = pointList();
      if (to < 0 || to >= pts.length || walking) { setOff(el, true); return; }
      let p;
      if (mode === 'scene') p = [0, .04, cam.z + dir * 3.3];
      else { const c = photoNow && photoNow.d[dir > 0 ? 'toi' : 'lui']; p = dirPoint(c ? c[0] : (dir > 0 ? 0 : 180), c ? c[1] : -24, 3); }
      const pr = project(p);
      const label = (dir > 0 ? 'Đi tới ' : 'Lùi về ') + pts[to].ten.toLowerCase();
      const span = el.querySelector('span'); if (span.textContent !== label) span.textContent = label;
      el.setAttribute('aria-label', label);
      if (!pr || pr.x < 0 || pr.x > cw || pr.y < 0) { setOff(el, true); return; }
      setOff(el, false);
      // không để mũi tên đè lên bản đồ và nút ở hàng dưới
      place(el, pr.x, Math.min(pr.y, hudTop - 56), Math.max(.8, Math.min(1.1, 1.3 - pr.d / 8)), 'translate(-50%,-50%)');
    });
  }
  let hudTop = 9999;
  function measureHud() {
    const bot = q('.pano-bot');
    hudTop = bot ? bot.getBoundingClientRect().top - root.getBoundingClientRect().top : ch;
  }

  /* ---------- lời chỉ đường: hướng và số bước ---------- */
  function huong(rel) {
    const a = Math.abs(rel) * 180 / Math.PI, s = rel > 0 ? 'phải' : 'trái';
    if (a < 22) return 'ngay trước mặt';
    if (a < 68) return 'phía trước bên ' + s;
    if (a < 112) return 'bên tay ' + s;
    if (a < 158) return 'phía sau bên ' + s;
    return 'sau lưng';
  }
  function buoc(d) { const n = Math.max(1, Math.round(d / .7)); return n + ' bước'; }
  function whereOf(s) {
    const p = s.k === 'hutieu' ? ganhPos() : (mode === 'scene' ? s.sign : stallAt(s));
    if (!p) return 'chưa thấy ở chỗ này';
    const rel = wrap(yawTo(p) - cam.yaw);
    let h = huong(rel);
    // quán ở xa phía trước nhưng nép sát một bên hẻm: nói rõ bên nào (theo chiều mình đang đi dọc hẻm)
    const side = (p[0] - cam.x) * (Math.cos(cam.yaw) >= 0 ? 1 : -1);
    if (Math.abs(rel) < .38 && Math.abs(side) > .8) h = 'phía trước, sát bên ' + (side > 0 ? 'phải' : 'trái');
    return h + ' · ' + buoc(distTo(p));
  }
  function renderList() {
    if (!listEl) return;
    STALLS.forEach(s => {
      let li = listEl.querySelector(`[data-k="${s.k}"]`);
      if (!li) {
        li = document.createElement('li'); li.dataset.k = s.k;
        li.innerHTML = `<a href="${s.href}"><i class="mat-dot ${MAT_CLASS[s.mat]}" aria-hidden="true"></i>${s.ten}</a><span class="where"></span><em hidden>đã ghé</em>`;
        listEl.appendChild(li);
      }
      const w = li.querySelector('.where'), t = whereOf(s);
      if (w.textContent !== t) w.textContent = t;
      const st = trangThai(s.k), em = li.querySelector('em');
      em.hidden = !st; em.textContent = ['', 'đã ghé', 'đã gọi món', 'chuẩn'][st];
    });
  }

  /* ---------- tấm thẻ quán (vật liệu theo quán) ---------- */
  let cardK = null;
  const cardName = q('#pano-card-name'), cardLine = q('#pano-card-line'), cardState = q('#pano-card-state');
  const cardGo = q('#pano-card-go'), cardCall = q('#pano-card-call'), cardClose = q('#pano-card-close');
  function face(k) {
    const s = byK[k], p = stallAt(s);
    if (!p) return;
    turnTo(yawTo(p), Math.max(-.35, Math.min(.35, pitchTo(p) * .7)), .9);
    lightSign(k);
  }
  function openCard(k, turnView, focusIn) {
    const s = byK[k];
    cardK = k;
    if (turnView) face(k);
    cardEl.className = 'pano-card ' + MAT_CLASS[s.mat];
    cardName.textContent = s.ten;
    cardLine.textContent = s.loi;
    let st = game.stamps[k] ? 'Đã ghé trong hẻm. Vào quán để tự gọi món nha.' : 'Bạn chưa ghé quán này.';
    if (visited(k)) {
      let call = '';
      try { call = APP.callFor ? APP.callFor(k) : ''; } catch (e) { call = ''; }
      st = call ? `Sổ gọi món ghi: “${call}”` : 'Bạn đã ghé quán này.';
    }
    if (k === 'hutieu') {
      if (GANH.state === 'come') st = 'Chú nghe rồi, đang đẩy gánh tới.';
      else if (GANH.state === 'wait') st = '“Có liền! Ăn gì nè?”';
      else st = sp ? 'Nghe tiếng gõ ở ' + huong(wrap(yawTo(ganhPos()) - cam.yaw)) + '. Gọi to cho chú nghe.' : 'Gánh đang ở ' + whereOf(s) + '. Gọi to cho chú nghe.';
    }
    cardState.textContent = st;
    cardCall.hidden = k !== 'hutieu' || GANH.state !== 'walk';
    cardGo.textContent = k === 'hutieu' ? 'Vào gọi món' : 'Vào quán';
    cardGo.setAttribute('href', s.href);
    cardEl.classList.toggle('has-call', !cardCall.hidden);
    cardEl.hidden = false;
    requestAnimationFrame(() => {
      cardEl.classList.add('show');
      if (focusIn) (cardCall.hidden ? cardGo : cardCall).focus({ preventScroll: true });
    });
  }
  function closeCard(focusBack) {
    if (cardEl.hidden) return;
    const k = cardK; cardK = null;
    cardEl.classList.remove('show'); cardEl.hidden = true;
    if (focusBack && k && spotEls[k]) spotEls[k].focus({ preventScroll: true });
  }
  cardClose.addEventListener('click', () => closeCard(true));
  cardGo.addEventListener('click', e => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // mở tab mới thì để trình duyệt lo
    closeCard(false);
    if (leaveTo(cardGo.getAttribute('href'))) e.preventDefault();
  });
  cardCall.addEventListener('click', () => { callGanh(); openCard('hutieu', false, true); });

  /* ---------- gánh hủ tiếu: đi dọc hẻm, gọi thì ghé ---------- */
  function callGanh() {
    if (GANH.state !== 'walk') return;
    const ahead = Math.cos(cam.yaw) >= 0 ? 1 : -1;
    GANH.target = Math.max(GANH.min, Math.min(GANH.max, cam.z + ahead * 2.4));
    GANH.state = 'come';
    lightSign('hutieu', true);
    if (sp && emit.hutieu) { emit.hutieu.play('knockPattern'); setTimeout(() => emit.hutieu && emit.hutieu.play('knockPattern'), 700); }
    bubble.textContent = '“Có liền!”'; bubble.hidden = false;
    say('Bạn gọi “Hủ tiếu ơi!”. Chú bán nghe rồi, đang đẩy gánh tới.');
  }
  function updateGanh(dt) {
    if (GANH.state === 'walk') {
      const ahead = (cam.z - GANH.z) * GANH.dir;
      if (game.started && Math.abs(cam.x - .55) < .45 && ahead > 0 && ahead < 1.3) return;
      GANH.z += GANH.dir * GANH.speed * dt;
      if (GANH.z < GANH.min) { GANH.z = GANH.min; GANH.dir = 1; }
      if (GANH.z > GANH.max) { GANH.z = GANH.max; GANH.dir = -1; }
    } else if (GANH.state === 'come') {
      const d = GANH.target - GANH.z, step = 1.3 * dt;
      if (Math.abs(d) <= step) {
        GANH.z = GANH.target; GANH.state = 'wait'; GANH.until = time + 40;
        bubble.textContent = '“Có liền! Ăn gì nè?”';
        say('Gánh hủ tiếu dừng trước mặt bạn. Vào gọi món nha.');
        if (cardK === 'hutieu') openCard('hutieu', false);
      } else { GANH.z += Math.sign(d) * step; GANH.dir = Math.sign(d); }
    } else if (GANH.state === 'wait' && time > GANH.until && cardK !== 'hutieu') {
      GANH.state = 'walk'; bubble.hidden = true;
    }
  }

  /* ---------- đi giữa ba điểm đứng ---------- */
  function pointList() { return mode === 'photo' ? photos : POINTS; }
  function walkTo(i) {
    const pts = pointList();
    if (i < 0 || i >= pts.length || i === curPt || walking) return;
    closeCard(false); interacted = true; hideHint();
    const from = cam.z, to = pts[i].z, dir = Math.sign(to - from);
    if (mode === 'photo') {
      walking = { kind: 'photo', t: 0, dur: reduced ? .25 : .9, swapped: false, i };
    } else {
      walking = { kind: 'walk', t: 0, dur: reduced ? .01 : Math.max(1.3, Math.abs(to - from) / 4.6), from, to, i, step: 0, fromX: cam.x };
      game.vx = game.vz = 0;
      turnTo(dir > 0 ? 0 : Math.PI, 0, reduced ? 0 : .7);
    }
    curPt = i; renderStops();
  }
  function arrive() {
    const pts = pointList();
    say(`Bạn đang đứng ở ${pts[curPt].ten.toLowerCase()}.`);
    walking = null;
    // ảnh mỗi điểm có hướng quán riêng: dời nguồn âm theo
    if (sp && mode === 'photo') STALLS.forEach(s => { if (s.k !== 'hutieu' && emit[s.k]) emit[s.k].move(stallSrc(s)); });
  }
  function updateWalk(dt) {
    if (!walking) return;
    const w = walking;
    w.t += dt;
    if (w.kind === 'walk') {
      const k = Math.min(1, w.t / w.dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cam.z = w.from + (w.to - w.from) * e;
      cam.x = w.fromX * (1 - e);
      if (!reduced) {
        const ph = (cam.z - w.from) / .72;
        cam.bob = Math.sin(ph * Math.PI) * .028 * Math.sin(Math.PI * k);
        const stepN = Math.floor(Math.abs(ph));
        if (stepN > w.step) { w.step = stepN; if (A && A.on && k < .97) A.play('step'); }
      }
      if (k >= 1) { cam.bob = 0; arrive(); }
    } else {
      const k = Math.min(1, w.t / w.dur);
      if (k < .5) { fade = k * 2; cam.zoom = 1 + k * .3; }
      else {
        if (!w.swapped) { w.swapped = true; photoTexture(photos[w.i]); cam.z = photos[w.i].z; }
        fade = (1 - k) * 2; cam.zoom = 1.15 - (k - .5) * .3;
      }
      if (k >= 1) { fade = 0; cam.zoom = 1; arrive(); }
    }
  }

  /* ---------- màn chơi: đi tự do, theo đèn tìm đủ bốn quán ----------
     Bàn phím: W A S D (hoặc mũi tên lên xuống) để đi, mũi tên trái phải để quay, Shift để đi nhanh, E để ghé quán.
     Cảm ứng: cần gạt bên trái để đi, vuốt chỗ khác để nhìn, chạm nút giữa màn hình để ghé quán. */
  const game = { intro: null, started: false, keys: new Set(), joy: { x: 0, y: 0, id: null }, vx: 0, vz: 0, dist: 0, lastStep: 0, stamps: {}, near: null, cele: 0, won: false };
  // dấu đã ghé nằm trong sổ chung của trang (app.js): ghé trong hẻm hay dừng lại đọc quán trên trang đều được tính
  if (APP.ghe) game.stamps = APP.ghe.all();
  else try { game.stamps = JSON.parse(sessionStorage.getItem('sgcv.hem-dau') || '{}') || {}; } catch (e) { game.stamps = {}; }
  // vật cản trên mặt đất [x0, x1, z0, z1]: xe bánh mì, bếp than, cột điện, xe máy, chậu cây, ghế và bàn quán cà phê
  const BLOCKS = [
    [-1.76, -.44, 5.6, 6.28], [1.0, 1.56, 15.6, 16.4], [-1.78, -1.56, 10.9, 11.12], [1.56, 1.78, 27.0, 27.22],
    [-1.58, -1.32, 7.21, 8.99], [1.32, 1.58, 11.41, 13.19],
    [-1.76, -1.24, 3.04, 3.56], [1.24, 1.76, 9.84, 10.36], [-1.76, -1.24, 15.14, 15.66], [1.26, 1.78, 21.64, 22.16],
    [-1.64, -.79, 24.29, 26.51], [-1.6, -1.06, 27.7, 28.24],
    // người trong quán (bản Three.js): cô bán bánh mì sau xe, ông nướng sườn + bàn + khách ngồi, cô bán cà phê, khách ngồi ghế
    [-1.4, -.8, 6.3, 6.9], [1.0, 1.6, 16.4, 18.4], [-1.7, -1.15, 23.7, 24.2], [-1.3, -.7, 26.95, 27.7],
    // ghế băng có hai con mèo ngủ cuối quán cà phê
    [-1.78, -1.24, 28.32, 29.4]
  ];
  // chỗ đứng trước mỗi quán để ghé
  const DOOR = { banhmi: [-1.0, 5.05], comtam: [1.05, 14.55], caphe: [-.6, 24.0] };
  function blocked(x, z) {
    const r = .26;
    if (z > -1 - r) { if (Math.abs(x) > W_ALLEY - r) return true; }
    else if (Math.abs(x) > 7.5 || z < -4) return true;
    if (z > 35.5) return true;
    for (const b of BLOCKS) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r) return true;
    // gánh và chú bán hủ tiếu đi phía sau xe (sau theo chiều đang đi)
    const gz = GANH.z, back = 1.2;
    if (x > .26 - r && x < .84 + r && z > gz - .46 - (GANH.dir > 0 ? back : 0) - r && z < gz + .46 + (GANH.dir < 0 ? back : 0) + r) return true;
    // xe máy chạy vào hẻm (hai vòng tròn trước, sau), ông cụ đi bộ
    const dy = alley && alley.dyn ? alley.dyn() : null;
    if (dy && dy.bike) { const b = dy.bike, fx = Math.sin(b.h) * .5, fz = Math.cos(b.h) * .5; if (Math.hypot(x - b.x - fx, z - b.z - fz) < .42 + r || Math.hypot(x - b.x + fx, z - b.z + fz) < .42 + r) return true; }
    if (dy && dy.walker && Math.hypot(x - dy.walker.x, z - dy.walker.z) < .28 + r) return true;
    return false;
  }
  const W_ALLEY = 1.8;
  function stampCount() { return STALLS.filter(s => game.stamps[s.k]).length; }
  function renderQuest(fresh) {
    if (!questEl) return;
    STALLS.forEach(s => {
      const li = questEl.querySelector(`[data-k="${s.k}"]`);
      if (!li) return;
      // dấu mộc ghi đúng nấc trong sổ chung: đã ghé, đã gọi món ở quán trên trang, hay đã chuẩn
      const st = Math.max(trangThai(s.k), game.stamps[s.k] ? 1 : 0), em = li.querySelector('em');
      li.classList.toggle('done', st > 0);
      li.classList.toggle('pq-chuan', st === 3);
      if (em) { const t = ['Đã ghé', 'Đã ghé', 'Đã gọi', 'Chuẩn'][st]; if (em.textContent !== t) em.textContent = t; }
      if (fresh === s.k) { li.classList.remove('pq-new'); void li.offsetWidth; li.classList.add('pq-new'); }
    });
    const n = stampCount(), nEl = questEl.querySelector('.pq-n');
    if (nEl) nEl.textContent = n + '/4';
  }
  function stamp(k) {
    if (game.stamps[k]) return;
    game.stamps[k] = 1;
    lightSign(k, true);
    if (APP.ghe) APP.ghe.add(k, 'hem');
    else try { sessionStorage.setItem('sgcv.hem-dau', JSON.stringify(game.stamps)); } catch (e) {}
    renderQuest(k);
    if (A && A.on) A.play('ting');
    const n = stampCount();
    say(`Đã ghé quán ${byK[k].ten}. ${n} trên 4 quán.`);
    if (n === 4) setTimeout(win, 900);
  }
  function win() {
    if (game.won) return;
    game.won = true; game.cele = 1;
    if (winEl) { winEl.hidden = false; requestAnimationFrame(() => winEl.classList.add('show')); }
    if (sp) sp.once('switchOn', [0, 3, cam.z + 3]);
    say('Đủ bốn quán rồi. Chuẩn vị không nằm trong công thức. Nó nằm trong hẻm.');
  }
  // quán đứng yên được ưu tiên; gánh đang đi thì gọi vọng được từ xa, nhưng chỉ khi không đứng trước quán nào
  function nearStall() {
    let best = null, bd = 1e9;
    Object.keys(DOOR).forEach(k => {
      const d = Math.hypot(cam.x - DOOR[k][0], cam.z - DOOR[k][1]);
      if (d < 2.1 && d < bd) { bd = d; best = k; }
    });
    const dg = Math.hypot(cam.x - .55, cam.z - GANH.z);
    if (GANH.state !== 'walk' && dg < 3.3 && dg < bd + .8) return 'hutieu';
    if (!best && GANH.state === 'walk' && dg < 5.5) return 'hutieu';
    return best;
  }
  function actLabel(k) {
    if (k === 'hutieu') {
      if (GANH.state === 'walk') return 'Gọi “Hủ tiếu ơi!”';
      if (GANH.state === 'come') return 'Chú đang đẩy gánh tới…';
      return game.stamps.hutieu ? 'Xem lại gánh hủ tiếu' : 'Gọi món hủ tiếu';
    }
    return (game.stamps[k] ? 'Xem lại quán ' : 'Ghé quán ') + byK[k].ten;
  }
  function updateAct() {
    if (!actEl) return;
    const k = game.started && cardEl.hidden && !walking && (!winEl || winEl.hidden) ? nearStall() : null;
    game.near = k;
    if (!k) { if (!actEl.hidden) { actEl.hidden = true; actEl.classList.remove('show'); } return; }
    const t = actLabel(k), span = actEl.querySelector('span');
    if (span.textContent !== t) span.textContent = t;
    actEl.disabled = k === 'hutieu' && GANH.state === 'come';
    actEl.className = 'pano-act show ' + MAT_CLASS[byK[k].mat];
    actEl.hidden = false;
  }
  function interact() {
    const k = game.near;
    if (!k) return;
    if (k === 'hutieu') {
      if (GANH.state === 'walk') { callGanh(); return; }
      if (GANH.state === 'come') return;
      stamp('hutieu'); openCard('hutieu', true, true); return;
    }
    stamp(k); openCard(k, true, true);
  }
  function startGame(withSound) {
    if (game.started || mode !== 'scene') return;
    game.started = true; interacted = true; hideHint();
    root.classList.add('playing');
    if (startEl) { startEl.classList.add('gone'); setTimeout(() => { startEl.hidden = true; }, 500); }
    if (questEl) questEl.hidden = false;
    if (joyEl && coarse) joyEl.hidden = false;
    renderQuest();
    if (withSound && !(A && A.on)) { const b = document.getElementById('sound-btn'); if (b) b.click(); }
    // cảnh mở màn: máy quay hạ từ trên cao ngoài phố xuống ngang tầm mắt ở đầu hẻm
    if (!reduced) { game.intro = { t: 0, dur: 3, z1: cam.z, x1: cam.x }; turn = null; }
    else turnTo(0, -.04, 0);
    setImmersive(true);
    root.focus({ preventScroll: true });
    say('Bắt đầu đi trong hẻm. Tìm đủ bốn quán trong hẻm buổi sáng.');
  }
  // bấm phím hay chạm màn hình thì bỏ qua cảnh mở màn
  function endIntro() { if (game.intro) game.intro.t = game.intro.dur; }
  function updateGame(dt) {
    if (game.cele > 0 && game.won) game.cele = Math.max(.25, game.cele - dt * .12);
    if (game.intro) {
      const it = game.intro; it.t += dt;
      const k = Math.min(1, it.t / it.dur), e = 1 - Math.pow(1 - k, 3), s = k * k * (3 - 2 * k);
      // bắt đầu trên miệng hẻm giữa đám dây điện, hạ xuyên qua dây đèn xuống ngang tầm mắt
      cam.y = EYE + (6.4 - EYE) * (1 - e);
      cam.z = (it.z1 - 2.8) + 2.8 * s; cam.x = it.x1 * s;
      cam.pitch = -.46 * (1 - e) - .04 * e; cam.yaw = 0;
      if (k >= 1) { game.intro = null; cam.y = EYE; }
      updateAct(); return;
    }
    if (!game.started || walking) { updateAct(); return; }
    const k = game.keys;
    let fwd = 0, side = 0, turnV = 0;
    if (k.has('w') || k.has('arrowup')) fwd += 1;
    if (k.has('s') || k.has('arrowdown')) fwd -= 1;
    if (k.has('a')) side -= 1;
    if (k.has('d')) side += 1;
    if (k.has('arrowleft')) turnV -= 1;
    if (k.has('arrowright')) turnV += 1;
    fwd -= game.joy.y; side += game.joy.x;
    const len = Math.hypot(fwd, side); if (len > 1) { fwd /= len; side /= len; }
    if (turnV) { cam.yaw += turnV * 1.9 * dt; turn = null; }
    const speed = k.has('shift') ? 3.1 : 1.75;
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    const tx = (sy * fwd + cy * side) * speed, tz = (cy * fwd - sy * side) * speed;
    const a = 1 - Math.exp(-dt * 9);
    game.vx += (tx - game.vx) * a; game.vz += (tz - game.vz) * a;
    const nx = cam.x + game.vx * dt, nz = cam.z + game.vz * dt;
    if (!blocked(nx, cam.z)) cam.x = nx; else game.vx *= .2;
    if (!blocked(cam.x, nz)) cam.z = nz; else game.vz *= .2;
    const v = Math.hypot(game.vx, game.vz);
    if (v > .08) {
      game.dist += v * dt;
      if (!reduced) cam.bob = Math.sin(game.dist / .72 * Math.PI) * .032 * Math.min(1, v / 1.75);
      if (game.dist - game.lastStep > .72) { game.lastStep = game.dist; if (A && A.on) A.play('step'); }
      if (!cardEl.hidden && v > .6) closeCard(false);
    } else cam.bob *= Math.exp(-dt * 8);
    let best = 0;
    POINTS.forEach((p, i) => { if (Math.abs(p.z - cam.z) < Math.abs(POINTS[best].z - cam.z)) best = i; });
    if (best !== curPt) { curPt = best; renderStops(); }
    updateAct();
  }
  // cần gạt cảm ứng
  if (joyEl) {
    const knob = joyEl.querySelector('i');
    const setJoy = (x, y) => { game.joy.x = x; game.joy.y = y; if (knob) knob.style.transform = `translate(${(x * 34).toFixed(1)}px,${(y * 34).toFixed(1)}px)`; };
    const joyMove = e => {
      if (e.pointerId !== game.joy.id) return;
      const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let x = (e.clientX - cx) / (r.width / 2), y = (e.clientY - cy) / (r.height / 2);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      setJoy(Math.abs(x) < .12 ? 0 : x, Math.abs(y) < .12 ? 0 : y);
    };
    joyEl.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); game.joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
    joyEl.addEventListener('pointermove', joyMove);
    const joyEnd = e => { if (e.pointerId !== game.joy.id) return; game.joy.id = null; setJoy(0, 0); };
    joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);
  }
  if (actEl) actEl.addEventListener('click', e => { e.stopPropagation(); interact(); });
  if (startEl) {
    const go = startEl.querySelector('[data-go="sound"]'), go2 = startEl.querySelector('[data-go="quiet"]');
    if (go) go.addEventListener('click', () => startGame(true));
    if (go2) go2.addEventListener('click', () => startGame(false));
  }
  if (winEl) {
    const stay = winEl.querySelector('[data-win="stay"]'), leave = winEl.querySelector('[data-win="go"]');
    const hideWin = () => { winEl.classList.remove('show'); winEl.hidden = true; };
    if (stay) stay.addEventListener('click', () => { hideWin(); root.focus({ preventScroll: true }); });
    if (leave) leave.addEventListener('click', e => { hideWin(); if (leaveTo(leave.getAttribute('href'))) e.preventDefault(); });
  }

  /* ---------- bản đồ hẻm vẽ trên miếng carton ---------- */
  const MX = z => 14 + (z + 2) / 38 * 272, MY = x => 34 + x * 6.4;
  let mapYou = null, mapCone = null, mapGanh = null;
  function buildMap() {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (n, a) => { const e = document.createElementNS(NS, n); Object.keys(a).forEach(k => e.setAttribute(k, a[k])); mapSvg.appendChild(e); return e; };
    el('path', { d: `M${MX(-1)} ${MY(-1.8)}H${MX(36)}V${MY(1.8)}H${MX(-1)}`, class: 'mp-wall' });
    el('path', { d: `M${MX(-1)} ${MY(-1.8)}V14`, class: 'mp-wall' });
    el('text', { x: 6, y: 38, class: 'mp-txt' }).textContent = 'phố';
    // dây đèn
    let d = '';
    for (let i = 0; i < 10; i++) { const [a, b] = spanEnds(i); d += `M${MX(a[2])} ${MY(a[0])}L${MX(b[2])} ${MY(b[0])}`; }
    el('path', { d, class: 'mp-string' });
    STALLS.forEach(s => { if (!s.map) return; el('rect', { x: MX(s.map[0]) - 5, y: MY(s.map[1]) - 5, width: 10, height: 10, rx: 1.5, class: 'mp-stall ' + MAT_CLASS[s.mat] }); });
    mapGanh = el('rect', { x: 0, y: MY(.55) - 4.5, width: 9, height: 9, rx: 1.5, class: 'mp-stall m-carton mp-ganh' });
    mapCone = el('path', { class: 'mp-cone' });
    mapYou = el('circle', { r: 4.2, class: 'mp-you' });
  }
  function updateMap() {
    if (!mapYou) return;
    const x = MX(cam.z), y = MY(cam.x);
    mapYou.setAttribute('cx', x.toFixed(1)); mapYou.setAttribute('cy', y.toFixed(1));
    // hướng nhìn: yaw 0 là dọc hẻm (sang phải trên bản đồ), +x của hẻm là xuống dưới
    const hf = Math.atan(tanY * asp), a0 = cam.yaw - hf, a1 = cam.yaw + hf, r = 22;
    const p = a => [x + Math.cos(a) * r * 1.13, y + Math.sin(a) * r];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    mapCone.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z`);
    mapGanh.setAttribute('x', (MX(GANH.z) - 4.5).toFixed(1));
  }
  function renderStops() {
    const pts = pointList();
    if (stopsEl.childElementCount !== pts.length) {
      stopsEl.innerHTML = '';
      pts.forEach((pt, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'stop';
        b.style.left = (MX(pt.z) / 300 * 100) + '%';
        b.innerHTML = `<i aria-hidden="true"></i><span>${pt.ten}</span>`;
        b.addEventListener('click', () => walkTo(i));
        stopsEl.appendChild(b);
      });
    }
    Array.from(stopsEl.children).forEach((b, i) => {
      b.setAttribute('aria-current', i === curPt ? 'location' : 'false');
      b.setAttribute('aria-label', (i === curPt ? 'Đang đứng ở ' : 'Đi tới ') + pts[i].ten.toLowerCase());
    });
  }

  /* ---------- âm thanh không gian ---------- */
  let sp = null, emit = {}, audioT = 0, xeHonk = null;
  function startAudio() {
    if (sp || !A || !A.on || !visible || !ready) return;
    sp = A.space && A.space();
    if (!sp) return;
    STALLS.forEach(s => { emit[s.k] = sp.stall(s.k, s.k === 'hutieu' ? ganhPos() : stallSrc(s)); });
    emit.pho = sp.stall('pho', [0, 1.4, -8]);
    emit.xe = sp.stall('xe', [0, .8, -30]); xeHonk = null;
    A.duck(true);
    pushListener();
    renderSoundBtn();
  }
  function stopAudio() {
    if (!sp) return;
    sp.stop(); sp = null; emit = {};
    if (A) A.duck(false);
    renderSoundBtn();
  }
  function stallSrc(s) {
    if (mode === 'photo') {
      const conf = photoNow && photoNow.d.quan && photoNow.d.quan[s.k];
      return conf ? dirPoint(conf[0], 0, 5) : s.src;
    }
    return s.src;
  }
  function pushListener() {
    if (!sp) return;
    sp.listener(eye(), F);
    if (emit.hutieu) emit.hutieu.move(ganhPos());
    // tiếng máy xe đi theo chiếc Cub trong hẻm, ga to nhỏ theo tốc độ; mỗi lần xe bóp còi thì phát tiếng còi ngay chỗ xe
    if (emit.xe && alley && alley.dyn) {
      const b = alley.dyn().bike;
      if (b) { emit.xe.move([b.x, .8, b.z]); if (emit.xe.engine) emit.xe.engine(b.v); if (xeHonk != null && b.honk !== xeHonk) sp.once('coi', [b.x, 1, b.z]); xeHonk = b.honk; }
      else { if (emit.xe.engine) emit.xe.engine(-1); xeHonk = null; }
    }
  }
  // một nút tiếng cho cả trang: bản trong khung chỉ hiện lúc phủ kín màn hình, mang đúng nhãn của nút trên thanh đầu trang
  const startEar = q('#ps-ear'), goSound = startEl && startEl.querySelector('[data-go="sound"]'), goQuiet = startEl && startEl.querySelector('[data-go="quiet"]');
  function renderSoundBtn() {
    const on = !!(A && A.on);
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', on);
      soundBtn.querySelector('span').textContent = on ? 'Tắt tiếng hẻm' : 'Bật tiếng hẻm';
      soundBtn.querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute');
    }
    // tấm carton mở đầu: đã bật tiếng rồi thì chỉ còn một lối vào
    if (goSound) goSound.textContent = on ? 'Vào hẻm' : 'Vào hẻm, bật tiếng';
    if (goQuiet) goQuiet.hidden = on;
    if (startEar) startEar.querySelector('span').textContent = on ? 'Tiếng hẻm đang bật. Đeo tai nghe: quán nào ở hướng nào, nghe là biết.' : 'Nên bật tiếng và đeo tai nghe: quán nào ở hướng nào, nghe là biết.';
  }
  if (soundBtn) soundBtn.addEventListener('click', () => { const b = document.getElementById('sound-btn'); if (b) b.click(); });
  window.addEventListener('hemaudio', e => { if (e.detail && e.detail.on) startAudio(); else stopAudio(); renderSoundBtn(); });
  // trời mưa hay tạnh: một nút cho cả trang. Hẻm này, hẻm 3D đầu trang và tiếng mưa (audio.js) cùng nghe sự kiện 'hemrain';
  // tạnh thì hạt mưa thưa dần rồi dứt, mặt đường vẫn ướt và còn in bóng đèn
  const rainBtn = q('[data-pano-rain]');
  // buổi sáng (mặc định) trời vừa tạnh: không mưa, đường còn ướt; bản đêm (?dem) thì đang mưa
  const SANG = !/[?&]dem(&|=|$)/.test(location.search);
  let rainOn = !SANG, rainK = SANG ? 0 : 1;
  function setRain(v) {
    rainOn = !!v;
    if (rainBtn) {
      rainBtn.querySelector('span').textContent = rainOn ? 'Tắt mưa' : 'Bật mưa';
      rainBtn.querySelector('use').setAttribute('href', rainOn ? '#i-rain' : '#i-cloud');
    }
    try { window.dispatchEvent(new CustomEvent('hemrain', { detail: { on: rainOn } })); } catch (e) {}
  }
  if (rainBtn) rainBtn.addEventListener('click', () => { setRain(!rainOn); say(rainOn ? 'Trời đổ mưa.' : 'Trời tạnh mưa, mặt đường còn ướt.'); });
  if (!SANG) setRain(true);

  /* ---------- lời đọc cho trình đọc màn hình (chỉ báo việc quan trọng) ---------- */
  let sayT = 0;
  function say(t) { if (!sayEl) return; clearTimeout(sayT); sayEl.textContent = ''; sayT = setTimeout(() => { sayEl.textContent = t; }, 60); }

  /* ---------- tay kéo, phím, bánh xe ---------- */
  let pointerDown = false, drag = null, vel = { y: 0, p: 0 }, pinch = null;
  const pointers = new Map();
  function hideHint() { if (hintEl && !hintEl.classList.contains('gone')) hintEl.classList.add('gone'); }
  function onDown(e) {
    if (e.button > 0 || e.target.closest('button,a,textarea,input,.pano-card,.pano-bot,.pano-top,.calib,.pano-joy,.pano-start,.pano-win,.pano-quest')) return;
    if (document.activeElement !== root) root.focus({ preventScroll: true });
    endIntro();
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    root.setPointerCapture && root.setPointerCapture(e.pointerId);
    pointerDown = true; interacted = true; turn = null; hideHint();
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.zoom };
      drag = null;
    } else drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
  }
  function onMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size >= 2) {
      const [a, b] = Array.from(pointers.values());
      cam.zoom = Math.max(.8, Math.min(2.4, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d));
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
    const k = 2 * Math.atan(tanY * asp) / cw;
    cam.yaw -= dx * k; cam.pitch += dy * k * .9; clampPitch();
    const dt = Math.max(1, now - drag.t);
    vel.y = -dx * k / dt * 1000; vel.p = dy * k * .9 / dt * 1000;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
  }
  function onUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      pointerDown = false;
      if (drag && performance.now() - drag.t > 80) { vel.y = 0; vel.p = 0; }
      if (drag && drag.moved < 4 && !cardEl.hidden) closeCard(false);
      drag = null;
    }
  }
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  let wheelT = 0;
  root.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || immersive) {
      e.preventDefault();
      cam.zoom = Math.max(.8, Math.min(2.4, cam.zoom * Math.exp(-e.deltaY * .0015)));
      interacted = true; hideHint();
    } else if (hintEl && performance.now() - wheelT > 4000) {
      wheelT = performance.now();
      flashHint('Giữ Ctrl rồi cuộn để phóng to');
    }
  }, { passive: false });
  function flashHint(t) {
    if (!hintEl) return;
    hintEl.querySelector('span').textContent = t;
    hintEl.classList.remove('gone'); hintEl.classList.add('flash');
    clearTimeout(flashHint.t); flashHint.t = setTimeout(() => { hintEl.classList.add('gone'); hintEl.classList.remove('flash'); }, 2200);
  }
  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  root.addEventListener('keyup', e => { game.keys.delete((e.key || '').toLowerCase()); });
  root.addEventListener('focusout', e => { if (!root.contains(e.relatedTarget)) game.keys.clear(); });
  window.addEventListener('blur', () => game.keys.clear());
  root.addEventListener('keydown', e => {
    // Esc luôn đóng thẻ quán, kể cả khi con trỏ đang ở liên kết "Vào quán" trong thẻ
    if (e.key === 'Escape' && !cardEl.hidden) { e.preventDefault(); closeCard(true); return; }
    if (e.target.closest('textarea,input,a')) return;
    const key = (e.key || '').toLowerCase();
    if (game.intro && key !== 'tab') endIntro();
    if (game.started && mode === 'scene') {
      if (MOVE_KEYS.includes(key)) {
        game.keys.add(key);
        if (key !== 'shift') { e.preventDefault(); if (walking) return; }
        return;
      }
      if ((key === 'e' || (key === 'enter' && e.target === root)) && game.near) { e.preventDefault(); interact(); return; }
    } else if (!game.started && mode === 'scene' && (key === 'enter' || key === ' ') && e.target === root) {
      e.preventDefault(); startGame(false); return;
    }
    const step = e.shiftKey ? .35 : .14;
    let used = true;
    switch (e.key) {
      case 'ArrowLeft': turnTo(cam.yaw - step * 2.2, cam.pitch, .25); break;
      case 'ArrowRight': turnTo(cam.yaw + step * 2.2, cam.pitch, .25); break;
      case 'ArrowUp': turnTo(cam.yaw, Math.min(1.2, cam.pitch + step), .2); break;
      case 'ArrowDown': turnTo(cam.yaw, Math.max(-1.2, cam.pitch - step), .2); break;
      case 'PageUp': turnTo(cam.yaw, Math.min(1.2, cam.pitch + step * 1.5), .2); break;
      case 'PageDown': turnTo(cam.yaw, Math.max(-1.2, cam.pitch - step * 1.5), .2); break;
      case '+': case '=': cam.zoom = Math.min(2.4, cam.zoom * 1.15); break;
      case '-': case '_': cam.zoom = Math.max(.8, cam.zoom / 1.15); break;
      case '1': case '2': case '3': walkTo(+e.key - 1); break;
      case 'Home': turnTo(0, 0, .4); break;
      case 'Escape':
        if (!cardEl.hidden) closeCard(true);
        else if (immersive) setImmersive(false);
        else used = false;
        break;
      default: used = false;
    }
    if (used) { e.preventDefault(); interacted = true; hideHint(); }
  });
  q('[data-pano-zoom="in"]').addEventListener('click', () => { cam.zoom = Math.min(2.4, cam.zoom * 1.2); interacted = true; });
  q('[data-pano-zoom="out"]').addEventListener('click', () => { cam.zoom = Math.max(.8, cam.zoom / 1.2); interacted = true; });

  // toàn màn hình: dùng Fullscreen API khi có, không thì phủ kín cửa sổ bằng CSS (iPhone)
  let immersive = false, keepY = 0, fsReq = null;
  // trả về lời hứa xong khi đã thoát hẳn toàn màn hình (để biết lúc nào trang dàn lại xong)
  function setImmersive(v, leaving) {
    if (v === immersive) return Promise.resolve();
    let done = Promise.resolve();
    immersive = v;
    // khung 360 rời khỏi dòng trang khi phủ kín màn hình: giữ nguyên chỗ đang cuộn để lúc thoát không bị nhảy trang
    if (v) keepY = window.scrollY;
    root.classList.toggle('immersive', v);
    const sec = root.closest('section'); if (sec) sec.classList.toggle('alley-immersive', v);
    document.documentElement.classList.toggle('pano-lock', v);
    if (!v && !leaving) requestAnimationFrame(() => window.scrollTo({ top: keepY, behavior: 'instant' }));
    fullBtn.setAttribute('aria-pressed', v);
    fullBtn.setAttribute('aria-label', v ? 'Thoát toàn màn hình' : 'Xem toàn màn hình');
    fullBtn.querySelector('use').setAttribute('href', v ? '#i-shrink' : '#i-expand');
    try {
      if (v && root.requestFullscreen && !document.fullscreenElement) {
        // trình duyệt có thể cho toàn màn hình trễ: lúc được cho mà khách đã rời màn chơi thì thoát ra ngay
        fsReq = root.requestFullscreen().catch(() => {}).then(() => {
          fsReq = null;
          if (!immersive && document.fullscreenElement) return document.exitFullscreen().catch(() => {});
        });
      }
      if (!v) done = (fsReq || Promise.resolve()).then(() => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : null));
    } catch (e) {}
    setTimeout(resize, 60);
    root.focus({ preventScroll: true });
    return done;
  }

  /* ---------- rời hẻm xuống một quán bên dưới ----------
     Đang toàn màn hình mà để trình duyệt tự nhảy theo liên kết thì nó tính chỗ cuộn theo khổ màn hình,
     thoát ra trang dàn lại theo khổ cửa sổ nên dừng sai chỗ (có lúc trôi quá cả quán). Trên máy thật cửa sổ
     còn co lại chậm, có khi trình duyệt tự kéo trang về chỗ cũ lúc thoát toàn màn hình.
     Nên: thoát hẳn toàn màn hình, đợi cửa sổ co lại xong rồi mới cuộn; sau đó canh chừng vài giây,
     hễ trang đứng yên mà quán chưa nằm đúng mép trên thì kéo lại cho khớp. */
  // đợi cửa sổ đổi khổ xong: nếu vừa thoát toàn màn hình thì phải thấy khổ đổi khác khổ màn hình rồi đứng yên 0,2 giây.
  // Tính theo đồng hồ chứ không theo khung hình để máy yếu khỏi chờ lâu; chờ tối đa 1,2 giây.
  function settle(fsW, fsH) {
    return new Promise(res => {
      const t0 = performance.now();
      let w = innerWidth, h = innerHeight, since = t0;
      let moved = fsW == null || w !== fsW || h !== fsH;
      const tick = () => {
        const now = performance.now();
        if (innerWidth !== w || innerHeight !== h) { w = innerWidth; h = innerHeight; since = now; moved = true; }
        if ((moved && now - since >= 200) || now - t0 > 1200) requestAnimationFrame(() => res()); else setTimeout(tick, 30);
      };
      setTimeout(tick, 30);
    });
  }
  const scrollPad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  // canh chừng cho quán nằm đúng mép trên: chỉ chỉnh lúc trang đứng yên, khách tự cuộn hay bấm phím thì thôi
  function holdOn(target, seq) {
    const evs = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
    let quit = false, lastY = NaN, good = 0, n = 0;
    const stop = () => { quit = true; };
    const end = () => evs.forEach(t => window.removeEventListener(t, stop, true));
    evs.forEach(t => window.addEventListener(t, stop, true));
    // đếm theo lượt kiểm chứ không theo đồng hồ: máy yếu bị trễ nhịp vẫn đủ lượt để chỉnh
    const tick = () => {
      if (quit || seq !== leaveSeq || ++n > 60) { end(); return; }
      const y = window.scrollY;
      if (Math.abs(y - lastY) < 1) {
        const off = target.getBoundingClientRect().top - scrollPad();
        const maxY = document.documentElement.scrollHeight - innerHeight;
        const stuck = off > 0 && y >= maxY - 1; // quán cuối trang, không cuộn thêm được nữa
        if (Math.abs(off) > 3 && !stuck) { window.scrollTo({ top: y + off, behavior: 'instant' }); good = 0; }
        else if (++good >= 5) { end(); return; }
      }
      lastY = y;
      setTimeout(tick, 150);
    };
    setTimeout(tick, 150);
  }
  let leaveSeq = 0;
  // tấm màn tối phủ trong khung: đang toàn màn hình thì khung 360° nằm trên mọi thứ khác của trang,
  // nên phải tự tối đi trước rồi mới thoát ra, để thấy liền mạch sang màn chuyển cảnh của trang
  const veil = document.createElement('div');
  veil.className = 'pano-veil'; veil.setAttribute('aria-hidden', 'true'); root.appendChild(veil);
  const veilIn = () => new Promise(r => { veil.classList.add('on'); setTimeout(r, reduced ? 60 : 280); });
  function leaveTo(href) {
    const target = href && href.charAt(0) === '#' ? document.getElementById(href.slice(1)) : null;
    if (!target) return false;
    const seq = ++leaveSeq;
    const wasImm = immersive, wasFs = !!document.fullscreenElement;
    const fsW = innerWidth, fsH = innerHeight;
    // chỗ đang đứng, để "Ra lại hẻm" đưa về đúng đây
    const here = { x: cam.x, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom, play: game.started && wasImm };
    const cut = !!APP.vao;
    const jump = () => (wasImm ? setImmersive(false, true) : Promise.resolve())
      .then(() => wasImm ? settle(wasFs ? fsW : null, wasFs ? fsH : null) : null)
      .then(() => {
        veil.classList.remove('on');
        if (seq !== leaveSeq) return;
        if (location.hash !== href) history.pushState(null, '', href);
        // tính chỗ cuộn bằng tay theo bố cục lúc này (đã thoát toàn màn hình) cho chắc; đang tối thì nhảy thẳng
        const y = window.scrollY + target.getBoundingClientRect().top - scrollPad();
        window.scrollTo({ top: Math.max(0, y), behavior: cut || reduced ? 'instant' : 'smooth' });
        holdOn(target, seq);
        // đưa tiêu điểm xuống quán, để người dùng bàn phím đi tiếp từ đó
        const head = document.getElementById(target.getAttribute('aria-labelledby') || '') || target;
        if (!head.hasAttribute('tabindex')) head.setAttribute('tabindex', '-1');
        head.focus({ preventScroll: true });
      });
    if (!cut) { jump(); return true; }
    const stall = STALLS.some(s => s.href === href);
    APP.vao(href, {
      instant: wasFs, cover: wasFs ? veilIn : null, jump,
      back: stall ? { label: 'về chỗ đang đứng', home: root.closest('section'), sign: 'pano', go: () => comeBack(here), after: () => resume(here) } : null
    });
    return true;
  }
  // về lại hẻm: đứng đúng chỗ cũ, nhìn đúng hướng cũ
  function comeBack(h) {
    ++leaveSeq;
    const y = window.scrollY + root.getBoundingClientRect().top - scrollPad() - (parseFloat(getComputedStyle(root).scrollMarginTop) || 0);
    window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
    if (location.hash && location.hash !== '#pano') history.pushState(null, '', '#pano');
    closeCard(false);
    cam.x = h.x; cam.z = h.z; cam.yaw = h.yaw; cam.pitch = h.pitch; if (h.zoom) cam.zoom = h.zoom;
    game.vx = game.vz = 0; game.keys.clear(); turn = null; vel.y = vel.p = 0;
    root.focus({ preventScroll: true });
  }
  // đang chơi dở thì phủ kín màn hình lại cho chơi tiếp (vẫn còn trong lượt bấm của khách nên trình duyệt cho phép)
  function resume(h) {
    if (h.play && game.started && !immersive) setImmersive(true);
    say(h.play ? 'Về lại chỗ cũ trong hẻm. Đi tiếp nha.' : 'Về lại hẻm.');
  }
  fullBtn.addEventListener('click', () => setImmersive(!immersive));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && immersive) setImmersive(false); });

  /* ---------- vòng vẽ ---------- */
  const lp = new Float32Array(72), lc = new Float32Array(54);
  function setLight(i, p, w, c) { lp[i * 4] = p[0]; lp[i * 4 + 1] = p[1]; lp[i * 4 + 2] = p[2]; lp[i * 4 + 3] = w; lc[i * 3] = c[0]; lc[i * 3 + 1] = c[1]; lc[i * 3 + 2] = c[2]; }
  function lights() {
    for (let i = 0; i < 10; i++) {
      const [a, b] = spanEnds(i), on = Math.max(0, Math.min(6, onCount - i * 6)) / 6;
      setLight(i, [(a[0] + b[0]) / 2, 3.45 - .42 - .1, (a[2] + b[2]) / 2], 2.1 * on * (1 + game.cele * .35 * (.5 + .5 * Math.sin(i * 3 - time * 6))), [1, .68, .38]);
    }
    setLight(16, [-1.5, 2.3, 12.7], .5, [.55, .78, 1]);
    setLight(17, [1.5, 2.28, 20.0], .5, [.55, .78, 1]);
    setLight(10, ganhPos(1.8), .9, [1, .62, .24]);
    setLight(11, [1.28, 1.0, 16.0], 1.1 * (.85 + .15 * Math.sin(time * 7)), [1, .36, .08]);
    setLight(12, [-1.3, 2.1, 26.5], 1.3, [1, .6, .22]);
    setLight(13, [-1.1, 1.2, 5.94], .35 + .5 * lit.banhmi, [1, .72, .4]);
    setLight(14, [0, 6, -9], 30, [1, .6, .3]);
    setLight(15, [.9, 3.1, 35.6], .9, [1, .6, .25]);
  }
  function resize() {
    const r = root.getBoundingClientRect();
    cw = Math.max(1, r.width); ch = Math.max(1, r.height);
    measureHud();
    if (alley) { alley.resize(cw, ch, Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5) * scale); return; }
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, mode === 'photo' ? 2 : 1.25) * (mode === 'photo' ? 1 : scale);
    const w = Math.max(2, Math.round(cw * dpr)), h = Math.max(2, Math.round(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    sizePost(w, h);
  }
  let perfN = 0, perfSum = 0;
  function perf(dt) {
    if (mode !== 'scene' || window.__panoLockScale) return;
    perfSum += dt; perfN++;
    if (perfN < 45) return;
    const avg = perfSum / perfN; perfN = 0; perfSum = 0;
    if (avg > .027 && scale > .5) { scale = Math.max(.5, scale - .12); resize(); }
    else if (avg < .0175 && scale < 1) { scale = Math.min(1, scale + .06); resize(); }
  }
  function render() {
    if (alley) {
      if (!ready) return;
      basis();
      alley.render({ eye: eye(), F, U: Uv, tanY, asp, time, onCount, gz: GANH.z, lit, cele: game.cele, fade, flick: !reduced, rain: rainK });
      return;
    }
    if (!gl || !ready) return;
    basis();
    const usePost = !!(pp && pp.t && mode === 'scene');
    gl.useProgram(prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, usePost ? pp.t.scene.fb : null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform3fv(U.uCam, eye()); gl.uniform3fv(U.uR, R); gl.uniform3fv(U.uU, Uv); gl.uniform3fv(U.uF, F);
    gl.uniform1f(U.uTanY, tanY); gl.uniform1f(U.uAsp, asp); gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uMode, mode === 'photo' ? 1 : 0); gl.uniform1f(U.uFade, fade); gl.uniform1f(U.uOn, onCount);
    gl.uniform1f(U.uGz, GANH.z); gl.uniform1f(U.uPix, 2 * tanY / canvas.height); gl.uniform1f(U.uFlick, reduced ? 0 : 1);
    gl.uniform1f(U.uExpo, 1.08);
    gl.uniform1f(U.uRain, reduced ? 0 : rainK); gl.uniform1f(U.uCele, game.cele);
    gl.uniform4f(U.uLit, lit.banhmi, lit.hutieu, lit.comtam, lit.caphe);
    lights(); gl.uniform4fv(U.uL, lp); gl.uniform3fv(U.uLc, lc);
    if (photoNow) gl.uniform4f(U.uPanoP, photoNow.kind, photoNow.ngang, photoNow.vtan, photoNow.huong);
    gl.uniform2f(U.uSeed, (time * 61.7) % 97, (time * 13.3) % 89);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (usePost) post(.62 + game.cele * .25);
  }
  let listT = 0, mapT = 0, listYaw = 99, listZ = 99;
  function update(dt) {
    time += dt;
    rainK += ((rainOn ? 1 : 0) - rainK) * Math.min(1, dt * 1.1);
    // dây đèn bật dần lần đầu nhìn thấy
    if (litOn && onCount < BULBS) onCount = Math.min(BULBS, onCount + dt * 24);
    // nhìn quanh nhè nhẹ khi khách chưa chạm vào
    idleT += dt;
    // chưa chạm vào thì nhìn qua nhìn lại quanh xe bánh mì và lòng hẻm, không trôi đi chỗ khác
    if (!interacted && !game.started && !reduced && !turn && !walking && cardEl.hidden) cam.yaw = IDLE_BASE + Math.sin(time * .2) * .3;
    // quán tính sau khi buông tay
    if (!pointerDown && (Math.abs(vel.y) > .001 || Math.abs(vel.p) > .001)) {
      cam.yaw += vel.y * dt; cam.pitch += vel.p * dt; clampPitch();
      const k = Math.exp(-dt * 4.5); vel.y *= k; vel.p *= k;
    }
    if (turn) {
      turn.t += dt;
      const k = Math.min(1, turn.t / turn.dur), e = 1 - Math.pow(1 - k, 3);
      cam.yaw = turn.y0 + turn.dy * e; cam.pitch = turn.p0 + (turn.p1 - turn.p0) * e; clampPitch();
      if (k >= 1) turn = null;
    }
    updateGame(dt);
    cam.yaw = wrap(cam.yaw);
    updateWalk(dt);
    updateGanh(dt);
    basis();
    // nhìn thẳng vào biển quán một lúc thì biển sáng đèn
    STALLS.forEach(s => {
      if (!litTarget[s.k] && mode === 'scene') {
        const p = anchorOf(s), d = distTo(p);
        const v = [p[0] - cam.x, p[1] - cam.y, p[2] - cam.z], len = Math.hypot(v[0], v[1], v[2]);
        const cos = (v[0] * F[0] + v[1] * F[1] + v[2] * F[2]) / len;
        if (cos > .95 && d < 13 && litOn) { lookT[s.k] += dt; if (lookT[s.k] > .75) lightSign(s.k); } else lookT[s.k] = 0;
      }
      if (litTarget[s.k] && lit[s.k] < 1) {
        const k = (time - litStart[s.k]) / 1.1;
        lit[s.k] = k >= 1 ? 1 : k < .12 ? .7 : k < .2 ? .1 : k < .3 ? .85 : k < .36 ? .3 : Math.min(1, .5 + k * .5);
      }
    });
    updateSpots();
    mapT += dt; if (mapT > .06) { mapT = 0; updateMap(); }
    listT += dt;
    if (listT > .25 || Math.abs(wrap(cam.yaw - listYaw)) > .05 || Math.abs(cam.z - listZ) > .25) { listT = 0; listYaw = cam.yaw; listZ = cam.z; renderList(); ear(); }
    audioT += dt; if (sp && audioT > .033) { audioT = 0; pushListener(); }
  }
  // khi gánh ở ngoài khung hình: mép màn hình chỉ về phía tiếng gõ
  function ear() {
    if (!earEl) return;
    const g = ganhPos(1.4), pr = project(g), on = !!sp;
    const offscreen = !pr || pr.x < 0 || pr.x > cw;
    if (!on || !offscreen || GANH.state !== 'walk' || distTo(g) > 22) { earEl.hidden = true; return; }
    const rel = wrap(yawTo(g) - cam.yaw);
    earEl.hidden = false;
    earEl.classList.toggle('left', rel < 0);
    earEl.querySelector('span').textContent = 'tiếng gõ · ' + (Math.abs(rel) > 2.5 ? 'sau lưng' : rel < 0 ? 'bên trái' : 'bên phải');
  }
  let raf = 0, last = 0;
  function loop(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(.1, last ? (now - last) / 1000 : .016); last = now;
    update(dt); render(); perf(dt);
    raf = requestAnimationFrame(loop);
  }
  function setRunning() {
    const v = visible && !document.hidden && ready && !held;
    if (v === running) return;
    running = v;
    if (v) { last = 0; raf = requestAnimationFrame(loop); } else if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  /* ---------- chế độ chỉnh điểm cho ảnh của nhóm (?chinh-360) ---------- */
  function buildCalib() {
    const box = document.createElement('div');
    box.className = 'calib';
    box.innerHTML = `<p class="calib-h">Chỉnh điểm 360° <span data-c="pt"></span></p>
      <p class="calib-read">Hướng nhìn: <b data-c="yaw">0</b>° · ngước <b data-c="pitch">0</b>°</p>
      <div class="calib-row">${STALLS.filter(s => s.k !== 'hutieu').map(s => `<button type="button" data-set="${s.k}">Gắn ${s.ten}</button>`).join('')}</div>
      <div class="calib-row"><button type="button" data-set="toi">Gắn mũi tên đi tới</button><button type="button" data-set="lui">Gắn mũi tên lùi</button><button type="button" data-set="huong">Hướng này là dọc hẻm</button></div>
      <textarea readonly rows="7" aria-label="Cấu hình để dán vào assets/anh/hem-360.js"></textarea>
      <button type="button" data-copy>Chép cấu hình</button>`;
    root.appendChild(box);
    root.classList.add('calib-on');
    const out = box.querySelector('textarea');
    const conf = () => {
      const diem = (CFG && CFG.diem ? CFG.diem : POINTS.map((p, i) => ({ ten: p.ten, anh: `assets/anh/hem-360-${i + 1}.jpg` }))).map(d => Object.assign({}, d));
      return { diem };
    };
    let state = conf();
    const cur = () => state.diem[Math.min(curPt, state.diem.length - 1)];
    const write = () => { out.value = 'window.HEM_360 = ' + JSON.stringify(state, null, 2) + ';\n'; };
    box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const y = +(wrap(cam.yaw - (photoNow ? 0 : 0)) * 180 / Math.PI).toFixed(1), p = +(cam.pitch * 180 / Math.PI).toFixed(1);
      if (b.dataset.copy != null) { out.select(); try { navigator.clipboard.writeText(out.value); } catch (er) { document.execCommand && document.execCommand('copy'); } return; }
      const k = b.dataset.set, d = cur();
      if (k === 'toi' || k === 'lui') d[k] = [y, p];
      else if (k === 'huong') d.huong = +(((d.huong || 0) + y)).toFixed(1);
      else { d.quan = d.quan || {}; d.quan[k] = [y, p]; }
      write();
    });
    write();
    return () => {
      box.querySelector('[data-c="yaw"]').textContent = (wrap(cam.yaw) * 180 / Math.PI).toFixed(1);
      box.querySelector('[data-c="pitch"]').textContent = (cam.pitch * 180 / Math.PI).toFixed(1);
      box.querySelector('[data-c="pt"]').textContent = '· ' + (pointList()[curPt] ? pointList()[curPt].ten : '');
    };
  }

  /* ---------- khởi động ---------- */
  function fail() {
    failed = true;
    root.classList.add('no-gl');
    const nogl = q('#pano-nogl'); if (nogl) nogl.hidden = false;
    if (loadEl) loadEl.hidden = true;
    renderList();
  }
  async function boot() {
    resize(); basis();
    // chưa có ảnh 360° của nhóm: dựng hẻm bằng Three.js với vật liệu và mô hình quét thật (hem360-3d.js);
    // không dựng được thì quay về shader dò tia ở trên
    const hasPhotos = await tryPhotos();
    if (!hasPhotos && window.HemAlley3D && !/[?&]no3d\b/.test(location.search)) {
      try { alley = await window.HemAlley3D.create(canvas, { reduced, coarse, spanEnds }); } catch (e) { console.warn('Hẻm 360°: không dựng được bản Three.js.', e); alley = null; }
      if (alley) {
        scale = 1;
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; setRunning(); });
        if (tagEl) tagEl.textContent = 'Hẻm dựng 3D · đồ vật quét từ đồ thật';
      }
    }
    if (!alley) {
      const compiled = initGL();
      if (!compiled || !(await compiled)) { fail(); return; }
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; setRunning(); });
      canvas.addEventListener('webglcontextrestored', () => {
        Promise.resolve(initGL()).then(ok => { if (!ok) return; ready = true; paintAtlas(); if (photoNow) photoTexture(photoNow); resize(); setRunning(); });
      });
    }
    buildMap(); renderStops();
    if (hasPhotos && !alley) {
      mode = 'photo';
      root.classList.add('is-photo');
      photoTexture(photos[0]); cam.z = photos[0].z; cam.yaw = 0;
      if (tagEl) tagEl.textContent = 'Ảnh 360° nhóm chụp';
      renderStops();
    }
    resize();
    ready = true;
    root.classList.add('ready');
    if (loadEl) loadEl.classList.add('done');
    paintAtlas();
    if (CALIB) { const tick = buildCalib(); setInterval(tick, 200); }
    renderList(); renderSoundBtn(); updateMap(); renderQuest();
    if (startEl && mode === 'scene') startEl.hidden = false;
    setRunning();
  }
  function paintAtlas() {
    const fonts = document.fonts ? Promise.all(['400 60px "Anton"', '400 60px "Sriracha"', '400 60px "Protest Revolution"', '800 40px "Be Vietnam Pro"', '700 40px "Be Vietnam Pro"']
      .map(f => document.fonts.load(f, 'ÁẠỜ'))) : Promise.resolve();
    fonts.catch(() => {}).then(() => { if (alley) { alley.setAtlas(drawAtlas()); return; } if (!gl) return; texAtlas = texAtlas || gl.createTexture(); upload(texAtlas, 0, drawAtlas(), true); });
  }
  const io = new IntersectionObserver(es => {
    es.forEach(e => {
      visible = e.isIntersecting;
      if (visible && !firstSeen) {
        firstSeen = true; root.classList.add('seen');
        setTimeout(() => { litOn = true; if (A && A.on) A.play('switchOn'); }, reduced ? 0 : 450);
      }
      if (visible) startAudio(); else stopAudio();
      setRunning();
    });
  }, { threshold: .08 });
  io.observe(root);
  document.addEventListener('visibilitychange', setRunning);
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resize, 120); });
  if (APP.so && APP.so.on) APP.so.on(() => { STALLS.forEach(s => { if (visited(s.k) && !litTarget[s.k]) { litTarget[s.k] = 1; lit[s.k] = 1; } }); renderList(); renderQuest(); });
  // sổ chung đổi (ghé quán trên trang, hay xóa sổ đi lại từ đầu): chép dấu về màn chơi, quán đã ghé thì biển sáng sẵn
  if (APP.ghe && APP.ghe.on) APP.ghe.on(() => {
    game.stamps = APP.ghe.all();
    STALLS.forEach(s => { if (game.stamps[s.k] && !litTarget[s.k]) { litTarget[s.k] = 1; lit[s.k] = 1; } });
    renderList(); renderQuest();
  });
  if (hintEl && coarse) hintEl.querySelector('span').textContent = 'Vuốt ngang để nhìn quanh';

  // cho bộ kiểm thử tự động
  window.__pano = {
    state: () => ({ mode, curPt, yaw: cam.yaw, pitch: cam.pitch, z: cam.z, zoom: cam.zoom, ganh: { z: GANH.z, state: GANH.state }, lit: Object.assign({}, lit), onCount, ready, failed, scale, card: cardK, audio: !!sp, rain: rainOn, rainK: +rainK.toFixed(2) }),
    rain: setRain,
    look(y, p) { cam.yaw = y; cam.pitch = p || 0; interacted = true; turn = null; vel.y = vel.p = 0; },
    walk: walkTo, open: openCard, call: callGanh,
    lockScale(s) { window.__panoLockScale = true; scale = s; resize(); },
    hold(v) { held = !!v; setRunning(); },
    start: startGame, near: () => game.near, act: interact,
    place(x, z, yaw) { cam.x = x; cam.z = z; if (yaw != null) cam.yaw = yaw; game.vx = game.vz = 0; turn = null; },
    keys(list) { game.keys = new Set(list || []); },
    game: () => ({ started: game.started, stamps: Object.assign({}, game.stamps), won: game.won, x: cam.x, z: cam.z, post: !!(pp && pp.t) || !!alley, three: alley ? alley.info() : null }),
    skip(sec) { for (let i = 0; i < sec * 30; i++) update(1 / 30); render(); }
  };
  boot();
})();
