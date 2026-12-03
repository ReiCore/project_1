/* Sài Gòn Chuẩn Vị · tương tác trang */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');
  const A = window.HemAudio || { on: false, setOn() { return false; }, play() { return 0; }, loop() { return null; }, duck() {} };

  /* ---------- thông báo nhỏ ---------- */
  const toastEl = $('#toast'); let toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* ---------- bật/tắt tiếng hẻm ---------- */
  const soundBtn = $('#sound-btn');
  function renderSound() {
    const on = A.on;
    soundBtn.setAttribute('aria-pressed', on);
    soundBtn.querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute');
    soundBtn.querySelector('span').textContent = on ? 'Tắt tiếng hẻm' : 'Bật tiếng hẻm';
    soundBtn.setAttribute('aria-label', on ? 'Tắt tiếng hẻm' : 'Bật tiếng hẻm');
    $$('[data-sound-toggle]').forEach(b => { b.textContent = on ? 'Tắt tiếng hẻm' : 'Bật tiếng hẻm'; b.setAttribute('aria-pressed', on); });
  }
  function toggleSound() {
    if (!A.supported) { toast('Trình duyệt này chưa hỗ trợ Web Audio.'); return; }
    soundBtn.classList.remove('hint');
    A.setOn(!A.on); renderSound(); feedNear();
    toast(A.on ? 'Đã bật tiếng hẻm. Đi tới gần quán nào, tiếng quán đó rõ dần.' : 'Đã tắt tiếng hẻm.');
  }
  soundBtn.addEventListener('click', toggleSound);
  // một nút tiếng cho cả trang: chưa bật lần nào thì viền nút gợn nhẹ cho người xem để ý
  if (!A.on && A.supported !== false) soundBtn.classList.add('hint');
  $$('[data-sound-toggle]').forEach(b => b.addEventListener('click', toggleSound));

  $$('[data-play]').forEach(b => b.addEventListener('click', () => {
    const d = A.play(b.dataset.play);
    b.classList.add('playing'); setTimeout(() => b.classList.remove('playing'), Math.max(400, d * 1000));
  }));

  /* ---------- bóng đèn ---------- */
  function makeBulb(x, y, unit) {
    const b = document.createElement('span'); b.className = 'bulb';
    b.style.left = x + unit; b.style.top = y + unit;
    b.appendChild(document.createElement('i'));
    return b;
  }
  // chim sẻ đậu trên dây (chân chạm đúng điểm x, y); left: quay đầu sang trái
  function makeChim(x, y, left) {
    const c = document.createElement('span'); c.className = 'chim' + (left ? ' l' : '');
    c.style.left = x + 'px'; c.style.top = y + 'px';
    return c;
  }

  // dây đèn đầu hẻm
  const heroWire = $('#hero-wire'), heroBulbs = $('#hero-bulbs'), river = $('.hero-river');
  const heroBulbEls = [];
  function layoutHero() {
    if (!heroWire) return;
    heroBulbs.innerHTML = ''; heroBulbEls.length = 0;
    const L = heroWire.getTotalLength();
    const W = river.clientWidth, H = river.clientHeight, narrow = W < 600;
    // biển treo ngay dưới dây
    const boxes = [];
    $$('.hang', river).forEach((h, i) => {
      const at = (narrow ? [.05, .3, .55, .8] : [.05, .3, .53, .8])[i];
      const p = heroWire.getPointAtLength(L * at);
      const px = p.x / 600 * W, py = p.y / 900 * H;
      const w = h.offsetWidth, hh = h.offsetHeight;
      const want = narrow ? (i % 2 ? W - w - 16 : 16) : px - w / 2;
      const left = Math.max(8, Math.min(W - w - 8, want));
      const top = Math.min(py + 30, H - hh - 16);
      h.style.left = left + 'px'; h.style.top = top + 'px';
      boxes.push([left - 10, top - 8, left + w + 10, top + hh + 10]);
    });
    // bóng đèn dọc dây, bỏ những bóng nằm dưới biển
    const n = narrow ? 64 : 80, minGap = narrow ? 26 : 30;
    let last = null;
    for (let i = 0; i < n; i++) {
      const p = heroWire.getPointAtLength(L * (i + .5) / n);
      const x = p.x / 600 * W, y = p.y / 900 * H;
      if (y < 6 || y > H - 4) continue;
      if (boxes.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
      if (last && Math.hypot(x - last[0], y - last[1]) < minGap) continue;
      last = [x, y];
      const b = makeBulb(x, y, 'px');
      heroBulbs.appendChild(b); heroBulbEls.push(b);
    }
    [.16, .44, .68].forEach((t, k) => {
      const p = heroWire.getPointAtLength(L * t), x = p.x / 600 * W, y = p.y / 900 * H;
      if (boxes.some(b => x > b[0] - 20 && x < b[2] + 20 && y > b[1] - 30 && y < b[3])) return;
      const c = makeChim(x, y, k % 2); heroBulbs.appendChild(c); heroBulbEls.push(c);
    });
  }
  function lightHero() {
    heroBulbEls.forEach((b, i) => {
      if (reduced) b.classList.add('on');
      else setTimeout(() => b.classList.add('on'), 250 + i * 110);
    });
  }

  // dây đèn chạy dọc trang
  const spine = $('#bulb-spine'); let spineBulbs = [];
  function layoutSpine() {
    spine.innerHTML = ''; spineBulbs = [];
    const hero = $('#dau-hem');
    const W = document.documentElement.clientWidth, mobile = W < 900;
    const gutter = parseFloat(getComputedStyle(hero).paddingLeft) || 16;
    const rr = river.getBoundingClientRect();
    // dây đèn nối tiếp từ đầu hẻm: bắt đầu đúng chỗ dây rời khung đầu hẻm
    const top = rr.bottom + window.scrollY - 2;
    const sx = rr.left + rr.width * 590 / 600;
    const xc = mobile ? W - 12 : W - gutter - 36;
    const amp = mobile ? 6 : 18, seg = mobile ? 260 : 230;
    const bottom = $('.close').offsetTop + 80;
    const h = bottom - top;
    spine.style.top = top + 'px'; spine.style.height = h + 'px';
    let d = `M ${sx} 0 C ${sx} 90, ${xc} 110, ${xc} 220`;
    for (let y = 220, k = 0; y < h; y += seg, k++) {
      const x0 = xc + (k % 2 ? -amp : amp), x1 = xc + (k % 2 ? amp : -amp);
      d += ` C ${x0} ${y + seg * .35}, ${x1} ${y + seg * .65}, ${xc} ${y + seg}`;
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${h}`); svg.setAttribute('width', W); svg.setAttribute('height', h);
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#2b3a35'); path.setAttribute('stroke-width', '2.5');
    svg.appendChild(path); spine.appendChild(svg);
    const L = path.getTotalLength(), step = mobile ? 150 : 125;
    for (let s = step * .6; s < L; s += step) {
      const p = path.getPointAtLength(s);
      if (p.y > h - 10) break;
      const b = makeBulb(p.x, p.y, 'px'); b.dataset.y = top + p.y;
      spine.appendChild(b); spineBulbs.push(b);
    }
    // buổi sáng có chim sẻ đậu trên dây, nằm giữa hai bóng đèn; tới nơi thì nhún một cái
    for (let s = step * 1.1, k = 0; s < L; s += step * (2 + (k * 7) % 3), k++) {
      const p = path.getPointAtLength(s);
      if (p.y > h - 10) break;
      const c = makeChim(p.x, p.y, k % 2); c.dataset.y = top + p.y;
      spine.appendChild(c); spineBulbs.push(c);
    }
    lightSpine();
  }
  function lightSpine() {
    const line = window.scrollY + window.innerHeight * .72;
    for (const b of spineBulbs) b.classList.toggle('on', +b.dataset.y < line);
  }

  /* ---------- ảnh: ưu tiên ảnh nhóm chụp, chưa có thì dùng ảnh tham khảo (nguồn ghi ở nguon.js và ghi-cong.html), không có nữa thì giữ khung chờ ---------- */
  const REF = window.ANH_THAM_KHAO || {};
  function loadPhoto(src, done) {
    const key = src.split('/').pop().replace(/\.jpg$/, '');
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => done(img, null);
    img.onerror = () => {
      const ref = REF[key];
      if (!ref) return;
      img.onerror = null;
      img.onload = () => { img.style.objectPosition = ref.pos; done(img, ref); };
      img.src = 'assets/anh-tham-khao/' + key + '.jpg';
    };
    img.src = src;
  }
  $$('.slot[data-src]').forEach(fig => {
    loadPhoto(fig.dataset.src, (img, ref) => {
      img.alt = ref ? ref.alt : (fig.dataset.alt || '');
      if (!ref && fig.dataset.pos) img.style.objectPosition = fig.dataset.pos;
      fig.prepend(img); fig.classList.add('has-img');
    });
  });

  /* ---------- quán đang đứng: đánh dấu menu; dừng lại đọc một lúc thì sổ ghi "đã ghé" ---------- */
  // tiếng của quán không còn phát một lần lúc cuộn tới: bốn quán kêu suốt, to nhỏ theo khoảng cách (feedNear bên dưới)
  const navLinks = $$('.topnav a[href^="#"]');
  const KEY_OF_ID = { 'banh-mi': 'banhmi', 'hu-tieu-go': 'hutieu', 'com-tam': 'comtam', 'ca-phe': 'caphe' };
  const dwell = {};
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      const id = e.target.id, k = KEY_OF_ID[id];
      if (k) { clearTimeout(dwell[k]); if (e.isIntersecting) dwell[k] = setTimeout(() => Ghe.add(k, 'trang'), 1600); }
      if (!e.isIntersecting) return;
      e.target.classList.add('lit');
      navLinks.forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + id ? 'true' : 'false'));
    });
  }, { rootMargin: '-35% 0px -45% 0px', threshold: 0 });
  $$('main > section[id]').forEach(s => io.observe(s));

  /* ---------- tiếng hẻm theo bước chân: báo cho bộ âm thanh mỗi quán đang cách bao xa ----------
     Khoảng cách tính bằng số màn hình từ giữa màn hình tới mép gần nhất của quán; đang đứng trong quán là 0. */
  const STALL_EL = { banhmi: $('#banh-mi'), hutieu: $('#hu-tieu-go'), comtam: $('#com-tam'), caphe: $('#ca-phe') };
  function feedNear() {
    if (!A.on || !A.near) return;
    const vh = window.innerHeight || 1, c = vh * .5, o = {};
    Object.keys(STALL_EL).forEach(k => {
      const el = STALL_EL[k];
      if (!el) return;
      const r = el.getBoundingClientRect();
      o[k] = c < r.top ? (r.top - c) / vh : c > r.bottom ? (c - r.bottom) / vh : 0;
    });
    A.near(o);
  }
  // các khung trong quán mở ra đóng lại làm trang dài ngắn khác đi: đo lại mỗi giây cho chắc
  setInterval(feedNear, 1000);

  /* ---------- sổ gọi món: khẩu vị đi theo khách qua từng quán ---------- */
  // lưu theo phiên (sessionStorage): tải lại trang vẫn còn, đóng tab là sạch, buổi demo sau không dính sổ cũ
  const So = (function () {
    const KEY = 'sgcv.so-goi-mon';
    const subs = [];
    let data = {}, seq = 0;
    try { const d = JSON.parse(sessionStorage.getItem(KEY)); if (d && typeof d === 'object') data = d; } catch (e) { data = {}; }
    Object.keys(data).forEach(k => { seq = Math.max(seq, +data[k].t || 0); });
    function save() { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
    function emit() { subs.forEach(f => f()); }
    return {
      get: k => data[k] || null,
      set(k, rec) { rec.t = ++seq; data[k] = rec; save(); emit(); },
      // bổ sung vào bản ghi đã có mà không tính là lần ghé mới
      patch(k, f) { if (!data[k]) return; Object.assign(data[k], f); save(); emit(); },
      clear() { data = {}; save(); emit(); },
      on(f) { subs.push(f); },
      last() { let b = null; Object.keys(data).forEach(k => { if (!b || data[k].t > data[b].t) b = k; }); return b; },
      count: () => Object.keys(data).length
    };
  })();
  /* ---------- sổ đi hẻm: một cuốn sổ chung cho cả trang lẫn Hẻm 360° ----------
     Mỗi quán có bốn nấc (trangThai): 0 chưa ghé · 1 đã ghé (ghé trong Hẻm 360°, hoặc dừng lại đọc quán trên trang)
     · 2 đã gọi món nhưng chưa chuẩn · 3 chuẩn. Phần "đã ghé" lưu ở đây, phần gọi món lưu trong So ở trên. */
  const Ghe = (function () {
    const KEY = 'sgcv.hem-dau'; // giữ khóa cũ của Hẻm 360° để dấu đã ghé trong phiên không mất
    const subs = [];
    let data = {};
    try { const d = JSON.parse(sessionStorage.getItem(KEY)); if (d && typeof d === 'object') data = d; } catch (e) { data = {}; }
    function save() { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }
    return {
      has: k => !!data[k],
      all: () => Object.assign({}, data),
      add(k, from) { if (data[k]) return false; data[k] = from || 1; save(); subs.forEach(f => f(k)); return true; },
      clear() { data = {}; save(); subs.forEach(f => f(null)); },
      on(f) { subs.push(f); }
    };
  })();
  // đã gọi món ở quán nào thì chắc chắn đã ghé quán đó
  So.on(() => { Object.keys(KEY_OF_ID).forEach(id => { const k = KEY_OF_ID[id]; if (So.get(k)) Ghe.add(k, 'mon'); }); });
  function trangThai(k) { const r = So.get(k); if (r) return okFor(k, r) ? 3 : 2; return Ghe.has(k) ? 1 : 0; }
  const SHOPS = [['banhmi', 'Bánh mì', '#banh-mi'], ['hutieu', 'Hủ tiếu gõ', '#hu-tieu-go'], ['comtam', 'Cơm tấm', '#com-tam'], ['caphe', 'Cà phê', '#ca-phe']];
  const NOI = { banhmi: 'xe bánh mì', hutieu: 'gánh hủ tiếu', comtam: 'quán cơm tấm', caphe: 'quán cà phê' };
  // lần gần nhất khách cho biết có ăn cay không (ớt trong ổ bánh, tỏi ớt trong chén nước mắm), trừ quán đang hỏi
  function cay(except) {
    const c = [['banhmi', 'ot'], ['comtam', 'toi']]
      .filter(([k]) => k !== except && So.get(k))
      .map(([k, f]) => ({ k, v: So.get(k)[f], t: So.get(k).t }))
      .filter(x => typeof x.v === 'boolean')
      .sort((a, b) => b.t - a.t);
    return c[0] || null;
  }
  // 1: pha nước mắm thiên ngọt, -1: thiên mặn, 0: vừa hoặc chưa pha
  function ngot() { const r = So.get('comtam'); return !r ? 0 : r.ngot > r.man + 1 ? 1 : r.ngot < r.man - 1 ? -1 : 0; }
  // ghép câu gọi món, bớt dần chi tiết cho vừa 48 ký tự của tấm biển
  function fit48(head, parts, tail) {
    const p = parts.slice();
    for (;;) { const s = [head].concat(p).join(', ') + tail; if (s.length <= 48 || !p.length) return s; p.pop(); }
  }
  const TEN_NHAN = { pate: 'pate', bo: 'bơ', cha: 'chả lụa', thit: 'thịt nguội', dochua: 'đồ chua', dualeo: 'dưa leo', ngo: 'ngò', tuong: 'nước tương' };
  const TEN_THEM = { gia: 'nhiều giá', tep: 'thêm tóp mỡ', he: 'nhiều hẹ', tieu: 'rắc tiêu' };
  function callFor(k) {
    const r = So.get(k);
    if (!r) return '';
    switch (k) {
      case 'banhmi': {
        const has = x => r.layers.includes(x);
        if (r.kieu === 'Bánh mì không') return 'Một ổ bánh mì không, nướng giòn nha!';
        const names = r.layers.filter(x => x !== 'ot').map(x => TEN_NHAN[x]);
        if (!names.length) return r.ot ? 'Ổ không, nhiều ớt nha!' : 'Một ổ bánh mì không nha!';
        const full = has('pate') && (has('cha') || has('thit')) && has('dochua') && (has('ngo') || has('dualeo'));
        const tail = r.ot ? ', nhiều ớt nha!' : ', không ớt nha!';
        return full ? 'Ổ thập cẩm, đủ hết' + tail : fit48('Ổ ' + names[0], names.slice(1), tail);
      }
      case 'hutieu': return fit48('Một tô ' + r.soi + (r.kho ? ' khô' : ''), (r.extras || []).map(x => TEN_THEM[x]), ' nha!');
      case 'comtam': {
        const head = r.diaTen ? r.diaTen.split(',')[0] : 'Sườn bì chả';
        if (typeof r.ngot !== 'number') return head + ' nha!';
        const s = ngot();
        return fit48(head, [s > 0 ? 'nước mắm ngọt' : s < 0 ? 'nước mắm đậm' : 'nước mắm vừa', r.toi ? 'nhiều tỏi ớt' : 'không tỏi ớt'], ' nha!');
      }
      case 'caphe': {
        const n = r.muong;
        const head = r.mon === 'den' ? (n ? `Đen đá ${['', 'một', 'hai', 'ba', 'bốn'][n]} muỗng đường` : 'Đen đá không đường')
          : r.mon === 'bacxiu' ? 'Một ly bạc xỉu'
          : r.mon === 'nau' ? 'Một ly nâu đá'
          : n >= 3 ? 'Sữa đá nhiều sữa' : n <= 1 ? 'Sữa đá ít sữa' : 'Một ly sữa đá';
        return fit48(head, ['phin nhỏ hết mới khuấy'], ' nha!');
      }
    }
    return '';
  }
  // quán đã "chuẩn" chưa: cơm tấm cần nước mắm đạt, sườn không khét, không đổ hết chén
  function okFor(k, r) { return k === 'comtam' ? !!r.ok && r.suon !== 'khet' && r.chan !== 'het' : !!r.ok; }
  // ghi chú ngắn cho sổ gọi món
  function notesFor(k, r) {
    const n = [];
    // phần kiểu chưa có trong câu gọi món: gu nước mắm, "kiểu dân văn phòng"…
    if (r.kieu && k === 'comtam') n.push(lcFirst(r.kieu.split(', ')[0]));
    if (r.kieu && k === 'caphe' && r.kieu.includes(', ')) n.push(r.kieu.split(', ')[1]);
    if (k === 'hutieu' && r.hut) n.push(`gọi hụt ${r.hut} lần`);
    if (r.suon) n.push({ vua: 'sườn vàng đều', canh: 'sườn cháy cạnh', khet: 'sườn khét' }[r.suon]);
    if (r.chan === 'het') n.push('đổ hết chén'); else if (r.chan >= 3) n.push('chan từ từ');
    if (r.early) n.push('lỡ khuấy sớm một lần');
    if (r.an === 'nguoi') n.push(k === 'hutieu' ? 'để sợi nở mới ăn' : 'để nguội mới ăn');
    if (r.an === 'lien') n.push('ăn liền');
    if (r.ngoi) n.push('ngồi tới tan hết đá');
    if (r.tra) n.push(`${r.tra} ly trà đá`);
    return n;
  }
  // câu chủ quán chào, dựa trên những gì khách đã gọi ở quán khác
  function greetFor(k) {
    const c = cay(k), from = c && NOI[c.k];
    switch (k) {
      case 'banhmi': {
        const ht = So.get('hutieu'), nguoi = ht && ht.an === 'nguoi' ? ' Ổ này ăn liền nha, đừng để nguội như tô hủ tiếu hồi nãy.' : '';
        if (c) return (c.v ? `Bên ${from} nói con ăn cay được. Ớt cô để sẵn nha.` : `Nghe bên ${from} nói con không ăn cay, cô chừa ớt ra nha.`) + nguoi;
        if (ht) return nguoi ? nguoi.trim() : 'Mới ăn hủ tiếu xong mà còn ghé ổ bánh mì hả? Giỏi ghê.';
        return '';
      }
      case 'hutieu': {
        const bm = So.get('banhmi'), nguoi = bm && bm.an === 'nguoi' ? ' Tô này nóng, ăn liền nha, đừng để như ổ bánh mì hồi nãy.' : '';
        return ((c ? (c.v ? `Chú nghe bên ${from} nói con ăn cay giỏi. Chén ớt để sẵn nè.` : `Chú nghe bên ${from} nói con không ăn cay. Ớt chú để riêng.`) : '') + nguoi).trim();
      }
      case 'comtam': {
        const cp = So.get('caphe'), ht = So.get('hutieu');
        if (c) return c.v ? `Bên ${from} nói con ăn cay được, nhớ thêm tỏi ớt băm nha.` : `Bên ${from} nói con không ăn cay. Không tỏi ớt cũng được, cô hiểu.`;
        if (cp && cp.muong >= 3 && cp.mon !== 'den') return 'Bên quán cà phê nói con uống ngọt. Pha nước mắm ngọt dịu chút cũng hợp.';
        if (ht && (ht.extras || []).includes('tep')) return 'Mới ăn tóp mỡ bên hủ tiếu hả? Pha chua nhẹ cho đỡ ngấy.';
        return '';
      }
      case 'caphe': {
        const s = ngot(), n = So.count() - (So.get('caphe') ? 1 : 0);
        if (s > 0) return 'Bên cơm tấm nói con pha nước mắm ngọt. Cô để sẵn ba muỗng sữa nha.';
        if (s < 0) return 'Bên cơm tấm nói con ăn đậm, cô để một muỗng thôi cho đậm vị.';
        if (n >= 2) return `Ghé ${n} quán rồi, ngồi đây uống ly cà phê nghỉ chân nha.`;
        return '';
      }
    }
    return '';
  }
  function renderGreets() { $$('[data-greet]').forEach(p => { const t = greetFor(p.dataset.greet); p.textContent = t; p.hidden = !t; }); }
  So.on(renderGreets);
  renderGreets();

  /* ---------- luật "ăn liền": món để lâu thì đổi vị ---------- */
  // el: khối .fresh; ms: món giữ ngon bao lâu; words: [[ngưỡng, chữ]], lấy dòng đầu tiên có độ tươi lớn hơn ngưỡng
  function Fresh(el, ms, words, onEat, onTick) {
    const bar = $('.fresh-bar i', el), st = $('[data-state]', el), btn = $('[data-eat]', el);
    let t0 = 0, timer = null, p = 1;
    function tick() {
      p = Math.max(0, 1 - (performance.now() - t0) / ms);
      bar.style.width = (p * 100) + '%';
      st.textContent = words.find(([th]) => p > th)[1];
      el.classList.toggle('stale', p === 0);
      if (onTick) onTick(p);
      if (p === 0) clearInterval(timer);
    }
    btn.addEventListener('click', () => { tick(); clearInterval(timer); btn.disabled = true; onEat(p); });
    return {
      start() { t0 = performance.now(); el.hidden = false; btn.disabled = false; clearInterval(timer); timer = setInterval(tick, 200); tick(); },
      stop() { clearInterval(timer); el.hidden = true; if (onTick) onTick(1); }
    };
  }

  /* ---------- đồ nghề chung của bốn quán ---------- */
  function lcFirst(s) { return s ? s[0].toLowerCase() + s.slice(1) : s; }
  function mixHex(a, b, k) {
    k = Math.max(0, Math.min(1, k));
    return '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  }
  // nhãn "Kiểu của bạn" dưới lời chủ quán: không có một đáp án, chỉ có nhiều kiểu chuẩn
  function setKieu(el, name) {
    el.textContent = ''; el.hidden = !name;
    if (!name) return;
    const b = document.createElement('b'); b.textContent = name;
    el.append('Kiểu của bạn: ', b);
  }
  // ghi vào sổ mà giữ phần đã có (cơm tấm ghi từ ba chỗ: nước mắm, vỉ than, dĩa)
  function upsert(k, f) { So.set(k, Object.assign({}, So.get(k), f)); }
  // tiếng kéo dài (xèo xèo); vẫn gọi được khi trình duyệt không có Web Audio
  function loopSound(name) {
    const l = A.loop ? A.loop(name) : null;
    return { level(v) { if (l) l.level(v); }, stop() { if (l) l.stop(); } };
  }
  // đồng hồ theo performance.now, báo tiến độ 0..1 mỗi 100 ms; start(from) chạy tiếp từ chỗ dở
  function Clock(ms, onTick) {
    let t0 = 0, base = 0, timer = null;
    const p = () => Math.min(1, base + (performance.now() - t0) / ms);
    return {
      start(from) {
        base = from || 0; t0 = performance.now(); clearInterval(timer);
        timer = setInterval(() => { const v = p(); if (v >= 1) { clearInterval(timer); timer = null; } onTick(v); }, 100);
        onTick(base);
      },
      stop() { const v = timer ? p() : null; clearInterval(timer); timer = null; return v; },
      get running() { return !!timer; }
    };
  }

  /* ---------- quán 1: nướng lại ổ, kẹp đúng thứ tự, mỗi kiểu ổ một cái chuẩn ---------- */
  (function () {
    const fill = $('#loaf-fill'), loaf = $('.loaf'), verdict = $('#bm-verdict'), kieuEl = $('#bm-kieu');
    const top = $('.loaf-top');
    const chips = $$('#maker-bm .chip');
    const order = [];
    const NS = 'http://www.w3.org/2000/svg';
    const SPREAD = ['pate', 'bo'], MEAT = ['cha', 'thit'], VEG = ['dochua', 'dualeo', 'ngo'];
    const fresh = Fresh($('#bm-fresh'), 30000, [[.5, 'Còn giòn rụm'], [0, 'Bắt đầu mềm, ăn đi!'], [-1, 'Nguội mất rồi']], p => {
      if (p > .5) { A.play('crunch'); verdict.textContent = 'Rắc! Vỏ giòn rụm, nhân còn ấm. Ăn liền vậy mới đúng điệu.'; }
      else if (p > 0) { A.play('crunch'); verdict.textContent = 'Còn hơi giòn, may mà kịp. Lần sau cắn liền nha!'; }
      else { A.play('soggy'); verdict.textContent = 'Vỏ dai, ruột xẹp mất rồi. Bánh mì để nguội là mất nửa cái ngon.'; }
      verdict.className = 'verdict ' + (p > 0 ? 'ok' : 'hmm');
      So.patch('banhmi', { an: p > 0 ? 'lien' : 'nguoi' });
    }, p => loaf.style.setProperty('--stale', (1 - p).toFixed(3)));

    // lò nướng: lấy ra trong khoảng 50–80% là giòn, dưới là mềm, quá là khét
    const oven = $('#bm-oven'), ovenBar = $('.oven-bar i', oven), ovenState = $('#bm-oven-state'), toastBtn = $('#bm-toast');
    let nuong = 'chua', toastP = 0, sizzle = null;
    const crust = p => p < .5 ? mixHex('#ecc98a', '#d9902f', p / .5) : p < .8 ? mixHex('#d9902f', '#b8661c', (p - .5) / .3) : mixHex('#b8661c', '#3e1f0d', (p - .8) / .2);
    function paintToast(p) {
      toastP = p; ovenBar.style.width = (p * 100) + '%';
      const c = crust(p);
      loaf.style.setProperty('--crust', c); loaf.style.setProperty('--crust-hi', mixHex(c, '#fff4d6', .45));
      loaf.style.setProperty('--crust-lo', mixHex(c, '#5a2e0e', .32)); loaf.style.setProperty('--crust-dk', mixHex(c, '#2a1406', .55));
    }
    function clearVerdict() { verdict.textContent = ''; verdict.className = 'verdict'; setKieu(kieuEl, ''); fresh.stop(); }
    const clock = Clock(5000, p => {
      paintToast(p); sizzle && sizzle.level(p * .8);
      ovenState.textContent = p < .5 ? 'Đang nóng lên…' : p < .8 ? 'Vàng giòn rồi, lấy ra!' : 'Bắt đầu khét!';
      if (p >= 1) takeOut(1);
    });
    function takeOut(forced) {
      const v = clock.stop(), p = forced || (v === null ? toastP : v);
      if (sizzle) { sizzle.stop(); sizzle = null; }
      paintToast(p); oven.classList.remove('on');
      if (p < .5) { nuong = 'non'; ovenState.textContent = 'Vỏ còn mềm'; toastBtn.textContent = 'Nướng tiếp'; }
      else if (p <= .8) { nuong = 'gion'; ovenState.textContent = 'Vàng giòn'; toastBtn.textContent = 'Nướng ổ khác'; A.play('crunch'); }
      else { nuong = 'chay'; ovenState.textContent = 'Khét cạnh rồi'; toastBtn.textContent = 'Lấy ổ khác'; }
      oven.dataset.state = nuong;
    }
    function freshLoaf() {
      clock.stop(); if (sizzle) { sizzle.stop(); sizzle = null; }
      nuong = 'chua'; oven.dataset.state = nuong; oven.classList.remove('on'); paintToast(0);
      ovenState.textContent = 'Ổ còn nguội'; toastBtn.textContent = 'Bỏ vào lò';
    }
    toastBtn.addEventListener('click', () => {
      if (clock.running) { takeOut(); return; }
      clearVerdict();
      if (nuong === 'gion' || nuong === 'chay') { freshLoaf(); return; }
      oven.classList.add('on'); toastBtn.textContent = 'Lấy ra';
      sizzle = loopSound('grill'); clock.start(toastP);
    });

    function el(tag, attrs) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; }
    // mỗi lớp nhân vẽ theo đồ thật: pate, bơ quét thành lớp; chả lụa, thịt nguội xắt lát; đồ chua cà rốt củ cải sợi;
    // dưa leo thanh dài; ngò cả nhánh; ớt khoanh có hạt; nước tương rưới thành vệt. Số giả ngẫu nhiên theo vị trí lớp nên vẽ lại vẫn y vậy.
    function layer(k, c, i) {
      const y = 84 - i * 6, g = el('g', { class: 'fl fl-' + k });
      let seed = 11 + i * 97 + k.length * 13;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const band = (col, edge, hi) => {
        g.appendChild(el('path', { d: `M24 ${y + 3}q70 -7 136 0t138 0v-6q-70 -7 -138 0t-136 0z`, fill: col, stroke: edge, 'stroke-width': .8 }));
        if (hi) g.appendChild(el('path', { d: `M40 ${y - 1.4}q60 -5 118 0t122 0`, fill: 'none', stroke: hi, 'stroke-width': 1.4, 'stroke-linecap': 'round', opacity: .7 }));
      };
      switch (k) {
        case 'pate':
          band(c, '#5e2f17', '#b06a40');
          for (let x = 34; x < 290; x += 9) g.appendChild(el('circle', { cx: x + r() * 6, cy: y + (r() - .5) * 3, r: .7 + r() * .6, fill: '#5a2a12', opacity: .6 }));
          break;
        case 'bo':
          band(c, '#d2b25a', '#fff6c9');
          break;
        case 'cha':
          for (let x = 26; x < 284; x += 40) {
            const w = 46 + r() * 6, tilt = (r() - .5) * 2;
            g.appendChild(el('rect', { x, y: y - 4.5 + tilt, width: w, height: 9, rx: 4.5, fill: c, stroke: '#a98068', 'stroke-width': 1 }));
            g.appendChild(el('rect', { x: x + 4, y: y - 3 + tilt, width: w - 10, height: 2, rx: 1, fill: '#f6e6da', opacity: .8 }));
          }
          break;
        case 'thit':
          for (let x = 28; x < 284; x += 42) {
            const w = 46 + r() * 5, tilt = (r() - .5) * 2;
            g.appendChild(el('rect', { x, y: y - 4 + tilt, width: w, height: 8, rx: 4, fill: c, stroke: '#94443e', 'stroke-width': 1 }));
            g.appendChild(el('path', { d: `M${x + 6} ${y - 1 + tilt}q${w / 3} -3 ${w - 12} 1M${x + 10} ${y + 2 + tilt}q${w / 4} 2 ${w / 2} 0`, fill: 'none', stroke: '#f6d3cc', 'stroke-width': 1.2, opacity: .85 }));
          }
          break;
        case 'dochua':
          for (let x = 26; x < 292; x += 7) {
            const carrot = r() < .62, a = -.32 - r() * .3, L = 14 + r() * 8;
            const d = `M${x} ${y + 2.5}l${L * Math.cos(a)} ${L * Math.sin(a)}`;
            g.appendChild(el('path', { d, stroke: carrot ? '#c6621a' : '#d8ccb0', 'stroke-width': 4, 'stroke-linecap': 'round' }));
            g.appendChild(el('path', { d, stroke: carrot ? c : '#f7f0e0', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
          }
          break;
        case 'dualeo':
          for (let x = 26; x < 290; x += 66) {
            const w = 62 + r() * 6;
            g.appendChild(el('rect', { x, y: y - 3.6, width: w, height: 7.2, rx: 3.6, fill: '#3d7a34' }));
            g.appendChild(el('rect', { x: x + 2, y: y - 2, width: w - 4, height: 4.4, rx: 2.2, fill: '#d6ecb2' }));
            g.appendChild(el('path', { d: `M${x + 8} ${y + .2}h${w - 16}`, stroke: '#b5d98c', 'stroke-width': 1.4, 'stroke-dasharray': '2 3' }));
          }
          break;
        case 'ngo':
          for (let x = 34; x < 292; x += 22) {
            const sx = x + r() * 6, sy = y + 2;
            g.appendChild(el('path', { d: `M${sx} ${sy}q3 -6 1 -12`, fill: 'none', stroke: '#4f8a3a', 'stroke-width': 1.2 }));
            [[-4, -9], [3, -12], [5, -6], [-3, -14]].forEach(([dx, dy], j) => {
              g.appendChild(el('path', { d: `M${sx + dx} ${sy + dy}c-3 -2 -1 -6 2 -5c1 -3 5 -2 4 1c3 1 2 5 -1 5c-1 2 -4 2 -5 -1z`, fill: j % 2 ? '#3f8f3a' : '#5fae48' }));
            });
          }
          break;
        case 'ot':
          for (let x = 50; x < 286; x += 30 + r() * 12) {
            g.appendChild(el('circle', { cx: x, cy: y + (r() - .5) * 2, r: 4.6, fill: '#f7dca4', stroke: c, 'stroke-width': 2.2 }));
            g.appendChild(el('circle', { cx: x + .8, cy: y - .6, r: 1, fill: '#f4c35c' }));
          }
          break;
        case 'tuong':
          g.appendChild(el('path', { d: `M36 ${y}q20 -5 40 0t40 0t40 0t40 0t40 0t40 0`, fill: 'none', stroke: c, 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .9 }));
          for (let x = 56; x < 280; x += 40) g.appendChild(el('ellipse', { cx: x + r() * 10, cy: y + 2, rx: 2.4, ry: 1.6, fill: c }));
          break;
        default:
          band(c, 'rgba(0,0,0,.25)');
      }
      return g;
    }
    function redraw() {
      fill.innerHTML = '';
      order.forEach((k, i) => {
        const chip = chips.find(c => c.dataset.k === k);
        fill.appendChild(layer(k, chip.dataset.c, i));
      });
      top.style.transform = order.length ? `translateY(${-6 - order.length * 6}px) rotate(-2deg)` : '';
    }
    // pate, bơ quét sát ruột bánh; thịt chả nằm giữa; rau, đồ chua trên cùng. Ớt, nước tương lúc nào cũng được.
    function orderIssue() {
      const idx = ks => order.map((k, i) => ks.includes(k) ? i : -1).filter(i => i >= 0);
      const s = idx(SPREAD), m = idx(MEAT), v = idx(VEG);
      const after = (a, b) => a.length && b.length && Math.max(...a) > Math.min(...b);
      if (after(s, m) || after(s, v)) return 'Pate với bơ phải quét trước, sát ruột bánh cho thấm. Bỏ ra kẹp lại nha.';
      if (after(m, v)) return 'Rau với đồ chua để trên cùng cho giòn mát, thịt chả nằm dưới. Bỏ ra kẹp lại nha.';
      return '';
    }
    chips.forEach(c => c.addEventListener('click', () => {
      const k = c.dataset.k, i = order.indexOf(k);
      if (i < 0) order.push(k); else order.splice(i, 1);
      c.setAttribute('aria-pressed', i < 0);
      clearVerdict(); redraw();
    }));
    $('#bm-check').addEventListener('click', () => {
      if (clock.running) takeOut();
      const has = k => order.includes(k), any = ks => ks.some(has);
      const issue = orderIssue(), khong = !has('pate') && !any(MEAT) && !any(VEG);
      let msg, ok = false, kieu = '';
      if (nuong === 'chua') msg = 'Khoan, nướng lại ổ bánh đã. Vỏ nguội thì đâu có giòn.';
      else if (nuong === 'non') msg = 'Vỏ còn mềm, cho vô lò thêm chút nữa.';
      else if (nuong === 'chay') msg = 'Ổ này khét rồi, cô đổi ổ khác cho.';
      else if (issue) msg = issue;
      else if (khong) {
        ok = true; kieu = 'Bánh mì không';
        msg = 'Bánh mì không, nướng giòn' + (has('bo') ? ', quẹt chút bơ' : '') + ': bữa sáng của biết bao sinh viên, công nhân. Bẻ ăn với ly cà phê là đủ.';
      }
      else if (!any(VEG)) msg = 'Béo với mặn mà không có đồ chua, rau thì ăn mau ngán. Thêm đồ chua hay dưa leo nha.';
      else {
        ok = true;
        if (has('pate') && any(MEAT)) { kieu = 'Ổ thập cẩm'; msg = 'Chuẩn ổ thập cẩm! Béo, mặn, chua, thơm đủ cả.'; }
        else if (has('pate')) { kieu = 'Ổ pate'; msg = 'Ổ pate đồ chua: rẻ mà béo, dân văn phòng ăn sáng vậy hoài. Chuẩn.'; }
        else if (any(MEAT)) { kieu = has('cha') && has('thit') ? 'Ổ chả thịt' : has('cha') ? 'Ổ chả lụa' : 'Ổ thịt nguội'; msg = 'Không pate cũng chuẩn, kiểu ăn thanh, nhẹ bụng.'; }
        else { kieu = 'Ổ chay'; msg = 'Toàn rau với đồ chua: kiểu ăn chay, thanh mát. Cũng chuẩn.'; }
        const c = cay('banhmi');
        msg += (has('ot') ? ' Có ớt nữa, đúng điệu.' : c && c.v ? ` Ủa, bên ${NOI[c.k]} con ăn cay mà? Thôi không ớt cũng được.` : '') + ' Ăn liền cho giòn nha!';
      }
      verdict.textContent = msg; verdict.className = 'verdict ' + (ok ? 'ok' : 'hmm');
      setKieu(kieuEl, ok ? kieu : '');
      So.set('banhmi', { layers: order.slice(), ot: has('ot') ? true : khong ? null : false, ok, kieu, nuong });
      // ổ đạt thì cô đưa bánh, đồng hồ "ăn liền" bắt đầu chạy; tiếng rắc để dành cho lúc cắn
      if (ok) { A.play('ting'); fresh.start(); } else fresh.stop();
    });
    $('#bm-reset').addEventListener('click', () => {
      order.length = 0; chips.forEach(c => c.setAttribute('aria-pressed', 'false'));
      clearVerdict(); freshLoaf(); redraw();
    });
    freshLoaf();
  })();

  /* ---------- quán 2: nghe tiếng gõ tới gần, gọi vọng ra đúng lúc gánh qua cửa ---------- */
  (function () {
    const cart = $('#ht-cart'), bubble = $('#ht-bubble'), status = $('#lane-status'), laneBtn = $('#ht-lane-btn');
    const panel = $('#knock-order'), verdict = $('#ht-verdict'), kieuEl = $('#ht-kieu');
    const serve = $('#ht-serve'), serveCap = $('#ht-serve-cap'), steam = $('#ht-steam'), soup = $('#ht-soup'), chen = $('#ht-chen'), noodle = $('#ht-noodle');
    // gánh đi hết hẻm trong 9 giây; khoảng "trước cửa" (±50) kéo dài chừng 1,8 giây
    const DOOR = 240, NEAR = 50, FROM = -70, TO = 430, PASS_MS = 9000;
    const ZONE_TEXT = { xa: 'Có tiếng gõ đầu hẻm… cóc, cóc cóc.', gan: 'Tiếng gõ tới gần rồi…', cua: 'Gánh ngay trước cửa! Gọi vọng ra đi!', qua: 'Gánh đi qua cửa rồi…' };
    let x = FROM, mode = 'idle', hut = 0, lastZone = '', knockT = -1e9, cookT = null, bubbleT = null;
    const fresh = Fresh($('#ht-fresh'), 40000, [[.5, 'Đang bốc khói'], [0, 'Bớt nóng rồi, ăn đi!'], [-1, 'Nguội ngắt, sợi nở']], p => {
      if (p > 0) { A.play('slurp'); verdict.textContent = p > .5 ? 'Húp miếng nước lèo nóng hổi, sợi còn dai. Chuẩn!' : 'Kịp lúc còn ấm. Lần sau tô tới là ăn liền nha!'; }
      else { A.play('soggy'); verdict.textContent = 'Sợi nở hết, nước lèo nguội ngắt. Nghe tiếng gõ là phải ăn liền.'; }
      verdict.className = 'verdict ' + (p > 0 ? 'ok' : 'hmm');
      So.patch('hutieu', { an: p > 0 ? 'lien' : 'nguoi' });
    }, p => { steam.style.opacity = p.toFixed(2); });

    function place(nx) { x = nx; cart.setAttribute('transform', `translate(${x.toFixed(1)} 0)`); }
    function zone() { const d = x - DOOR; return d < -150 ? 'xa' : d < -NEAR ? 'gan' : d <= NEAR ? 'cua' : 'qua'; }
    // "cóc, cóc cóc": to dần khi tới gần, lệch tai theo hướng gánh
    function knockNow() {
      const gain = Math.max(.08, 1 - Math.abs(x - DOOR) / 260), pan = Math.max(-1, Math.min(1, (x - DOOR) / 200));
      [[0, 690], [340, 780], [500, 780]].forEach(([ms, pitch]) => setTimeout(() => { if (mode === 'passing') A.play('knockAt', { pitch, pan, gain }); }, ms));
      cart.classList.add('knock'); setTimeout(() => cart.classList.remove('knock'), 600);
    }
    const clock = Clock(PASS_MS, p => {
      place(FROM + (TO - FROM) * p);
      const z = zone();
      if (z !== lastZone) { lastZone = z; status.textContent = ZONE_TEXT[z]; }
      const now = performance.now();
      if (now - knockT > 1300) { knockT = now; knockNow(); }
      if (p >= 1) gone();
    });
    // lúc ra cửa chờ, tiếng gõ là của trò chơi này: tạm im tiếng gõ nền của hẻm cho khỏi lẫn
    function hush(v) { if (A.hush) A.hush('hutieu', v); }
    function gone() {
      clock.stop(); mode = 'gone'; hush(false);
      status.textContent = 'Qua mất rồi. Gánh vòng sang hẻm khác, chờ vòng sau nha.';
      laneBtn.textContent = 'Chờ vòng sau';
    }
    function shout() {
      bubble.setAttribute('opacity', 1); clearTimeout(bubbleT); bubbleT = setTimeout(() => bubble.setAttribute('opacity', 0), 1400);
      const z = zone();
      if (z === 'cua') { arrive(); return; }
      hut++; lastZone = z;
      status.textContent = z === 'qua' ? 'Gánh đi qua rồi, chú không nghe. Lần sau nghe tiếng gõ tới cửa là gọi liền.' : 'Chú còn ở xa, chưa nghe. Chờ tiếng gõ tới gần hơn chút.';
    }
    function arrive() {
      clock.stop(); mode = 'stopped';
      status.textContent = hut ? 'Lần này chú nghe rồi, tấp vô cửa.' : 'Gọi đúng lúc! Chú tấp vô cửa liền.';
      laneBtn.hidden = true; panel.hidden = false;
      A.play('knockPattern');
      panel.querySelector('.chip').focus({ preventScroll: true });
    }
    laneBtn.addEventListener('click', () => {
      if (mode === 'passing') { shout(); return; }
      mode = 'passing'; lastZone = ''; knockT = -1e9; place(FROM); hush(true);
      laneBtn.textContent = '“Hủ tiếu ơi!”';
      clock.start(0);
    });

    function clearServe() { verdict.textContent = ''; verdict.className = 'verdict'; setKieu(kieuEl, ''); clearTimeout(cookT); serve.hidden = true; fresh.stop(); }
    $$('.chip', panel).forEach(c => c.addEventListener('click', () => {
      const g = c.dataset.g;
      if (g) $$(`.chip[data-g="${g}"]`, panel).forEach(o => o.setAttribute('aria-pressed', o === c));
      else c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') !== 'true');
      clearServe();
    }));
    $('#ht-call').addEventListener('click', () => {
      const on = k => panel.querySelector(`.chip[data-k="${k}"]`).getAttribute('aria-pressed') === 'true';
      const soiChip = panel.querySelector('.chip[data-g="soi"][aria-pressed="true"]');
      const soi = soiChip.textContent.toLowerCase(), kho = on('kho');
      const extras = ['gia', 'tep', 'he', 'tieu'].filter(on);
      const call = `“Cho một tô ${soi}${kho ? ' khô' : ''}${extras.length ? ', ' + extras.map(k => TEN_THEM[k]).join(', ') : ''} nha!”`;
      const c = cay('hutieu');
      let kieu, reply;
      // nước hay khô, có tóp mỡ hay không: kiểu nào chú cũng làm, chỉ gọi tên cho đúng
      if (kho) { kieu = soiChip.textContent + ' khô, chén nước lèo riêng'; reply = ' Khô thì chú trộn sẵn, chén nước lèo để riêng. Trộn đều rồi húp nước sau nha.'; }
      else if (on('tep')) { kieu = soiChip.textContent + ' nước, tóp mỡ: kiểu dân hẻm chính hiệu'; reply = ' Có tóp mỡ là đúng bài!'; }
      else { kieu = soiChip.textContent + ' nước thanh'; reply = ' Tô nước thanh, nước lèo trong. Lần sau thêm tóp mỡ thử, giòn lắm.'; }
      reply += c ? (c.v ? ' Ớt để bên cạnh, tự nêm nha.' : ' Chú không bỏ ớt đâu.') : '';
      verdict.textContent = call + reply; verdict.className = 'verdict ok';
      setKieu(kieuEl, kieu);
      So.set('hutieu', { soi, kho, extras, ok: true, kieu, hut });
      // chú chạy về gánh trụng sợi rồi bưng tô tới tận cửa
      fresh.stop(); clearTimeout(cookT);
      serve.hidden = false; serve.classList.add('cooking'); steam.style.opacity = '0';
      soup.style.display = kho ? 'none' : ''; chen.toggleAttribute('hidden', !kho); noodle.toggleAttribute('hidden', !kho);
      ['gia', 'tep', 'he', 'tieu'].forEach(k => { const t = $('#ht-t-' + k); if (t) t.toggleAttribute('hidden', !on(k)); });
      const sk = soiChip.dataset.k, trang = $('#ht-soi-trang'), vang = $('#ht-soi-vang');
      if (trang) trang.toggleAttribute('hidden', kho || sk === 'mi'); if (vang) vang.toggleAttribute('hidden', kho || sk === 'hutieu');
      serveCap.textContent = 'Chú chạy về gánh trụng sợi…';
      A.play('knockPattern');
      cookT = setTimeout(() => { serve.classList.remove('cooking'); serveCap.textContent = 'Tô tới tận cửa!'; A.play('ting'); fresh.start(); }, 2200);
    });
    $('#ht-reset').addEventListener('click', () => {
      clock.stop(); mode = 'idle'; hut = 0; place(FROM); clearServe(); hush(false);
      panel.hidden = true; laneBtn.hidden = false; laneBtn.textContent = 'Ra cửa chờ';
      status.textContent = 'Ngồi trong nhà, lắng nghe ngoài hẻm.';
    });
  })();

  /* ---------- quán 3a: pha nước mắm, đặt cạnh chén của cô ---------- */
  (function () {
    const ngot = $('#mix-ngot'), man = $('#mix-man'), chua = $('#mix-chua'), toi = $('#mix-toi');
    const liquid = $('#mix-liquid'), verdict = $('#mix-verdict'), kieuEl = $('#mix-kieu'), rows = $('#taste-rows');
    // chén của cô: ngọt dịu, mặn vừa, chua nhẹ, chút tỏi ớt
    const CO = { ngot: 7, man: 5, chua: 2, toi: 3 };
    const AXES = [['ngot', 'Ngọt'], ['man', 'Mặn'], ['chua', 'Chua'], ['toi', 'Tỏi ớt']];
    const R = {};
    AXES.forEach(([k, name]) => {
      const row = document.createElement('div'); row.className = 'taste-row'; row.setAttribute('role', 'img');
      row.innerHTML = `<span class="taste-name">${name}</span><span class="taste-track"><i class="taste-gap"></i><i class="dot co"></i><i class="dot you"></i></span><span class="taste-val"></span>`;
      rows.appendChild(row);
      R[k] = { row, name, gap: $('.taste-gap', row), co: $('.dot.co', row), you: $('.dot.you', row), val: $('.taste-val', row) };
    });
    function paintTaste(v) {
      AXES.forEach(([k]) => {
        const r = R[k], a = v[k], b = CO[k];
        r.you.style.left = (a * 10) + '%'; r.co.style.left = (b * 10) + '%';
        r.gap.style.left = (Math.min(a, b) * 10) + '%'; r.gap.style.width = (Math.abs(a - b) * 10) + '%';
        r.you.title = `Chén của bạn: ${a}`; r.co.title = `Chén của cô: ${b}`;
        r.val.textContent = `${a} / ${b}`;
        r.row.setAttribute('aria-label', `${r.name}: chén của bạn ${a}, chén của cô ${b}, trên thang 10`);
      });
    }
    let wasOk = false, touched = false;
    function update() {
      const g = +ngot.value, m = +man.value, c = +chua.value, t = +toi.value;
      [ngot, man, chua, toi].forEach(i => { i.nextElementSibling.value = i.value; i.nextElementSibling.textContent = i.value; });
      const total = g + m + c;
      liquid.style.height = Math.min(92, 20 + total * 3.2) + '%';
      const light = Math.round(30 + g * 4 - m * 2 + c * 2);
      liquid.style.background = `hsl(${30 + c * 2}, ${70 - c * 3}%, ${Math.max(22, Math.min(62, light))}%)`;
      liquid.classList.toggle('garlic', t > 0);
      paintTaste({ ngot: g, man: m, chua: c, toi: t });
      if (!touched) return;
      // sai thật: chén hỏng vị. Còn lại là gu, cô gọi tên kiểu
      let msg, ok = false, kieu = '';
      if (total === 0) msg = 'Chén còn trống trơn nè.';
      else if (m === 0) msg = 'Không có nước mắm thì thành nước đường rồi!';
      else if (g < m - 2) msg = 'Mặn chát rồi! Nước mắm cơm tấm phải có ngọt để chan lên cơm.';
      else if (g > m + 3) msg = 'Ngọt như chè luôn! Thêm chút nước mắm cho có vị.';
      else if (c > 5) msg = 'Chua quá, lấn mất vị sườn rồi. Chanh chỉ để dậy mùi thôi.';
      else if (c === 0) msg = 'Thiếu chút chua, nước mắm sẽ gắt.';
      else if (t > 7) msg = 'Tỏi ớt nhiều quá, cay xé lưỡi, mất cả vị nước mắm.';
      else {
        ok = true;
        const base = c >= 4 ? 'Chua thanh' : g > m + 1 ? 'Ngọt dịu kiểu Sài Gòn' : g < m - 1 ? 'Đậm đà, mặn mà' : 'Cân bằng';
        kieu = base + (t ? ', có tỏi ớt' : ', không cay');
        const diff = Math.abs(g - CO.ngot) + Math.abs(m - CO.man) + Math.abs(c - CO.chua) + Math.abs(t - CO.toi);
        msg = diff <= 2 ? 'Y chang chén của cô luôn! Chan từ từ nha.' : `Khác chén của cô mà vẫn chuẩn: ${lcFirst(base)}. Mỗi người một gu.`;
        const k = cay('comtam');
        if (!t && k && k.v) msg += ` Bên ${NOI[k.k]} con ăn cay mà, sao bỏ tỏi ớt? Thôi kiểu không cay cũng được.`;
      }
      verdict.textContent = msg; verdict.className = 'verdict ' + (ok ? 'ok' : 'hmm');
      setKieu(kieuEl, ok ? kieu : '');
      upsert('comtam', { ngot: g, man: m, chua: c, toiot: t, toi: t > 0, ok, kieu });
      if (ok && !wasOk) A.play('ting');
      wasOk = ok;
    }
    [ngot, man, chua, toi].forEach(i => i.addEventListener('input', () => { touched = true; update(); }));
    update();
  })();

  /* ---------- quán 3b: nướng sườn bằng tai: nghe xèo đổi sang lách tách thì lật ---------- */
  (function () {
    const box = $('#grill'), rib = $('#grill-rib'), smoke = $('#grill-smoke'), status = $('#grill-status');
    const go = $('#grill-go'), again = $('#grill-reset'), verdict = $('#grill-verdict');
    const bars = [$('#grill-bar-0'), $('#grill-bar-1')];
    const SIDE_MS = 6000;
    let side = -1, ps = [0, 0], state = 'idle', sizzle = null, lastMsg = '';
    const col = p => p < .55 ? mixHex('#e7a08f', '#b5652e', p / .55) : p < .9 ? mixHex('#b5652e', '#7a3a14', (p - .55) / .35) : mixHex('#7a3a14', '#20130c', (p - .9) / .1);
    const STATUS = p => p < .3 ? 'Xèo xèo… mặt dưới còn sống.' : p < .55 ? 'Mỡ bắt đầu chảy, thơm rồi. Chờ chút nữa.' : p < .8 ? 'Lách tách! Lật được rồi.' : p < 1 ? 'Mép bắt đầu cháy cạnh, lật liền!' : 'Khét rồi!';
    function paint() {
      bars[0].style.width = (ps[0] * 100) + '%'; bars[1].style.width = (ps[1] * 100) + '%';
      // thấy được mặt đang ngửa lên; mép sém theo mặt đang úp xuống than
      const up = side === 1 || state === 'done' ? ps[0] : ps[1], down = side >= 0 ? ps[side] : 0;
      rib.style.fill = col(up); rib.style.stroke = col(Math.max(up, down));
      const marks = $('#grill-marks'); if (marks) marks.style.opacity = Math.min(1, up * 1.6).toFixed(2);
      smoke.style.opacity = state === 'cooking' ? (.15 + down * .85).toFixed(2) : '0';
    }
    const clock = Clock(SIDE_MS, p => {
      ps[side] = p; paint();
      sizzle && sizzle.level(Math.min(1, p * 1.15));
      const m = STATUS(p);
      if (m !== lastMsg) { lastMsg = m; status.textContent = m; }
      if (p >= 1) burn();
    });
    function startSide(i) { side = i; lastMsg = ''; state = 'cooking'; clock.start(0); }
    function stopSound() { if (sizzle) { sizzle.stop(); sizzle = null; } }
    function burn() {
      clock.stop(); stopSound(); state = 'burnt'; paint();
      go.disabled = true;
      verdict.textContent = 'Khét rồi! Mặt này đen thui, bỏ thôi. Nướng miếng khác nha.'; verdict.className = 'verdict hmm';
      upsert('comtam', { suon: 'khet' });
    }
    function finish() {
      stopSound(); state = 'done'; side = 1; paint();
      const canh = ps.some(p => p >= .8);
      go.disabled = true; go.textContent = 'Đã gắp ra dĩa';
      status.textContent = 'Sườn ra dĩa rồi.';
      verdict.textContent = canh ? 'Sườn cháy cạnh, thơm mùi than: kiểu dân ghiền khói. Chuẩn!' : 'Sườn vàng đều, thịt mềm, không sém: kiểu ăn êm. Cũng chuẩn!';
      verdict.className = 'verdict ok';
      A.play('ting');
      upsert('comtam', { suon: canh ? 'canh' : 'vua' });
      document.dispatchEvent(new CustomEvent('suon-chin', { detail: { color: col(Math.max(...ps)) } }));
    }
    go.addEventListener('click', () => {
      if (state === 'idle') {
        verdict.textContent = ''; verdict.className = 'verdict';
        sizzle = loopSound('grill'); A.play('sizzle', .5);
        startSide(0); go.textContent = 'Lật mặt'; again.hidden = false; box.classList.add('on');
        return;
      }
      if (state !== 'cooking') return;
      if (ps[side] < .55) {
        lastMsg = status.textContent = side === 0 ? 'Mặt dưới còn tái, chưa lật được. Nghe thêm chút.' : 'Mặt này còn tái, nướng thêm chút.';
        return;
      }
      ps[side] = clock.stop() || ps[side];
      if (side === 0) { A.play('sizzle', .6); startSide(1); go.textContent = 'Gắp ra dĩa'; return; }
      box.classList.remove('on'); finish();
    });
    again.addEventListener('click', () => {
      clock.stop(); stopSound();
      side = -1; ps = [0, 0]; state = 'idle'; lastMsg = '';
      go.disabled = false; go.textContent = 'Đặt sườn lên vỉ'; again.hidden = true; box.classList.remove('on');
      status.textContent = 'Than đã hồng.'; verdict.textContent = ''; verdict.className = 'verdict';
      paint();
    });
    paint();
  })();

  /* ---------- quán 3c: dọn dĩa theo gu, chan nước mắm từng muỗng ---------- */
  (function () {
    const chips = $$('#plate .chip'), verdict = $('#plate-verdict'), kieuEl = $('#plate-kieu');
    const spoon = $('#plate-spoon'), dump = $('#plate-dump'), sauce = $('#plate-sauce'), suonPath = $('#plate-suon');
    const SPOTS = [[118, 92], [150, 102], [98, 106], [170, 90], [134, 112]];
    let chan = 0, dumped = false;
    const on = k => chips.find(c => c.dataset.k === k).getAttribute('aria-pressed') === 'true';
    // phần tử SVG không có .hidden như HTML, phải đặt thẳng thuộc tính
    function render() { $$('#plate .pi').forEach(g => g.toggleAttribute('hidden', !on(g.dataset.item))); }
    function plateName() {
      const s = on('suon'), b = on('bi'), c = on('cha'), t = on('trung');
      if (!s && !b && !c && !t) return '';
      if (s && b && c) return t ? 'Sườn bì chả trứng, dĩa đặc biệt' : 'Sườn bì chả, đủ bộ';
      if (s && !b && !c) return t ? 'Sườn trứng' : 'Sườn không, ăn đúng vị than';
      const rest = [b && 'bì', c && 'chả', t && 'trứng'].filter(Boolean).join(' ');
      return s ? 'Sườn ' + rest : rest[0].toUpperCase() + rest.slice(1) + ', không sườn';
    }
    function blob(cx, cy, rx, ry) {
      const e = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      e.setAttribute('cx', cx); e.setAttribute('cy', cy); e.setAttribute('rx', rx); e.setAttribute('ry', ry);
      sauce.appendChild(e);
    }
    // chưa có món hay chưa pha xong nước mắm thì chưa chan được
    function ready() {
      if (!plateName()) { say('Dĩa còn trống. Chọn sườn, bì, chả hay trứng trước đã.', false); return false; }
      const r = So.get('comtam');
      if (!r || !r.ok) { say('Pha chén nước mắm ở trên cho chuẩn đã, rồi mới chan.', false); return false; }
      return true;
    }
    function say(msg, ok) { verdict.textContent = msg; verdict.className = 'verdict ' + (ok ? 'ok' : 'hmm'); }
    function items() { return chips.filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.dataset.k); }
    chips.forEach(c => c.addEventListener('click', () => {
      c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') !== 'true');
      render();
      if (!dumped) { verdict.textContent = ''; verdict.className = 'verdict'; setKieu(kieuEl, ''); }
    }));
    spoon.addEventListener('click', () => {
      if (dumped || !ready()) return;
      const name = plateName(), r = So.get('comtam');
      const [cx, cy] = SPOTS[chan % SPOTS.length];
      chan++; blob(cx, cy, 15, 6);
      A.play('pour', .5);
      if (chan === 1) say('Một muỗng, cơm vừa thấm.', true);
      else if (chan === 2) say('Thêm muỗng nữa cho đậm.', true);
      else if (chan === 3) {
        const suon = { canh: ', sườn cháy cạnh thơm khói', vua: ', sườn vàng đều' }[r.suon] || '';
        let msg = `Chuẩn kiểu của con: ${lcFirst(name.split(',')[0])}${suon}, nước mắm ${lcFirst(r.kieu.split(', ')[0])}. Phần còn lại để chấm, muỗng cuối mới ngon.`;
        if (!on('mo')) msg += ' Xin thêm muỗng mỡ hành nha, miễn phí đó.';
        if (!on('dochua')) msg += ' Thêm chút đồ chua cho đỡ ngấy.';
        say(msg, true); setKieu(kieuEl, name); A.play('ting');
      }
      else say('Từ từ thôi, chan nhiều quá cơm nhão đó. Để dành chấm.', false);
      upsert('comtam', { dia: items(), diaTen: name, chan });
    });
    dump.addEventListener('click', () => {
      if (dumped || !ready()) return;
      dumped = true; spoon.disabled = dump.disabled = true;
      blob(140, 100, 62, 22);
      A.play('pour', 1.4);
      say('Ối, đổ hết một lần là cơm nhão rồi! Chan từ từ từng muỗng, muỗng cuối mới ngon.', false);
      setKieu(kieuEl, '');
      upsert('comtam', { dia: items(), diaTen: plateName(), chan: 'het' });
    });
    $('#plate-reset').addEventListener('click', () => {
      chips.forEach(c => c.setAttribute('aria-pressed', 'false'));
      chan = 0; dumped = false; spoon.disabled = dump.disabled = false; sauce.innerHTML = '';
      verdict.textContent = ''; verdict.className = 'verdict'; setKieu(kieuEl, ''); render();
    });
    // sườn vừa gắp từ vỉ than ra thì đặt lên dĩa luôn
    document.addEventListener('suon-chin', e => {
      suonPath.style.fill = e.detail.color;
      chips.find(c => c.dataset.k === 'suon').setAttribute('aria-pressed', 'true');
      render();
    });
    render();
  })();

  /* ---------- quán 4: gọi đúng tên món, pha phin, rồi kéo ghế ngồi ---------- */
  (function () {
    const box = $('#phin'), steps = $$('.step', box), bar = $('#drip-bar'), verdict = $('#phin-verdict'), kieuEl = $('#cp-kieu');
    const coffee = $('.phin-coffee', box), milk = $('.phin-milk', box), ice = $('.phin-ice', box);
    const monChips = $$('[data-mon]', box), spoon = $('#cp-spoon'), spoonName = $('#cp-spoon-name'), sitBtn = $('#cp-sit-btn');
    const DRIP_MS = 9000;
    let mon = 'sua', drip = 0, dripT = null, early = false, started = false, touched = false;
    let milkH = 0, coffeeH = 0, mixCol = '#9c6a3c', icedCol = '#b07c48';
    const n = () => +spoon.value;
    function setLiquid(h, color) { coffee.setAttribute('height', h); coffee.setAttribute('y', 212 - h); if (color) coffee.setAttribute('fill', color); }
    function say(msg, ok) { verdict.textContent = msg; verdict.className = 'verdict ' + (ok ? 'ok' : 'hmm'); }
    function done(i) { steps[i].classList.add('done'); steps[i].disabled = true; }
    // ly trước khi rót: lớp sữa đặc dưới đáy dày theo số muỗng (đen đá thì không có)
    function paintCup() {
      milkH = mon === 'den' ? 0 : mon === 'bacxiu' ? 9 * n() : 5 * n();
      milk.setAttribute('height', milkH); milk.setAttribute('y', 212 - milkH);
      const k = n() / 4;
      mixCol = mon === 'den' ? '#2a170c' : mon === 'bacxiu' ? mixHex('#b9875a', '#dcc29a', k) : mixHex('#6b4322', '#b9875a', k);
      icedCol = mon === 'den' ? '#3a2214' : mixHex(mixCol, '#e9dcc6', .15);
    }
    function renderMenu() {
      monChips.forEach(c => c.setAttribute('aria-pressed', c.dataset.mon === mon));
      const den = mon === 'den';
      spoon.min = den ? 0 : 1;
      if (n() < +spoon.min) spoon.value = spoon.min;
      spoon.nextElementSibling.value = spoon.nextElementSibling.textContent = spoon.value;
      spoonName.textContent = den ? 'Muỗng đường' : 'Muỗng sữa';
      steps[2].textContent = den ? (n() ? 'Khuấy với đường' : 'Khuấy đều') : 'Khuấy với sữa đặc';
      paintCup();
    }
    monChips.forEach(c => c.addEventListener('click', () => { if (started) return; touched = true; mon = c.dataset.mon; renderMenu(); }));
    spoon.addEventListener('input', () => { touched = true; renderMenu(); });
    // khách hảo ngọt bên cơm tấm thì cô để sẵn ba muỗng; ăn đậm thì một muỗng
    So.on(() => { if (touched || started) return; const s = ngot(); spoon.value = s > 0 ? 3 : s < 0 ? 1 : 2; renderMenu(); });
    function kieuCaPhe() {
      if (mon === 'den') return n() === 0 ? 'Đen không đường, dân ghiền thứ thiệt' : n() <= 2 ? 'Đen đá ít đường' : 'Đen đá ngọt, uống lấy sức';
      if (mon === 'bacxiu') return 'Bạc xỉu, kiểu uống nhẹ cho người mới tập';
      return n() <= 2 ? 'Sữa đá ít ngọt, kiểu dân văn phòng' : 'Sữa đá ngọt đậm, kiểu chú xe ôm';
    }

    steps[0].addEventListener('click', () => {
      started = true; monChips.forEach(c => { c.disabled = true; }); spoon.disabled = true;
      A.play('pour'); done(0);
      box.classList.add('dripping'); say('Phin đang nhỏ giọt…', true);
      steps[2].disabled = false;
      const full = mon === 'bacxiu' ? 18 : 34;
      const t0 = performance.now(); let lastDrop = 0;
      clearInterval(dripT);
      dripT = setInterval(() => {
        const p = Math.min(1, (performance.now() - t0) / DRIP_MS);
        drip = p; bar.style.width = (p * 100) + '%';
        coffeeH = Math.round(p * full);
        coffee.setAttribute('height', coffeeH); coffee.setAttribute('y', 212 - milkH - coffeeH);
        if (performance.now() - lastDrop > 900 && p < 1) { lastDrop = performance.now(); A.play('drip'); }
        if (p >= 1) {
          clearInterval(dripT); box.classList.remove('dripping'); done(1);
          say(mon === 'den' ? 'Phin nhỏ hết rồi. Giờ khuấy đều.' : 'Phin nhỏ hết rồi. Giờ khuấy với sữa đặc.', true);
        }
      }, 120);
    });
    steps[1].addEventListener('click', () => say('Cứ để phin tự nhỏ, chờ thôi.', true));
    steps[2].addEventListener('click', () => {
      if (drip < 1) { early = true; say('Khuấy khi phin còn nhỏ giọt thì cà phê lạt lắm. Chờ thêm chút nha.', false); return; }
      A.play('stir'); done(2);
      milk.setAttribute('height', 0); setLiquid(milkH + coffeeH, mixCol);
      steps[3].disabled = false;
      say(mon === 'den' ? 'Đen bóng, thơm lừng. Đổ vào ly đá thôi.' : 'Màu nâu sữa đẹp rồi. Đổ vào ly đá thôi.', true);
    });
    steps[3].addEventListener('click', () => {
      A.play('ice'); done(3); box.classList.add('iced');
      setLiquid(Math.min(78, milkH + coffeeH + 28), icedCol);
      const kieu = kieuCaPhe();
      say((mon === 'nau' ? 'Nâu đá hả? Ở đây kêu là sữa đá nghe con. Mà cô hiểu, chuẩn luôn!' : 'Chuẩn!') + ' Kéo ghế ra, ngồi quay ra đường mà uống.', true);
      setKieu(kieuEl, kieu);
      setTimeout(() => A.play('ting'), 700);
      So.set('caphe', { mon, muong: n(), early, ok: true, kieu });
      sitBtn.hidden = false; sitBtn.textContent = 'Kéo ghế ngồi';
    });

    // ngồi vỉa hè: ngược với hai quán trên, ở đây không ai giục, ngồi tới tan đá vẫn là đúng điệu
    const sit = $('#cp-sit'), sitTime = $('#sit-time'), traCount = $('#sit-tra-count'), sitVerdict = $('#sit-verdict');
    const sitCoffee = $('#sit-coffee'), sitTea = $('#sit-tea');
    let sitT0 = 0, sitTimer = null, tra = 0;
    const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const secs = () => Math.floor((performance.now() - sitT0) / 1000);
    const fresh = Fresh($('#cp-fresh'), 60000, [[.5, 'Đá còn nhiều'], [0, 'Đá đang tan'], [-1, 'Đá tan hết']], p => {
      sitVerdict.textContent = p > .5 ? 'Ngon! Cứ ngồi từ từ, cà phê vỉa hè không ai giục.' : p > 0 ? 'Đá tan bớt, cà phê dịu lại. Ở đây ngồi lâu mới đúng điệu.' : 'Ngồi tới tan hết đá luôn, vậy mới đúng điệu cà phê vỉa hè. Rót thêm ly trà đá nha.';
      sitVerdict.className = 'verdict ok';
      A.play('ice');
      So.patch('caphe', { ngoi: p === 0 });
    }, p => {
      if (!box.classList.contains('iced')) return;
      const c = mixHex(icedCol, mon === 'den' ? '#6a4a33' : '#d8c09c', 1 - p);
      coffee.setAttribute('fill', c); sitCoffee.style.fill = c;
      ice.style.opacity = (.25 + .75 * p).toFixed(2);
    });
    function leave(silent) {
      clearInterval(sitTimer); sitTimer = null; fresh.stop();
      if (sit.hidden) return;
      sit.hidden = true;
      if (silent) return;
      const s = secs();
      So.patch('caphe', { ngoiGiay: s });
      say(`Ngồi được ${fmt(s)}${tra ? `, uống thêm ${tra} ly trà đá` : ''}. Lần sau ghé nữa nha!`, true);
      sitBtn.hidden = false; sitBtn.textContent = 'Ngồi thêm';
    }
    sitBtn.addEventListener('click', () => {
      sit.hidden = false; sitBtn.hidden = true;
      sitT0 = performance.now(); tra = 0; traCount.textContent = ''; sitVerdict.textContent = ''; sitVerdict.className = 'verdict';
      sitCoffee.style.fill = icedCol;
      clearInterval(sitTimer); sitTimer = setInterval(() => { sitTime.textContent = fmt(secs()); }, 250); sitTime.textContent = '0:00';
      fresh.start();
      A.play('moto', .06);
      sit.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    });
    $('#sit-tea-btn').addEventListener('click', () => {
      tra++;
      A.play('pour', .8); setTimeout(() => A.play('ice'), 600);
      traCount.textContent = ` · ${tra} ly trà đá`;
      sitTea.classList.remove('refill'); void sitTea.getBoundingClientRect(); sitTea.classList.add('refill');
      sitVerdict.textContent = tra === 1 ? 'Trà đá miễn phí, uống bao nhiêu cũng được, khỏi hỏi.' : `Ly trà đá thứ ${tra}, vẫn miễn phí.`;
      sitVerdict.className = 'verdict ok';
      So.patch('caphe', { tra });
    });
    $('#sit-leave').addEventListener('click', () => leave(false));

    $('#phin-reset').addEventListener('click', () => {
      leave(true); ice.style.opacity = '';
      clearInterval(dripT); drip = 0; early = false; started = false; bar.style.width = '0';
      box.classList.remove('dripping', 'iced');
      monChips.forEach(c => { c.disabled = false; }); spoon.disabled = false;
      milk.setAttribute('fill', '#f3e6c8'); setLiquid(0, '#3b2314');
      steps.forEach((s, i) => { s.classList.remove('done'); s.disabled = i !== 0; });
      verdict.textContent = ''; verdict.className = 'verdict'; setKieu(kieuEl, ''); sitBtn.hidden = true;
      renderMenu();
    });
    renderMenu();
  })();

  /* ---------- thước phim: animatic theo storyboard ---------- */
  const SHOTS = [
    { title: 'Đầu hẻm nắng lên', size: 'Toàn cảnh', photo: 'assets/anh/hem-dem.jpg', snd: 'chim', act: 'Đầu hẻm lúc sáng sớm. Nắng xiên qua dây điện, dây đèn đêm qua đã tắt, chim sẻ đậu trên dây.', sound: 'Chim sẻ, nền phố, xe máy xa.', line: 'Sài Gòn buổi sáng, hẻm nào cũng có một quán quen.', art: 'hem' },
    { title: 'Xe bánh mì kính', size: 'Trung cảnh', photo: 'assets/anh/banh-mi-xe.jpg', snd: 'crunch', act: 'Xe bánh mì kính. Tay người bán nướng lại ổ bánh trên lò nhỏ.', sound: 'Than tí tách, tiếng vỏ bánh giòn.', line: 'Ổ bánh phải nướng lại, cho vỏ giòn lên.', art: 'xe' },
    { title: 'Kẹp một ổ', size: 'Đặc tả', photo: 'assets/anh/banh-mi.jpg', snd: 'crunch', act: 'Dao rạch ổ bánh, quết pate, bơ; xếp đồ chua, ngò.', sound: 'Tiếng dao, tiếng rắc vỏ bánh.', line: 'Pate một mặt, bơ một mặt, đồ chua cho đủ vị.', art: 'banhmi' },
    { title: 'Tiếng gõ trong hẻm', size: 'Trung cảnh', photo: 'assets/anh/hu-tieu-go.jpg', snd: 'knockPattern', act: 'Người bán hủ tiếu gõ đi vào hẻm, gõ hai thanh tre.', sound: 'Tiếng gõ “cóc, cóc cóc” vang trong hẻm.', line: 'Có món tự tìm tới mình, bằng tiếng gõ.', art: 'ganh' },
    { title: 'Tô hủ tiếu', size: 'Cận cảnh', photo: 'assets/anh/hu-tieu-to.jpg', snd: 'pour', act: 'Chan nước lèo vào tô, hơi nước bốc lên; thêm giá, tóp mỡ.', sound: 'Tiếng chan nước, muỗng chạm tô.', line: 'Nước lèo trong, thêm giá, thêm tóp mỡ.', art: 'to' },
    { title: 'Than hồng', size: 'Đặc tả', photo: 'assets/anh/com-tam-than.jpg', snd: 'sizzle', act: 'Miếng sườn trên vỉ than hồng, quạt cho khói bốc.', sound: 'Than xèo xèo, quạt nan phành phạch.', line: 'Sườn nướng than, khói cũng là một phần của vị.', art: 'than' },
    { title: 'Dĩa cơm tấm', size: 'Trung cảnh', photo: 'assets/anh/com-tam.jpg', snd: 'ting', act: 'Dĩa cơm tấm sườn bì chả, rưới mỡ hành, chan nước mắm.', sound: 'Muỗng nĩa chạm dĩa.', line: 'Chan nước mắm từ từ. Ngọt dịu mới chuẩn.', art: 'dia' },
    { title: 'Giọt phin', size: 'Đặc tả', photo: 'assets/anh/ca-phe-phin.jpg', snd: 'drip', act: 'Phin nhỏ từng giọt xuống lớp sữa đặc.', sound: 'Tiếng giọt cà phê, kim đồng hồ.', line: 'Chờ phin. Chậm lại một nhịp.', art: 'phin' },
    { title: 'Ghế quay ra đường', size: 'Toàn cảnh', photo: 'assets/anh/ca-phe-ghe.jpg', snd: 'ice', act: 'Khuấy sữa, đổ vào ly đá. Hàng ghế nhựa quay ra đường, xe chạy ngang.', sound: 'Đá chạm ly, xe máy chạy qua.', line: 'Ngồi quay ra đường, nhìn phố đi qua.', art: 'ghe' },
    { title: 'Nắng lên cao', size: 'Toàn cảnh', photo: 'assets/anh/hem-khuya.jpg', snd: 'moto', act: 'Nắng lên cao, quán dọn ghế, người đi làm đổ ra đầu hẻm. Hiện tên phim.', sound: 'Xe máy đông dần, chim sẻ.', line: 'Chuẩn vị không nằm trong công thức. Nó nằm trong hẻm.', art: 'hem' }
  ];
  const SHOT_LEN = 9, TOTAL = SHOTS.length * SHOT_LEN;
  const ART = {
    hem: '<path d="M20 150h360M60 150V60l40-20v110M300 150V50l40 20v80" stroke-width="3"/><path d="M60 52C140 90 240 90 340 46" stroke-width="2"/><circle cx="110" cy="70" r="6"/><circle cx="160" cy="78" r="6"/><circle cx="210" cy="80" r="6"/><circle cx="260" cy="74" r="6"/><circle cx="305" cy="62" r="6"/>',
    xe: '<rect x="90" y="40" width="220" height="80" stroke-width="3"/><path d="M90 120h220M140 40v80M200 40v80M260 40v80M120 150a14 14 0 1 0 1 0M280 150a14 14 0 1 0 1 0" stroke-width="3"/>',
    banhmi: '<path d="M60 110c14-44 270-64 290-22 8 18-10 38-40 40L100 140c-30 2-50-12-40-30z" stroke-width="3"/><path d="M80 116c80-10 170-22 260-30" stroke-width="2" stroke-dasharray="8 7"/>',
    ganh: '<path d="M90 150h220M130 150V96h140v54M120 96h160" stroke-width="3"/><path d="M160 80l80-30M168 72l80-30" stroke-width="5" stroke-linecap="round"/>',
    to: '<path d="M80 90h240c0 46-50 70-120 70S80 136 80 90z" stroke-width="3"/><path d="M160 70c0-16 16-16 16-34M210 70c0-16 16-16 16-34" stroke-width="3" stroke-linecap="round"/>',
    than: '<path d="M70 130h260M80 112h240M90 148h220" stroke-width="3" stroke-linecap="round"/><path d="M140 90c0-16 14-16 14-34M200 90c0-16 14-16 14-34M260 90c0-16 14-16 14-34" stroke-width="3" stroke-linecap="round"/>',
    dia: '<ellipse cx="200" cy="110" rx="150" ry="56" stroke-width="3"/><path d="M120 100c40-26 90-26 120 0" stroke-width="3"/><circle cx="270" cy="114" r="22" stroke-width="3"/>',
    phin: '<path d="M160 30h80l-8 54h-64zM144 88h112M168 96l8 74h48l8-74" stroke-width="3"/><circle cx="200" cy="104" r="4"/>',
    ghe: '<path d="M60 90h70v18H60zM66 108l-6 46M124 108l6 46M165 90h70v18h-70zM171 108l-6 46M229 108l6 46M270 90h70v18h-70zM276 108l-6 46M334 108l6 46" stroke-width="3" stroke-linejoin="round"/>'
  };
  (function film() {
    const video = $('#film-video'), ani = $('#animatic');
    const shotWrap = $('#ani-shot'), cap = $('#ani-cap'), noEl = $('#ani-no'), sizeEl = $('#ani-size'), timeEl = $('#ani-time');
    const playBtn = $('#ani-play'), prog = $('#ani-progress'), fillEl = $('#ani-fill'), ccBtn = $('#ani-cc'), ticks = $('#ani-ticks');
    const fmt = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    $('#transcript-list').innerHTML = SHOTS.map((s, i) => `<li><b>${fmt(i * SHOT_LEN)}</b> ${s.line}</li>`).join('');

    // có file phim thì dùng phim; bản lời dẫn chỉ khớp animatic nên ẩn đi
    const useFilm = () => { video.hidden = false; ani.hidden = true; $('.transcript').hidden = true; stop(); };
    video.addEventListener('loadedmetadata', useFilm);
    if (video.readyState >= 1) useFilm(); // phim tải xong trước khi file này chạy
    // phim có nhạc riêng: tắt nhạc nền của hẻm khi phim chạy
    video.addEventListener('play', () => A.duck('mute'));
    video.addEventListener('pause', () => A.duck(false));

    SHOTS.forEach((s, i) => {
      const d = document.createElement('div');
      d.innerHTML = `<div class="ani-card"><svg viewBox="0 0 400 190" fill="none" stroke="currentColor" aria-hidden="true">${ART[s.art]}</svg><div><h3>${s.title}</h3><p><b>Hình:</b> ${s.act}</p><p><b>Âm thanh:</b> ${s.sound}</p><p><b>Ảnh/clip cần quay:</b> <code>${s.photo.replace('assets/', '')}</code></p></div></div>`;
      loadPhoto(s.photo, img => {
        img.alt = '';
        d.innerHTML = ''; d.appendChild(img);
      });
      shotWrap.appendChild(d);
      const t = document.createElement('li'); t.style.left = (i * SHOT_LEN / TOTAL * 100) + '%'; ticks.appendChild(t);
    });
    const shotEls = Array.from(shotWrap.children);

    let t = 0, playing = false, raf = 0, last = 0, cur = -1, cc = true;
    function show(i, fromPlay) {
      if (i === cur) return;
      cur = i;
      shotEls.forEach((d, k) => d.classList.toggle('on', k === i));
      const s = SHOTS[i];
      noEl.textContent = 'Cảnh ' + String(i + 1).padStart(2, '0'); sizeEl.textContent = s.size;
      cap.textContent = s.line;
      if (fromPlay) A.play(s.snd);
    }
    function render() {
      fillEl.style.width = (t / TOTAL * 100) + '%';
      timeEl.textContent = fmt(t);
      prog.setAttribute('aria-valuenow', Math.round(t)); prog.setAttribute('aria-valuetext', `${Math.round(t)} giây, cảnh ${cur + 1}`);
    }
    function tick(now) {
      t += (now - last) / 1000; last = now;
      if (t >= TOTAL) { t = TOTAL; render(); stop(); return; }
      show(Math.floor(t / SHOT_LEN), true); render();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (t >= TOTAL) { t = 0; cur = -1; }
      playing = true; A.duck(true);
      playBtn.querySelector('use').setAttribute('href', '#i-pause'); playBtn.setAttribute('aria-label', 'Tạm dừng animatic');
      cur = -1; show(Math.floor(t / SHOT_LEN), true);
      last = performance.now(); raf = requestAnimationFrame(tick);
    }
    function stop() {
      playing = false; cancelAnimationFrame(raf); A.duck(false);
      playBtn.querySelector('use').setAttribute('href', '#i-play'); playBtn.setAttribute('aria-label', 'Phát animatic');
    }
    function seek(s) { t = Math.max(0, Math.min(TOTAL - .01, s)); const i = Math.floor(t / SHOT_LEN); cur = -1; show(i, playing); render(); }
    playBtn.addEventListener('click', () => playing ? stop() : play());
    $('#ani-prev').addEventListener('click', () => seek((Math.max(0, cur - 1)) * SHOT_LEN));
    $('#ani-next').addEventListener('click', () => seek(Math.min(SHOTS.length - 1, cur + 1) * SHOT_LEN));
    prog.addEventListener('click', e => { const r = prog.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * TOTAL); });
    prog.addEventListener('keydown', e => {
      const map = { ArrowRight: 5, ArrowLeft: -5, PageUp: SHOT_LEN, PageDown: -SHOT_LEN };
      if (e.key in map) { e.preventDefault(); seek(t + map[e.key]); }
      if (e.key === 'Home') { e.preventDefault(); seek(0); }
      if (e.key === 'End') { e.preventDefault(); seek(TOTAL - SHOT_LEN); }
    });
    ccBtn.addEventListener('click', () => { cc = !cc; ccBtn.setAttribute('aria-pressed', cc); cap.classList.toggle('off', !cc); });
    show(0, false); render();
  })();

  /* ---------- biển quán của bạn ---------- */
  (function () {
    const cv = $('#sign-canvas'), g = cv.getContext('2d'), form = $('#sign-form');
    const W = cv.width, H = cv.height;
    const name = $('#sf-name'), line = $('#sf-line');
    const MAT = {
      tin: { bg: '#d8322a', fg: '#ffffff', font: 'Anton', border: '#f4e9e0' },
      tarp: { bg: '#1f57b8', fg: '#ffffff', font: 'Protest Revolution', border: 'rgba(255,255,255,.5)' },
      carton: { bg: '#c9a46e', fg: '#17140f', font: 'Sriracha', border: null },
      glass: { bg: '#dcebf2', fg: '#e1251b', font: 'Anton', border: '#c9d1d8', stroke: '#ffd400' }
    };
    function val(n) { return form.querySelector(`input[name="${n}"]:checked`).value; }
    function fit(text, font, max, size) { do { g.font = `${size}px "${font}"`; size -= 4; } while (g.measureText(text).width > max && size > 20); return size + 4; }
    function wrap(text, max) {
      const words = text.split(' '), lines = []; let cur = '';
      words.forEach(w => { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > max && cur) { lines.push(cur); cur = w; } else cur = t; });
      if (cur) lines.push(cur); return lines.slice(0, 3);
    }
    // bóng đèn buổi sáng: đã tắt, nắng lóe trên thủy tinh
    function bulb(x, y) {
      const halo = g.createRadialGradient(x, y + 24, 2, x, y + 24, 60);
      halo.addColorStop(0, 'rgba(255,240,186,.7)'); halo.addColorStop(1, 'rgba(255,226,140,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(x, y + 24, 60, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3e4a45'; g.fillRect(x - 7, y, 14, 10);
      const b = g.createRadialGradient(x - 5, y + 18, 1, x, y + 24, 16);
      b.addColorStop(0, '#ffffff'); b.addColorStop(.3, '#fff4cf'); b.addColorStop(.7, 'rgba(255,212,104,.85)'); b.addColorStop(1, 'rgba(190,140,40,.8)');
      g.fillStyle = b; g.beginPath(); g.arc(x, y + 24, 15, 0, Math.PI * 2); g.fill();
    }
    // chim sẻ nhỏ đậu trên dây
    function chim(x, y, k) {
      g.save(); g.translate(x, y); g.scale(k * 1.9, 1.9); g.translate(-13, -19);
      const P = (d, c) => { g.fillStyle = c; g.fill(new Path2D(d)); };
      P('M1.5 8.6 8.4 10.4 7.4 13z', '#5b3d26');
      g.fillStyle = '#8b5e3c'; g.beginPath(); g.ellipse(12, 11.2, 7, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#eadcc4'; g.beginPath(); g.ellipse(13.6, 13.2, 5, 2.9, 0, 0, 7); g.fill();
      P('M7.4 9.6q4.6-2.3 7.8 1-4.2 2-7.8-1z', '#6b4529');
      g.fillStyle = '#8b5e3c'; g.beginPath(); g.arc(18.6, 7.6, 3.6, 0, 7); g.fill();
      P('M15.3 6.3q3.2-3.4 6.6 0-3.3-1.2-6.6 0z', '#5b3d26');
      g.fillStyle = '#f1e6d2'; g.beginPath(); g.arc(19.1, 8.8, 1.4, 0, 7); g.fill();
      g.fillStyle = '#13241e'; g.beginPath(); g.arc(19.7, 7, .75, 0, 7); g.fill();
      P('M21.9 7.5l2.8.8-2.8.8z', '#3a2a1a');
      g.strokeStyle = '#3a2a1a'; g.lineWidth = 1.1; g.lineCap = 'round'; g.stroke(new Path2D('M11.8 15.6l-.5 3.6M14.6 15.6l.5 3.6'));
      g.restore();
    }
    function draw() {
      const m = MAT[val('mat')], dish = val('dish');
      const shop = (name.value.trim() || 'Quán Cô Lan');
      const call = (line.value.trim() || 'Ổ thập cẩm, đủ hết, ít ớt nha!');
      // nền: tường vôi xanh buổi sáng, một mảng nắng xiên, bóng song cửa in mờ
      g.fillStyle = '#cfe6da'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(19,60,45,${Math.random() * .05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
      const sun = g.createRadialGradient(W * .82, -60, 20, W * .82, -60, 820);
      sun.addColorStop(0, 'rgba(255,240,180,.95)'); sun.addColorStop(.45, 'rgba(255,226,140,.35)'); sun.addColorStop(1, 'rgba(255,226,140,0)');
      g.fillStyle = sun; g.fillRect(0, 0, W, H);
      g.save(); g.globalAlpha = .07; g.strokeStyle = '#123a2c'; g.lineWidth = 10; g.translate(60, H - 420); g.transform(1, 0, -.45, 1, 0, 0);
      for (let x = 0; x <= 360; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 380); g.stroke(); }
      for (let y = 0; y <= 380; y += 95) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y); g.stroke(); }
      g.restore();
      // dây đèn
      const wy = x => { const tt = x / W; return (1 - tt) * (1 - tt) * 110 + 2 * (1 - tt) * tt * 250 + tt * tt * 110; };
      g.strokeStyle = '#2b3a35'; g.lineWidth = 3; g.beginPath(); g.moveTo(-10, 110); g.quadraticCurveTo(W / 2, 250, W + 10, 110); g.stroke();
      for (let i = 0; i < 7; i++) { const x = 90 + i * 150; bulb(x, wy(x) - 2); }
      chim(165, wy(165), 1); chim(840, wy(840), -1);
      // biển
      const sx = 110, sy = 330, sw = W - 220, sh = 520;
      g.strokeStyle = '#3d4a44'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(sx + 120, sy); g.lineTo(sx + 160, 200); g.moveTo(sx + sw - 120, sy); g.lineTo(sx + sw - 160, 200); g.stroke();
      g.save(); g.translate(W / 2, sy + sh / 2); g.rotate(-.015); g.translate(-W / 2, -(sy + sh / 2));
      // bóng biển đổ xuống tường theo nắng sớm
      g.shadowColor = 'rgba(18,46,36,.32)'; g.shadowBlur = 40; g.shadowOffsetX = 22; g.shadowOffsetY = 30;
      g.fillStyle = m.bg; g.fillRect(sx, sy, sw, sh);
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
      if (val('mat') === 'glass') { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(sx + sw * .45, sy); g.lineTo(sx + sw * .55, sy); g.lineTo(sx + sw * .4, sy + sh); g.lineTo(sx + sw * .3, sy + sh); g.fill(); g.strokeStyle = m.border; g.lineWidth = 22; g.strokeRect(sx + 11, sy + 11, sw - 22, sh - 22); }
      if (val('mat') === 'tin') { g.strokeStyle = m.border; g.lineWidth = 6; g.strokeRect(sx + 18, sy + 18, sw - 36, sh - 36); g.fillStyle = '#f0d6c8'; [[30, 30], [sw - 30, 30], [30, sh - 30], [sw - 30, sh - 30]].forEach(([a, b]) => { g.beginPath(); g.arc(sx + a, sy + b, 7, 0, 7); g.fill(); }); }
      if (val('mat') === 'tarp') { g.setLineDash([16, 12]); g.strokeStyle = m.border; g.lineWidth = 4; g.strokeRect(sx + 20, sy + 20, sw - 40, sh - 40); g.setLineDash([]); }
      if (val('mat') === 'carton') { g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 2; for (let x = sx; x < sx + sw; x += 12) { g.beginPath(); g.moveTo(x, sy); g.lineTo(x, sy + sh); g.stroke(); } }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const dishText = val('mat') === 'carton' ? dish.toLowerCase() : (m.font === 'Anton' ? dish.toUpperCase() : dish);
      const ds = fit(dishText, m.font, sw - 120, 180);
      g.font = `${ds}px "${m.font}"`;
      if (m.stroke) { g.lineJoin = 'round'; g.strokeStyle = m.stroke; g.lineWidth = ds * .14; g.strokeText(dishText, W / 2, sy + sh * .42); }
      g.fillStyle = m.fg; g.fillText(dishText, W / 2, sy + sh * .42);
      const ns = fit(shop, 'Be Vietnam Pro', sw - 140, 64);
      g.font = `800 ${ns}px "Be Vietnam Pro"`; g.fillStyle = m.stroke ? '#1b3f7a' : m.fg; g.fillText(shop, W / 2, sy + sh * .76);
      g.restore();
      // tấm carton ghi câu gọi món
      const cy = 930, cw = 720, ch = 220, cx = (W - cw) / 2;
      g.save(); g.translate(W / 2, cy + ch / 2); g.rotate(.02); g.translate(-W / 2, -(cy + ch / 2));
      g.shadowColor = 'rgba(18,46,36,.28)'; g.shadowBlur = 30; g.shadowOffsetX = 14; g.shadowOffsetY = 20;
      g.fillStyle = '#c9a46e'; g.fillRect(cx, cy, cw, ch);
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#17140f'; g.font = '34px "Sriracha"';
      const ls = wrap('“' + call + '”', cw - 80);
      ls.forEach((l, i) => g.fillText(l, W / 2, cy + ch / 2 + (i - (ls.length - 1) / 2) * 46));
      g.restore();
      // chân
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#b3261e'; g.font = '36px "Anton"'; g.fillText('SÀI GÒN CHUẨN VỊ', W / 2, H - 120);
      g.fillStyle = '#3c564c'; g.font = '500 24px "Be Vietnam Pro"'; g.fillText('Theo nắng sớm tìm vị chuẩn', W / 2, H - 76);
    }
    let pending = 0;
    const redraw = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(draw); };
    form.addEventListener('input', redraw);
    form.addEventListener('change', redraw);
    form.addEventListener('submit', e => {
      e.preventDefault(); draw();
      const slug = (name.value.trim() || 'quan-co-lan').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      try {
        cv.toBlob(b => {
          if (!b) { toast('Không xuất được ảnh. Hãy mở trang qua serve.py rồi thử lại.'); return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `bien-${slug || 'quan'}.png`;
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          toast('Đã tải tấm biển về máy.'); A.play('ting');
        }, 'image/png');
      } catch (err) { toast('Không xuất được ảnh. Hãy mở trang qua serve.py rồi thử lại.'); }
    });
    // điền sẵn từ sổ gọi món: món của quán ghé gần nhất, câu gọi món đúng như khách đã gọi
    const DISH = { banhmi: 'Bánh mì', hutieu: 'Hủ tiếu gõ', comtam: 'Cơm tấm', caphe: 'Cà phê' };
    const KEY_OF = { 'Bánh mì': 'banhmi', 'Hủ tiếu gõ': 'hutieu', 'Cơm tấm': 'comtam', 'Cà phê': 'caphe' };
    const list = $('#ledger-list');
    let lastAuto = '', dishTouched = false;
    function autoLine() {
      const auto = callFor(KEY_OF[val('dish')]);
      // chỉ ghi đè khi ô còn trống hoặc vẫn là câu tự điền lần trước, không đè chữ khách tự viết
      if (!line.value.trim() || line.value === lastAuto) line.value = auto;
      lastAuto = auto;
    }
    function renderLedger() {
      list.innerHTML = '';
      SHOPS.forEach(([k, ten, href]) => {
        const r = So.get(k), li = document.createElement('li');
        const a = document.createElement('a'); a.href = href; a.textContent = ten;
        const s = document.createElement('span');
        li.append(a, s);
        if (r) {
          const notes = notesFor(k, r), ok = okFor(k, r);
          s.textContent = '“' + callFor(k) + '”' + (notes.length ? ' (' + notes.join(', ') + ')' : '');
          const tag = document.createElement('em');
          tag.className = 'tag ' + (ok ? 'ok' : 'hmm'); tag.textContent = ok ? 'chuẩn' : 'chưa chuẩn';
          li.append(tag);
        } else { li.className = 'no'; s.textContent = Ghe.has(k) ? 'Đã ghé, chưa gọi món' : 'Chưa ghé'; }
        list.appendChild(li);
      });
    }
    Ghe.on(renderLedger);
    function syncFromSo() {
      const last = So.last();
      if (last && !dishTouched) form.querySelector(`input[name="dish"][value="${DISH[last]}"]`).checked = true;
      autoLine(); renderLedger(); redraw();
    }
    $$('input[name="dish"]', form).forEach(i => i.addEventListener('change', () => { dishTouched = true; autoLine(); }));
    $('#ledger-clear').addEventListener('click', () => { dishTouched = false; So.clear(); Ghe.clear(); toast('Đã xóa sổ. Đi lại từ đầu hẻm nha.'); });
    So.on(syncFromSo);
    syncFromSo();
    const fontsReady = document.fonts ? Promise.all(['40px "Anton"', '40px "Protest Revolution"', '40px "Sriracha"', '800 40px "Be Vietnam Pro"', '500 40px "Be Vietnam Pro"'].map(f => document.fonts.load(f, 'Ạ'))) : Promise.resolve();
    fontsReady.then(draw, draw);
  })();

  // Hẻm 360° (hem360.js) dùng chung cuốn sổ: quán nào đã ghé, đã gọi món gì, chuẩn chưa
  window.SGCV = { so: So, ghe: Ghe, trangThai, callFor, toast };

  /* ---------- sổ ghim góc màn hình: lúc nào cũng biết mình đang ở đâu trong hẻm, còn quán nào chưa xong ---------- */
  const SoGhim = (function () {
    const box = $('#so-ghim');
    if (!box) return { place() {} };
    const tab = $('#sg-tab', box), panel = $('#sg-panel', box), listEl = $('#sg-list', box), next = $('#sg-next', box), sum = $('#sg-sum', box), nEl = $('.sg-n', tab);
    const HREF = { banhmi: '#banh-mi', hutieu: '#hu-tieu-go', comtam: '#com-tam', caphe: '#ca-phe' };
    const MAT = { banhmi: 'm-glass', hutieu: 'm-carton', comtam: 'm-tin', caphe: 'm-tarp' };
    const CHU = ['Chưa ghé', 'Đã ghé, chưa gọi món', 'Gọi rồi, chưa chuẩn', ''];
    const DAU = ['', 'Đã ghé', 'Gọi rồi', 'Chuẩn'];
    const hero = $('#dau-hem'), pano = $('#pano'), ledger = $('#ledger');
    let prev = null, away = true, open = false;
    function render() {
      let ghe = 0, chuan = 0, up = null;
      const now = {};
      listEl.textContent = '';
      SHOPS.forEach(([k, ten]) => {
        const st = now[k] = trangThai(k);
        if (st) ghe++;
        if (st === 3) chuan++;
        const fresh = !!(prev && st > prev[k]);
        if (fresh) up = k;
        const li = document.createElement('li'); li.className = 'st' + st + (fresh ? ' sg-new' : '');
        const a = document.createElement('a'); a.href = HREF[k];
        const dot = document.createElement('i'); dot.className = 'mat-dot ' + MAT[k]; dot.setAttribute('aria-hidden', 'true');
        const name = document.createElement('b'); name.textContent = ten;
        const line = document.createElement('small');
        const call = st >= 2 ? callFor(k) : '';
        line.textContent = call ? '“' + call + '”' : CHU[st] || 'Chuẩn vị';
        a.append(dot, name, line);
        if (st) { const em = document.createElement('em'); em.textContent = DAU[st]; a.append(em); }
        li.append(a); listEl.append(li);
        const td = tab.querySelector(`[data-k="${k}"]`);
        if (td) td.className = 'st' + st + (fresh ? ' sg-new' : '');
      });
      prev = now;
      nEl.textContent = chuan + '/4';
      sum.textContent = `Ghé ${ghe}/4 · Chuẩn ${chuan}/4`;
      // việc kế tiếp: quán đầu tiên theo thứ tự trong hẻm mà chưa chuẩn
      const todo = SHOPS.find(([k]) => now[k] < 3);
      if (todo) {
        const k = todo[0], st = now[k];
        next.href = HREF[k];
        next.textContent = st === 0 ? 'Tới ' + NOI[k] : st === 1 ? 'Gọi món ở ' + NOI[k] : 'Gọi lại cho chuẩn ở ' + NOI[k];
      } else { next.href = '#bang-hieu'; next.textContent = 'Đủ bốn quán rồi, treo biển thôi'; }
      tab.setAttribute('aria-label', `Sổ đi hẻm: đã ghé ${ghe} trên 4 quán, ${chuan} quán chuẩn. ${open ? 'Đóng sổ' : 'Mở sổ'}`);
      if (up) { box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump'); }
    }
    function setOpen(v, focusTab) {
      open = v; panel.hidden = !v;
      tab.setAttribute('aria-expanded', v); box.classList.toggle('open', v);
      tab.setAttribute('aria-label', tab.getAttribute('aria-label').replace(/(Mở|Đóng) sổ$/, v ? 'Đóng sổ' : 'Mở sổ'));
      if (!v && focusTab) tab.focus();
    }
    tab.addEventListener('click', () => setOpen(!open));
    panel.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) setOpen(false, true); });
    document.addEventListener('pointerdown', e => { if (open && !box.contains(e.target)) setOpen(false); });
    // cất sổ khi còn ở đầu hẻm, khi đang đứng trong Hẻm 360° (ở đó có sổ riêng trong màn chơi) và khi tới sổ gọi món cuối trang
    function place() {
      const vh = window.innerHeight;
      let a = !hero || hero.getBoundingClientRect().bottom > vh * .5;
      if (!a && pano) { const r = pano.getBoundingClientRect(); if (Math.min(r.bottom, vh) - Math.max(r.top, 0) > vh * .3) a = true; }
      if (!a && ledger) { const r = ledger.getBoundingClientRect(); if (r.top < vh * .9 && r.bottom > vh * .1) a = true; }
      if (a === away) return;
      away = a; box.classList.toggle('away', a); box.inert = a;
      if (a && open) setOpen(false);
    }
    // gọi món xong thì cả hai sổ cùng báo: gom lại vẽ một lần cho dấu mộc kịp chạy
    let pend = false;
    const soon = () => { if (pend) return; pend = true; Promise.resolve().then(() => { pend = false; render(); }); };
    So.on(soon); Ghe.on(soon);
    render();
    return { place };
  })();

  /* ---------- đoạn hẻm nối giữa hai quán: dây đèn rẽ ra từ dây chính, biển quán phía trước đung đưa ---------- */
  const links = $$('.lane-link');
  function layoutLinks() {
    const W = document.documentElement.clientWidth, mobile = W < 900;
    const gutter = parseFloat(getComputedStyle($('#dau-hem')).paddingLeft) || 16;
    const xc = mobile ? W - 12 : W - gutter - 36; // chỗ dây chính chạy dọc trang, giống layoutSpine
    links.forEach(el => {
      const svg = $('.ll-wire', el), path = $('path', svg), box = $('.ll-bulbs', el), sign = $('.ll-sign', el);
      const w = el.clientWidth, h = el.clientHeight;
      // dây võng: từ mép trái trang, chùng xuống giữa, móc vào dây chính bên phải
      const P = [[-10, h * (mobile ? .1 : .12)], [xc * .5, h * (mobile ? .34 : .42)], [xc, h * (mobile ? .07 : .09)]];
      const at = t => [0, 1].map(i => (1 - t) * (1 - t) * P[0][i] + 2 * (1 - t) * t * P[1][i] + t * t * P[2][i]);
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h);
      path.setAttribute('d', `M ${P[0][0]} ${P[0][1]} Q ${P[1][0]} ${P[1][1]} ${P[2][0]} ${P[2][1]}`);
      // biển treo ngay dưới dây; màn hình vừa vừa thì đẩy biển sang phải cho khỏi đè chữ
      const sw = sign.offsetWidth, want = mobile ? .5 : W < 1200 ? .74 : .6;
      const cx = Math.max(sw / 2 + 8, Math.min(w - sw / 2 - 8, at(want)[0]));
      const t = Math.max(0, Math.min(1, (cx + 10) / (xc + 10)));
      const sp = at(t);
      sign.style.left = (cx - sw / 2) + 'px'; sign.style.top = (sp[1] + 30) + 'px';
      el.style.setProperty('--gx', (cx / w * 100).toFixed(1) + '%');
      // bóng đèn dọc dây, chừa chỗ biển
      box.textContent = '';
      const bulbs = [], n = Math.max(6, Math.round(xc / (mobile ? 58 : 80)));
      for (let i = 1; i < n; i++) {
        const p = at(i / n);
        if (Math.abs(p[0] - cx) < sw / 2 + 16) continue;
        const b = makeBulb(p[0], p[1], 'px');
        if (el.classList.contains('in')) b.classList.add('on');
        box.appendChild(b); bulbs.push(b);
      }
      const pc = at((Math.floor(n * (mobile ? .2 : .3)) + .5) / n);
      if (Math.abs(pc[0] - cx) > sw / 2 + 30) {
        const c = makeChim(pc[0], pc[1], 0);
        if (el.classList.contains('in')) c.classList.add('on');
        box.appendChild(c); bulbs.push(c);
      }
      el._bulbs = bulbs;
    });
  }
  // tới đoạn hẻm thì đèn bật dần từ trái sang, biển quán phía trước đung đưa như vừa có gió
  const linkIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target;
    el.classList.add('in'); linkIO.unobserve(el);
    (el._bulbs || []).forEach((b, i) => { if (reduced) b.classList.add('on'); else setTimeout(() => b.classList.add('on'), 150 + i * 90); });
  }), { threshold: .35 });
  links.forEach(l => linkIO.observe(l));

  /* ---------- chuyển cảnh "đèn chớp": vào quán thì bước vào, không cuộn vèo qua cả trang ----------
     Màn hình tối lại, dây đèn chớp chớp rồi sáng, biển của chỗ sắp tới hiện ra dưới dây. Trong lúc tối, trang
     nhảy thẳng tới chỗ mới (kể cả thoát toàn màn hình và chờ cửa sổ dàn lại), nên người xem không thấy trang
     trôi hay giật. Sáng lên là đã đứng trong quán, kèm tiếng riêng của quán. */
  const SIGN = {
    'banh-mi': { mat: 'glass', word: 'Bánh mì', small: 'xe kính · đầu hẻm', snd: 'crunch' },
    'hu-tieu-go': { mat: 'carton', word: 'hủ tiếu gõ', small: 'chú tấp vô cửa', snd: 'knockPattern' },
    'com-tam': { mat: 'tin', word: 'Cơm tấm', small: 'sườn · bì · chả', snd: 'sizzle' },
    'ca-phe': { mat: 'tarp', word: 'Cà phê', small: 'sữa đá · ghế nhựa', snd: 'ice' },
    'hem': { mat: 'carton', word: 'ba luật của hẻm', small: 'rồi tự gọi món', snd: 'ting' },
    'bang-hieu': { mat: 'tin', word: 'Treo biển', small: 'quán của bạn', snd: 'ting' },
    'pano': { mat: 'carton', word: 'đứng giữa hẻm', small: 'về chỗ đang đứng', snd: 'switchOn' },
    'dau-hem': { mat: 'glass', word: 'Đầu hẻm', small: 'về chỗ cũ', snd: null }
  };
  const Cut = (function () {
    let el = null, svg, path, bulbBox, sign, word, small, bulbs = [], busy = false;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    function build() {
      if (el) return;
      el = document.createElement('div'); el.className = 'cut'; el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<svg class="cut-wire"><path/></svg><div class="cut-bulbs"></div><div class="hang cut-sign"><span class="hang-word"></span><small></small></div>';
      document.body.appendChild(el);
      svg = el.querySelector('svg'); path = svg.querySelector('path'); bulbBox = el.querySelector('.cut-bulbs');
      sign = el.querySelector('.cut-sign'); word = sign.querySelector('.hang-word'); small = sign.querySelector('small');
    }
    // dây đèn võng ngang màn hình, biển treo giữa; bóng đèn ở giữa sáng trước, rồi lan dần ra hai bên
    function layout() {
      const W = window.innerWidth, H = window.innerHeight, narrow = W < 600;
      const P = [[-10, H * .16], [W / 2, H * (narrow ? .36 : .42)], [W + 10, H * .16]];
      const at = t => [0, 1].map(i => (1 - t) * (1 - t) * P[0][i] + 2 * (1 - t) * t * P[1][i] + t * t * P[2][i]);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
      path.setAttribute('d', `M ${P[0][0]} ${P[0][1]} Q ${P[1][0]} ${P[1][1]} ${P[2][0]} ${P[2][1]}`);
      const sw = sign.offsetWidth, mid = at(.5);
      sign.style.left = (W / 2 - sw / 2) + 'px'; sign.style.top = (mid[1] + 36) + 'px';
      bulbBox.textContent = ''; bulbs = [];
      const n = Math.max(7, Math.round(W / (narrow ? 70 : 105)));
      for (let i = 1; i < n; i++) {
        const p = at(i / n);
        if (Math.abs(p[0] - W / 2) < sw / 2 + 14) continue;
        const b = makeBulb(p[0], p[1], 'px'); b.dataset.d = Math.abs(p[0] - W / 2) / (W / 2);
        bulbBox.appendChild(b); bulbs.push(b);
      }
      bulbs.sort((a, b) => a.dataset.d - b.dataset.d);
    }
    // bật/tắt biển và hai bóng gần biển nhất (nhịp chớp của đèn vừa có điện)
    function flick(v) { el.classList.toggle('lit', v); bulbs.slice(0, 2).forEach(b => b.classList.toggle('on', v)); }
    async function run(o) {
      if (busy) return false;
      busy = true; build();
      sign.className = 'hang cut-sign hang-' + o.mat;
      word.textContent = o.word; small.textContent = o.small || '';
      el.classList.remove('out', 'now', 'lit', 'show');
      layout(); bulbs.forEach(b => b.classList.remove('on'));
      if (o.cover) await o.cover();
      if (o.instant) el.classList.add('now');
      void el.offsetWidth;
      el.classList.add('show');
      const t0 = performance.now(), timers = [];
      const steps = reduced ? [[0, 1]] : [[240, 1], [310, 0], [380, 1], [470, 0], [560, 1]];
      steps.forEach(([ms, v], i) => timers.push(setTimeout(() => {
        flick(!!v);
        if (i === steps.length - 1) {
          if (A.on) A.play('switchOn');
          bulbs.slice(2).forEach((b, j) => timers.push(setTimeout(() => b.classList.add('on'), reduced ? 0 : 40 + j * 38)));
        }
      }, ms)));
      await wait(o.instant ? 40 : reduced ? 120 : 270);
      try { if (o.work) await o.work(); } catch (e) {}
      await wait(Math.max(0, (reduced ? 260 : 1150) - (performance.now() - t0)));
      timers.forEach(clearTimeout); flick(true); bulbs.forEach(b => b.classList.add('on'));
      if (A.on && o.snd) A.play(o.snd);
      el.classList.remove('now'); el.classList.add('out');
      await wait(reduced ? 180 : 580);
      el.classList.remove('show', 'out', 'lit');
      busy = false;
      if (o.after) { try { o.after(); } catch (e) {} }
      return true;
    }
    return { run, get busy() { return busy; } };
  })();
  const scrollPad = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  // nhảy thẳng tới một phần (đang tối nên không cần cuộn êm), rồi đưa tiêu điểm vào tiêu đề của phần đó
  function jumpTo(target, href) {
    if (href && location.hash !== href) history.pushState(null, '', href);
    window.scrollTo({ top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - scrollPad()), behavior: 'instant' });
    const head = document.getElementById(target.getAttribute('aria-labelledby') || '') || target;
    if (!head.hasAttribute('tabindex')) head.setAttribute('tabindex', '-1');
    head.focus({ preventScroll: true });
  }
  // đi tới một chỗ trong hẻm bằng chuyển cảnh; o.jump: cách nhảy riêng (Hẻm 360° cần thoát toàn màn hình trước),
  // o.back: đi từ trong hẻm thì để lại lối về { label, go(), home }
  function vao(href, o) {
    o = o || {};
    const id = (href || '').replace(/^#/, ''), target = id && document.getElementById(id);
    if (!target) return false;
    const sg = SIGN[id] || { mat: 'carton', word: (target.querySelector('h2') || target).textContent.trim().slice(0, 24), small: '' };
    if (o.back) Ve.set(Object.assign({ target }, o.back)); else Ve.clear();
    Cut.run({
      mat: sg.mat, word: sg.word, small: o.small || sg.small, snd: o.snd === undefined ? sg.snd : o.snd,
      instant: o.instant, cover: o.cover, after: o.after,
      work: () => (o.jump ? o.jump(target) : jumpTo(target, href))
    });
    return true;
  }

  /* ---------- biển chỉ đường "Ra lại hẻm" ----------
     Vào quán từ Hẻm 360° (hay từ hẻm thu nhỏ đầu trang) thì góc trên bên trái treo một mũi tên vàng: bấm là về đúng
     chỗ đang đứng, cùng hướng nhìn, màn chơi chạy tiếp. Biển chỉ hiện khi đang ở trong quán vừa vào; tự cuộn về hẻm thì thôi.
     Trong mã nguồn, nút nằm ngay sau tiêu đề quán để người dùng bàn phím gặp nó đầu tiên. */
  const Ve = (function () {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ra-hem';
    btn.innerHTML = '<span class="ra-hem-in"><svg aria-hidden="true"><use href="#i-arrow"/></svg><span><b>Ra lại hẻm</b><small></small></span></span>';
    const sub = btn.querySelector('small');
    let back = null, shown = false;
    function show(v) { if (v === shown) return; shown = v; btn.classList.toggle('show', v); btn.tabIndex = v ? 0 : -1; btn.setAttribute('aria-hidden', v ? 'false' : 'true'); }
    function set(o) {
      back = o; sub.textContent = o.label || 'về chỗ đang đứng';
      const head = document.getElementById(o.target.getAttribute('aria-labelledby') || '');
      (head || o.target.firstElementChild || o.target).after(btn);
      show(false); setTimeout(update, 50);
    }
    function clear() { back = null; show(false); }
    function update() {
      if (!back) return;
      const vh = window.innerHeight, r = back.target.getBoundingClientRect();
      // đã tự cuộn về lại hẻm thì lối về không cần nữa
      if (back.home && !Cut.busy) { const h = back.home.getBoundingClientRect(); if (h.top < vh * .5 && h.bottom > vh * .5) { clear(); return; } }
      show(r.top < vh * .6 && r.bottom > vh * .35);
    }
    btn.addEventListener('click', () => {
      const b = back;
      if (!b) return;
      clear();
      const id = b.home ? b.home.id : 'pano', sg = SIGN[b.sign || id] || SIGN.pano;
      Cut.run({ mat: sg.mat, word: sg.word, small: b.label || sg.small, snd: sg.snd, work: b.go, after: b.after });
    });
    show(false);
    return { set, clear, update };
  })();

  // những lối "vào quán" khác: thẻ món của hẻm thu nhỏ đầu trang, danh sách quán dưới Hẻm 360°, sổ ghim
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a.h3-go, #pano-list a, #sg-list a, #sg-next, .nogl-links a');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '#') return;
    let o = {};
    if (a.classList.contains('h3-go')) {
      const id = href.slice(1);
      o = { back: { label: 'về đầu hẻm', home: $('#dau-hem'), sign: 'dau-hem', go: () => { window.scrollTo({ top: 0, behavior: 'instant' }); if (window.Hem3D) window.Hem3D.focusId(id); } } };
    }
    if (vao(href, o)) e.preventDefault();
  });

  /* ---------- từ đầu hẻm lao vào giữa hẻm ----------
     Cuộn xuống từ đầu trang mà dừng lưng chừng trước Hẻm 360° thì hút nhẹ cho khung màn chơi phủ vừa màn hình,
     như máy quay lao vào hẻm rồi dừng đúng tầm mắt. Chỉ khi cuộn xuống, chỉ với chuột hay bàn di (trên cảm ứng
     tự cuộn dễ giành tay người dùng), và không bao giờ khi bật giảm chuyển động. */
  (function () {
    const pano = $('#pano');
    if (!pano || reduced || !window.matchMedia('(pointer: fine)').matches) return;
    let lastY = window.scrollY, dir = 0, t = 0, holdUntil = 0;
    function check() {
      if (dir <= 0 || Cut.busy || performance.now() < holdUntil || document.documentElement.classList.contains('pano-lock')) return;
      const top = pano.getBoundingClientRect().top - scrollPad() - (parseFloat(getComputedStyle(pano).scrollMarginTop) || 0), vh = window.innerHeight;
      if (top > 6 && top < vh * .42) { holdUntil = performance.now() + 1500; window.scrollTo({ top: window.scrollY + top, behavior: 'smooth' }); }
    }
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (y !== lastY) dir = y > lastY ? 1 : -1;
      lastY = y;
      clearTimeout(t); t = setTimeout(check, 170);
    }, { passive: true });
  })();

  window.SGCV.cut = Cut; window.SGCV.vao = vao; window.SGCV.ve = Ve; window.SGCV.sign = SIGN;

  /* ---------- dựng bố cục, bật đèn ---------- */
  function layoutAll() { layoutHero(); layoutLinks(); layoutSpine(); heroBulbEls.forEach(b => b.classList.add('on')); SoGhim.place(); }
  let rt, sf = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layoutAll, 150); });
  function onScroll() { sf = 0; lightSpine(); feedNear(); SoGhim.place(); Ve.update(); }
  window.addEventListener('scroll', () => { if (!sf) sf = requestAnimationFrame(onScroll); }, { passive: true });
  const start = () => { layoutHero(); lightHero(); layoutLinks(); layoutSpine(); SoGhim.place(); };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(start);
  window.addEventListener('load', () => setTimeout(layoutSpine, 100));
  renderSound();
})();
