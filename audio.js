/* Âm thanh hẻm: mọi tiếng động và bản nhạc nền được tổng hợp bằng Web Audio, không dùng file ghi âm hay nhạc có bản quyền. */
(function () {
  'use strict';
  let ctx = null, master = null, noiseBuf = null, brownBuf = null, verbBuf = null;
  let ambient = null, motoTimer = null, birdTimer = null, on = false, music = null, out = null;
  // buổi sáng (mặc định): chim sẻ ríu rít, xe máy đi làm qua lại dày hơn, trời vừa tạnh mưa; ?dem để nghe lại bản đêm
  const SANG = !/[?&]dem(&|=|$)/.test(location.search);
  // OUT: nơi các tiếng đổ vào khi phát từ một nguồn âm trong không gian (Hẻm 360°); null thì ra loa chung
  let OUT = null;

  function setup(c, dest) {
    ctx = c;
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -14; master.ratio.value = 3;
    out = ctx.createGain(); out.gain.value = .9;
    master.connect(out).connect(dest || ctx.destination);
    // nhiễu trắng 2 giây
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // nhiễu nâu 4 giây cho tiếng nền phố
    brownBuf = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = brownBuf.getChannelData(ch); let last = 0;
      for (let i = 0; i < b.length; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.2; }
    }
    // tiếng vang của hẻm: đuôi nhiễu tắt dần 2,4 giây
    verbBuf = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const v = verbBuf.getChannelData(ch);
      for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / v.length, 3.2);
    }
    return ctx;
  }
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    return AC ? setup(new AC()) : null;
  }

  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function noise(t, dur, type, freq, q, peak, attack, pan, dest) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.playbackRate.value = .8 + Math.random() * .4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ctx.createGain(); env(g, t, peak, attack || .003, dur);
    let node = s.connect(f).connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(dest || OUT || master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
    return { src: s, filter: f, gain: g };
  }
  function tone(t, freq, dur, peak, type, attack, dest) {
    const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
    const g = ctx.createGain(); env(g, t, peak, attack || .002, dur);
    o.connect(g).connect(dest || OUT || master); o.start(t); o.stop(t + dur + .05);
    return o;
  }

  const S = {
    // hai thanh tre gõ vào nhau
    knock(t, pitch) {
      t = t || ctx.currentTime; pitch = pitch || 720;
      tone(t, pitch, .09, .55, 'sine');
      tone(t, pitch * 2.76, .05, .18, 'triangle');
      noise(t, .03, 'bandpass', 2600, 3, .35);
    },
    // tiếng gõ ở xa hay gần, bên trái hay phải: o = { pitch, pan (-1..1), gain (0..1) }
    knockAt(o) {
      const t = ctx.currentTime + .01, g = ctx.createGain();
      g.gain.value = Math.max(.02, Math.min(1, o.gain));
      let dest = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan || 0)); g.connect(p); p.connect(OUT || master); } else g.connect(OUT || master);
      tone(t, o.pitch, .09, .55, 'sine', 0, dest);
      tone(t, o.pitch * 2.76, .05, .18, 'triangle', 0, dest);
      noise(t, .03, 'bandpass', 2600, 3, .35, 0, 0, dest);
      return .15;
    },
    knockPattern() {
      const t = ctx.currentTime + .02;
      S.knock(t, 690); S.knock(t + .34, 780); S.knock(t + .5, 780);
      return .8;
    },
    // vỏ bánh mì giòn rắc
    crunch() {
      const t = ctx.currentTime + .02;
      for (let i = 0; i < 9; i++) {
        const at = t + i * .045 + Math.random() * .03;
        noise(at, .03 + Math.random() * .05, 'bandpass', 2600 + Math.random() * 3800, 1.4, .25 + Math.random() * .35, .002, (Math.random() - .5) * .4);
      }
      noise(t, .4, 'highpass', 5000, .7, .05, .01);
      return .6;
    },
    // cắn ổ bánh đã nguội: vỏ dai, tiếng bẹp đục
    soggy() {
      const t = ctx.currentTime + .02;
      noise(t, .18, 'lowpass', 500, .8, .35, .02);
      noise(t + .22, .14, 'lowpass', 420, .8, .25, .02);
      return .45;
    },
    // húp nước lèo
    slurp() {
      const t = ctx.currentTime + .02;
      const n = noise(t, .55, 'bandpass', 900, 3, .22, .05);
      n.filter.frequency.setValueAtTime(700, t);
      n.filter.frequency.exponentialRampToValueAtTime(2600, t + .5);
      return .6;
    },
    // than hồng xèo xèo
    sizzle(dur) {
      dur = dur || 2.6;
      const t = ctx.currentTime + .02;
      const hiss = noise(t, dur, 'highpass', 3200, .6, .07, .25);
      hiss.gain.gain.setValueAtTime(.07, t + dur * .7);
      hiss.gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      for (let i = 0; i < Math.floor(dur * 26); i++) {
        noise(t + Math.random() * dur, .006 + Math.random() * .012, 'bandpass', 3000 + Math.random() * 5000, 2, .1 + Math.random() * .3, .001, (Math.random() - .5) * .8);
      }
      return dur;
    },
    // đá chạm thành ly
    ice() {
      const t = ctx.currentTime + .02;
      const hits = [0, .16, .27, .5];
      hits.forEach((h, i) => {
        const f = 2300 + Math.random() * 1500;
        tone(t + h, f, .35, .16 - i * .02, 'sine');
        tone(t + h, f * 1.48, .2, .06, 'sine');
        noise(t + h, .025, 'highpass', 6000, .7, .08);
      });
      return .9;
    },
    // giọt cà phê
    drip() {
      const t = ctx.currentTime + .01;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(420, t + .07);
      const g = ctx.createGain(); env(g, t, .32, .003, .1);
      o.connect(g).connect(OUT || master); o.start(t); o.stop(t + .15);
      return .15;
    },
    // rót nước sôi
    pour(dur) {
      dur = dur || 1.8;
      const t = ctx.currentTime + .02;
      const n = noise(t, dur, 'bandpass', 700, 1.2, .3, .15);
      n.filter.frequency.setValueAtTime(600, t);
      n.filter.frequency.linearRampToValueAtTime(1700, t + dur);
      return dur;
    },
    // muỗng khuấy sữa
    stir() {
      const t = ctx.currentTime + .02;
      for (let i = 0; i < 6; i++) { tone(t + i * .17, 3100 + (i % 2) * 260, .08, .1, 'sine'); }
      return 1.1;
    },
    // còi xe máy "tin tin": hai nốt lệch nhau của còi điện, kêu hai tiếng ngắn
    coi() {
      const t = ctx.currentTime + .02;
      [0, .27].forEach(d0 => [415, 520].forEach(f => {
        const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 1.1;
        const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t + d0); g.gain.exponentialRampToValueAtTime(.13, t + d0 + .012);
        g.gain.setValueAtTime(.13, t + d0 + .16); g.gain.exponentialRampToValueAtTime(.0001, t + d0 + .21);
        o.connect(bp).connect(g).connect(OUT || master); o.start(t + d0); o.stop(t + d0 + .25);
      }));
      return .6;
    },
    // xe máy chạy ngang
    moto(gain) {
      const t = ctx.currentTime + .02, dur = 3.6, peak = gain || .14;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(58 + Math.random() * 20, t);
      o.frequency.linearRampToValueAtTime(92 + Math.random() * 20, t + dur * .45);
      o.frequency.linearRampToValueAtTime(64, t + dur);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * .45); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      let node = o.connect(f).connect(g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(); const dir = Math.random() < .5 ? -1 : 1;
        p.pan.setValueAtTime(-.85 * dir, t); p.pan.linearRampToValueAtTime(.85 * dir, t + dur);
        node = node.connect(p);
      }
      node.connect(OUT || master); o.start(t); o.stop(t + dur + .1);
      noise(t, dur, 'lowpass', 900, .7, peak * .5, dur * .45);
      return dur;
    },
    // tiếng “ting” xác nhận
    ting() {
      const t = ctx.currentTime + .02;
      tone(t, 1046.5, .7, .14, 'sine', .005); tone(t + .09, 1568, .9, .1, 'sine', .005);
      return 1;
    },
    // bước chân dép trên mặt đường ướt
    step() {
      const t = ctx.currentTime + .01;
      noise(t, .07, 'lowpass', 380 + Math.random() * 120, .9, .2, .004);
      noise(t + .014, .05, 'bandpass', 2600 + Math.random() * 1400, 1.3, .045, .002);
      return .1;
    },
    // dao chạm thớt lúc cô bán xẻ ổ bánh
    knife() {
      const t = ctx.currentTime + .01;
      tone(t, 1800 + Math.random() * 300, .05, .045, 'triangle');
      noise(t, .02, 'bandpass', 4200, 4, .1);
      noise(t + .11, .02, 'bandpass', 3800, 4, .07);
      return .2;
    },
    // quạt nan phành phạch trên bếp than
    fan() {
      const t = ctx.currentTime + .01;
      for (let i = 0; i < 5; i++) noise(t + i * .15 + Math.random() * .03, .08, 'bandpass', 600 + Math.random() * 400, 1.3, .09, .02);
      return .8;
    },
    // chim sẻ ríu rít buổi sáng: vài tiếng "chíp" ngắn, cao, lướt xuống; lệch trái phải ngẫu nhiên
    chim(gain) {
      const t0 = ctx.currentTime + .02, n = 2 + Math.floor(Math.random() * 4), peak = gain || .05;
      let dest = OUT || master;
      if (!OUT && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - .8; p.connect(master); dest = p; }
      let t = t0;
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(); o.type = 'sine';
        const f0 = 4200 + Math.random() * 1800, d = .05 + Math.random() * .03;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * (.55 + Math.random() * .2), t + d);
        const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d + .01);
        o.connect(g).connect(dest); o.start(t); o.stop(t + d + .03);
        t += d + .04 + Math.random() * .12;
      }
      return t - t0 + .1;
    },
    // bật dây đèn
    switchOn() {
      const t = ctx.currentTime + .02;
      noise(t, .02, 'bandpass', 1800, 4, .4); tone(t, 120, .4, .03, 'sine');
      return .4;
    }
  };

  /* ---------- nhạc nền “Sài Gòn sáng” (bản đêm gọi “Sài Gòn đêm”): lo-fi 86 BPM, 32 nhịp (khoảng 89 giây) rồi lặp ----------
     Phím đàn điện + bass + trống nhẹ, câu nhạc ngũ cung giọng La thứ chơi kiểu luyến đàn bầu. */
  const BPM = 86, BEAT = 60 / BPM, SIX = BEAT / 4, BARS = 32;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  // mỗi nhịp một hợp âm: [nốt trầm, các nốt bè]
  const PROG = [
    [41, [57, 60, 64, 67]],  // Fmaj9
    [40, [55, 59, 62, 66]],  // Em9
    [45, [55, 60, 64, 71]],  // Am9
    [43, [57, 60, 62, 67]]   // Gsus
  ];
  // câu nhạc: [phách, nốt, độ dài theo phách, luyến lên?]
  const HOOK_A = [[0, 76, 1], [1, 79, .5], [1.5, 81, 2.2, 1], [4, 79, .5], [4.5, 76, .5], [5, 74, 1], [6, 76, 1.8, 1],
    [8, 72, .5], [8.5, 74, .5], [9, 76, 1], [10, 81, 1, 1], [11, 79, 1], [12, 76, 1.5], [13.5, 74, .5], [14, 76, 2]];
  const HOOK_B = [[0, 76, 1], [1, 79, .5], [1.5, 81, 2.2, 1], [4, 79, .5], [4.5, 76, .5], [5, 74, 1], [6, 72, 1.8],
    [8, 72, .5], [8.5, 74, .5], [9, 76, .5], [9.5, 79, .5], [10, 81, 1], [11, 84, 1, 1], [12, 81, 3.5, 1]];

  function makeMusic(dest, loop) {
    const bus = ctx.createGain(); bus.gain.value = .0001; bus.connect(dest);
    const verb = ctx.createConvolver(); verb.buffer = verbBuf;
    const verbOut = ctx.createGain(); verbOut.gain.value = .32; verb.connect(verbOut).connect(bus);
    const tone2 = ctx.createBiquadFilter(); tone2.type = 'lowpass'; tone2.frequency.value = 5200; tone2.connect(bus); // lo-fi: cắt bớt treble
    // đàn điện: rung âm lượng nhẹ, đảo trái phải chậm
    const ep = ctx.createGain(); ep.gain.value = .8;
    const trem = ctx.createOscillator(); trem.frequency.value = 4.2;
    const tremD = ctx.createGain(); tremD.gain.value = .18; trem.connect(tremD).connect(ep.gain); trem.start();
    let epOut = ep;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); const lfo = ctx.createOscillator(); lfo.frequency.value = .13;
      const ld = ctx.createGain(); ld.gain.value = .35; lfo.connect(ld).connect(p.pan); lfo.start();
      epOut = ep.connect(p);
    }
    const epLp = ctx.createBiquadFilter(); epLp.type = 'lowpass'; epLp.frequency.value = 2300;
    epOut.connect(epLp); epLp.connect(tone2); epLp.connect(verb);
    // giai điệu: tiếng vọng nhịp chấm
    const mel = ctx.createGain(); mel.gain.value = 1;
    const dl = ctx.createDelay(1); dl.delayTime.value = BEAT * .75;
    const fb = ctx.createGain(); fb.gain.value = .32;
    const dlf = ctx.createBiquadFilter(); dlf.type = 'lowpass'; dlf.frequency.value = 2000;
    mel.connect(tone2); mel.connect(verb); mel.connect(dl); dl.connect(dlf).connect(fb).connect(dl);
    const dlOut = ctx.createGain(); dlOut.gain.value = .45; dlf.connect(dlOut).connect(tone2);
    const drums = ctx.createGain(); drums.gain.value = 1; drums.connect(tone2);
    // tiếng đĩa than lép bép
    const crackle = ctx.createGain(); crackle.gain.value = 1; crackle.connect(bus);

    function epNote(t, m, dur, vel) {
      const f = mtof(m);
      const g = ctx.createGain();
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vel, t + .012);
      g.gain.exponentialRampToValueAtTime(vel * .45, t + .5); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      [[1, 1], [2, .12], [3.98, .05]].forEach(([mul, a]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul; o.detune.value = (Math.random() - .5) * 6;
        const og = ctx.createGain(); og.gain.value = a;
        if (mul > 3) { og.gain.setValueAtTime(a, t); og.gain.exponentialRampToValueAtTime(.0001, t + .25); }
        o.connect(og).connect(g); o.start(t); o.stop(t + dur + .05);
      });
      g.connect(ep);
    }
    function bassNote(t, m, dur) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m);
      const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = mtof(m);
      const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.26, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      const g2 = ctx.createGain(); g2.gain.value = .25;
      o.connect(g); o2.connect(g2).connect(g); g.connect(tone2);
      o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
    }
    function pluck(t, m, dur, bend) {
      const f = mtof(m);
      const o = ctx.createOscillator(); o.type = 'triangle';
      const o2 = ctx.createOscillator(); o2.type = 'sine';
      if (bend) { // luyến lên từ dưới một cung, như tay nhấn cần đàn bầu
        [o, o2].forEach(x => { x.frequency.setValueAtTime(f * .89, t); x.frequency.exponentialRampToValueAtTime(f, t + .16); });
      } else { o.frequency.value = f; o2.frequency.value = f; }
      const vib = ctx.createOscillator(); vib.frequency.value = 5.4;
      const vd = ctx.createGain(); vd.gain.setValueAtTime(0, t); vd.gain.linearRampToValueAtTime(f * .012, t + Math.min(dur, .9));
      vib.connect(vd); vd.connect(o.frequency); vd.connect(o2.frequency);
      const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.11, t + .008);
      g.gain.exponentialRampToValueAtTime(.05, t + .25); g.gain.exponentialRampToValueAtTime(.0001, t + dur + .3);
      const g2 = ctx.createGain(); g2.gain.value = .6;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(1600, t + dur);
      o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(mel);
      [o, o2, vib].forEach(x => { x.start(t); x.stop(t + dur + .4); });
    }
    function kick(t, v) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(44, t + .13);
      const g = ctx.createGain(); env(g, t, .62 * v, .004, .36);
      o.connect(g).connect(drums); o.start(t); o.stop(t + .45);
      noise(t, .012, 'highpass', 2500, .7, .06 * v, .001, 0, drums);
    }
    function snare(t, v) {
      noise(t, .17, 'bandpass', 1900, .7, .3 * v, .002, 0, drums);
      noise(t, .09, 'highpass', 5000, .7, .08 * v, .001, 0, drums);
      tone(t, 185, .09, .16 * v, 'triangle', .002, drums);
    }
    function hat(t, v, open) { noise(t, open ? .22 : .035, 'highpass', 7600, .8, .07 * v, .001, .25, drums); }

    let next = 0, step = 0, timer = null, startAt = 0, stopped = false;
    function schedule() {
      while (!stopped && next < ctx.currentTime + .25) {
        const bar = Math.floor(step / 16), s16 = step % 16, b = bar % BARS;
        if (!loop && bar >= BARS) { stopped = true; break; }
        const swing = s16 % 2 ? SIX * .17 : 0, t = next + swing;
        const chord = PROG[b % 4];
        const drumsOn = b >= 4 && b < 30, hook = b >= 8 && b < 16 ? (b < 12 ? HOOK_A : HOOK_B) : b >= 20 && b < 28 ? (b < 24 ? HOOK_A : HOOK_B) : null;
        // đàn: hợp âm ở phách 1, nhắc lại nhẹ ở nửa sau phách 2
        if (s16 === 0) chord[1].forEach((m, i) => epNote(t + i * .014, m, BEAT * 3.6, .05));
        if (s16 === 6 && b % 2) chord[1].slice(1).forEach((m, i) => epNote(t + i * .01, m, BEAT * 1.4, .028));
        if (b === 31 && s16 === 0) chord[1].forEach((m, i) => epNote(t + i * .03, m + 12, BEAT * 6, .025));
        // bass
        if (b >= 2 && b < 31) {
          if (s16 === 0) bassNote(t, chord[0], BEAT * .9);
          if (s16 === 6) bassNote(t, chord[0], BEAT * .4);
          if (s16 === 10) bassNote(t, chord[0] + 12, BEAT * .35);
          if (s16 === 12) bassNote(t, chord[0] + 7, BEAT * .9);
        }
        // trống
        if (b >= 2 && b < 4 && s16 === 0) kick(t, .55);
        if (drumsOn) {
          if (s16 === 0 || s16 === 10 || (s16 === 7 && b % 2)) kick(t, s16 ? .8 : 1);
          if (s16 === 4 || s16 === 12) snare(t, 1);
          if (s16 % 2 === 0 && b < 28) hat(t, s16 % 4 ? .7 : 1, s16 === 14 && b % 4 === 3);
        }
        // câu nhạc
        if (hook) {
          const off = (b % 4) * 4;
          hook.forEach(([at, m, d, bend]) => { if (Math.abs(at * 4 - (off * 4 + s16)) < .01) pluck(t, m, d * BEAT, bend); });
        }
        // tiếng gõ hủ tiếu đúng nhịp, mỗi vòng một lần (chỉ khi phát nền trên trang)
        if (loop && b === 6) {
          if (s16 === 8) S.knock(t, 690);
          if (s16 === 12 || s16 === 14) S.knock(t, 780);
        }
        // lép bép đĩa than
        if (Math.random() < .35) noise(t + Math.random() * SIX, .004, 'highpass', 1800, .7, .02 + Math.random() * .05, .001, (Math.random() - .5) * .8, crackle);
        next += SIX; step++;
      }
    }
    return {
      start(at, lv) {
        startAt = next = Math.max(at || 0, ctx.currentTime + .05);
        bus.gain.setValueAtTime(.0001, startAt); bus.gain.exponentialRampToValueAtTime(lv || .55, startAt + 1.6);
        schedule(); timer = setInterval(schedule, 40);
        return startAt;
      },
      level(v, tc) { bus.gain.setTargetAtTime(Math.max(v, .0001), ctx.currentTime, tc || .4); },
      stop(fade) {
        fade = fade || .8; stopped = true; clearInterval(timer);
        const t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(Math.max(bus.gain.value, .0001), t); bus.gain.exponentialRampToValueAtTime(.0001, t + fade);
        setTimeout(() => { try { trem.stop(); bus.disconnect(); } catch (e) {} }, (fade + 3) * 1000);
      },
      length: BARS * 16 * SIX
    };
  }

  function startAmbient() {
    if (ambient) return;
    const src = ctx.createBufferSource(); src.buffer = brownBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(LV.amb, ctx.currentTime + 2);
    src.connect(f).connect(g).connect(master); src.start();
    ambient = { src, g };
    music = makeMusic(master, true); music.start(ctx.currentTime + .3, LV.music); lastMusic = LV.music;
    const loop = () => { if (!on) return; S.moto(.03 + Math.random() * .04); motoTimer = setTimeout(loop, SANG ? 6000 + Math.random() * 8000 : 9000 + Math.random() * 12000); };
    motoTimer = setTimeout(loop, 5000);
    if (SANG) { const birds = () => { if (!on) return; S.chim(.012 + Math.random() * .022); birdTimer = setTimeout(birds, 2200 + Math.random() * 5500); }; birdTimer = setTimeout(birds, 1200); }
    try { scape = makeScape(); } catch (e) { scape = null; }
    clearInterval(mixTimer); mixTimer = setInterval(mix, 250); mix();
  }
  function stopAmbient() {
    clearTimeout(motoTimer); clearTimeout(birdTimer); clearInterval(mixTimer); mixTimer = null;
    if (scape) { scape.stop(); scape = null; }
    if (music) { music.stop(); music = null; }
    if (!ambient) return;
    const a = ambient; ambient = null;
    a.g.gain.cancelScheduledValues(ctx.currentTime);
    a.g.gain.setValueAtTime(a.g.gain.value, ctx.currentTime);
    a.g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .6);
    a.src.stop(ctx.currentTime + .7);
  }

  // tiếng kéo dài, điều khiển được trong lúc chơi
  const LOOPS = {
    // vỉ than, lò nướng: nền xèo xèo; level càng cao (càng chín) mỡ càng nổ lách tách dày
    grill() {
      const t = ctx.currentTime + .02;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3200; f.Q.value = .6;
      const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.04, t + .3);
      src.connect(f).connect(g).connect(master); src.start(t);
      let lv = 0, alive = true, timer;
      const pop = () => {
        if (!alive) return;
        const now = ctx.currentTime, n = 1 + Math.round(lv * lv * 6);
        for (let i = 0; i < n; i++) noise(now + Math.random() * .18, .006 + Math.random() * .012, 'bandpass', 2500 + Math.random() * 5000, 2, .06 + lv * .32 * Math.random(), .001, (Math.random() - .5) * .8);
        timer = setTimeout(pop, 230 - lv * 140);
      };
      timer = setTimeout(pop, 120);
      return {
        level(v) { lv = Math.max(0, Math.min(1, v)); g.gain.setTargetAtTime(.03 + lv * .07, ctx.currentTime, .3); },
        stop() { if (!alive) return; alive = false; clearTimeout(timer); g.gain.setTargetAtTime(.0001, ctx.currentTime, .12); src.stop(ctx.currentTime + .6); }
      };
    }
  };

  /* ---------- âm thanh không gian cho Hẻm 360° ----------
     Mỗi quán là một nguồn âm đặt ở toạ độ thật trong hẻm (PannerNode, mô hình HRTF: hai tai nghe lệch nhau về
     thời gian và âm sắc như đầu người thật). Người nghe đứng ở chỗ camera và quay theo hướng nhìn. Nguồn càng xa thì
     càng nhỏ, tiếng càng tối (không khí nuốt bớt âm cao) và tỉ lệ tiếng vang càng lớn: tai dựa vào ba điều này để
     đoán khoảng cách. */
  function alleyIR() {
    // đáp ứng xung của một con hẻm hẹp: hai bức tường song song cách 3,6 m dội tiếng qua lại
    // mỗi 2 × 3,6 / 343 ≈ 21 ms (flutter echo), rồi tan thành một đuôi vang ngắn, càng về sau càng tối
    const sr = ctx.sampleRate, len = Math.floor(sr * 1.5), b = ctx.createBuffer(2, len, sr);
    const gap = 2 * 3.6 / 343;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let k = 0; k < 16; k++) {
        const at = (.0105 + k * gap) * (1 + (Math.random() - .5) * .05) + (ch ? .0009 : 0);
        const amp = .6 * Math.pow(.74, k) * ((k + ch) % 2 ? 1 : .55);
        const i0 = Math.floor(at * sr);
        for (let j = 0; j < 120 && i0 + j < len; j++) d[i0 + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 22);
      }
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr, a = Math.min(1, t / .025) * Math.exp(-t / .3) * .3;
        const c = Math.min(.93, .2 + t * 1.2);
        lp = lp * c + (Math.random() * 2 - 1) * (1 - c);
        d[i] += lp * a * 2.4;
      }
    }
    return b;
  }
  function setP(prm, v) { if (prm.setTargetAtTime) prm.setTargetAtTime(v, ctx.currentTime, .06); else prm.value = v; }
  function makeSpace() {
    const bus = ctx.createGain(); bus.gain.value = .0001; bus.connect(master);
    bus.gain.setTargetAtTime(1, ctx.currentTime, .5);
    const verb = ctx.createConvolver(); verb.buffer = alleyIR();
    const wet = ctx.createGain(); wet.gain.value = .55; verb.connect(wet).connect(bus);
    const L = ctx.listener, live = new Set();
    // mưa rơi quanh người nghe (không đặt vào một chỗ): tắt theo nút Bật/Tắt mưa như ngoài trang chính
    const rain = makeRain(bus);
    let me = [0, 1.55, 0];
    function place(pan, p) {
      if (pan.positionX) { setP(pan.positionX, p[0]); setP(pan.positionY, p[1]); setP(pan.positionZ, p[2]); }
      else pan.setPosition(p[0], p[1], p[2]);
    }
    function source(p, o) {
      o = o || {};
      const inG = ctx.createGain(); inG.gain.value = o.gain || 1;
      const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 16000; air.Q.value = .5;
      const pan = ctx.createPanner();
      pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse';
      pan.refDistance = o.ref || 1.5; pan.rolloffFactor = o.roll || 1.15; pan.maxDistance = 100;
      const send = ctx.createGain(); send.gain.value = .25;
      inG.connect(air); air.connect(pan); pan.connect(bus); air.connect(send); send.connect(verb);
      const s = {
        pos: p.slice(), alive: true, timers: [], inG, loop: null,
        move(q) { s.pos = q.slice(); place(pan, q); s.hear(); },
        hear() {
          const d = Math.hypot(s.pos[0] - me[0], s.pos[1] - me[1], s.pos[2] - me[2]);
          setP(air.frequency, Math.max(1100, 17000 * Math.exp(-d / 13)));
          setP(send.gain, Math.min(.6, .12 + d * .025) * (o.wet == null ? 1 : o.wet));
        },
        play(name, arg) {
          if (!s.alive || !S[name]) return 0;
          const prev = OUT; OUT = inG;
          try { return S[name](arg) || 0; } catch (e) { return 0; } finally { OUT = prev; }
        },
        every(name, min, max, first) {
          const go = () => { if (!s.alive) return; s.play(name); s.timers.push(setTimeout(go, (min + Math.random() * (max - min)) * 1000)); };
          s.timers.push(setTimeout(go, (first != null ? first : Math.random() * min) * 1000));
        },
        level(v) { setP(inG.gain, Math.max(v, .0001)); },
        stop() {
          if (!s.alive) return;
          s.alive = false; s.timers.forEach(clearTimeout); if (s.loop) s.loop();
          setP(inG.gain, .0001); live.delete(s);
          setTimeout(() => { try { inG.disconnect(); air.disconnect(); pan.disconnect(); send.disconnect(); } catch (e) {} }, 1500);
        }
      };
      s.move(p); live.add(s);
      return s;
    }
    // tiếng nền liên tục đổ vào một nguồn: bếp than xèo xèo, tiếng phố lớn ù ù
    function bed(s, kind) {
      const src = ctx.createBufferSource(); src.buffer = kind === 'pho' ? brownBuf : noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(), g = ctx.createGain(); g.gain.value = .0001;
      if (kind === 'pho') { f.type = 'lowpass'; f.frequency.value = 420; g.gain.setTargetAtTime(.55, ctx.currentTime, .8); }
      else { f.type = 'highpass'; f.frequency.value = 3000; f.Q.value = .6; g.gain.setTargetAtTime(.05, ctx.currentTime, .4); }
      src.connect(f).connect(g).connect(s.inG); src.start();
      let timer = null;
      if (kind === 'than') {
        const pop = () => {
          if (!s.alive) return;
          const prev = OUT; OUT = s.inG; const now = ctx.currentTime;
          for (let i = 0; i < 3; i++) noise(now + Math.random() * .2, .006 + Math.random() * .012, 'bandpass', 2500 + Math.random() * 5000, 2, .08 + Math.random() * .22, .001);
          OUT = prev;
          timer = setTimeout(pop, 120 + Math.random() * 160);
        };
        pop();
      }
      s.loop = () => { clearTimeout(timer); g.gain.setTargetAtTime(.0001, ctx.currentTime, .15); try { src.stop(ctx.currentTime + .8); } catch (e) {} };
    }
    const KIND = {
      banhmi: { gain: .9 }, hutieu: { gain: 1, ref: 2 }, comtam: { gain: 1 }, caphe: { gain: .9 }, xe: { gain: 1, ref: 2.2, roll: 1.1 },
      pho: { gain: 1, ref: 4, roll: .7, wet: .4 }
    };
    return {
      // đặt người nghe: p = vị trí, f = hướng nhìn
      listener(p, f) {
        me = p.slice();
        if (L.positionX) {
          setP(L.positionX, p[0]); setP(L.positionY, p[1]); setP(L.positionZ, p[2]);
          setP(L.forwardX, f[0]); setP(L.forwardY, f[1]); setP(L.forwardZ, f[2]);
          setP(L.upX, 0); setP(L.upY, 1); setP(L.upZ, 0);
        } else { L.setPosition(p[0], p[1], p[2]); L.setOrientation(f[0], f[1], f[2], 0, 1, 0); }
        live.forEach(s => s.hear());
      },
      // một quán phát tiếng của nó từ đúng chỗ của nó, theo nhịp riêng
      stall(kind, p) {
        const s = source(p, KIND[kind]);
        if (kind === 'banhmi') { s.every('crunch', 3.4, 6.5, 1.2); s.every('knife', 2.4, 5.5, 2.6); }
        else if (kind === 'hutieu') s.every('knockPattern', 2.4, 3.2, .4);
        else if (kind === 'comtam') { bed(s, 'than'); s.every('fan', 5, 9, 3); }
        else if (kind === 'caphe') { s.every('ice', 3.5, 7, 2); s.every('stir', 9, 15, 6); s.every('drip', 1.2, 2.6, 1.5); if (SANG) s.every('chim', 2.5, 6, 1); } // sáng: lồng chim treo cạnh bàn cà phê
        else if (kind === 'pho') { bed(s, 'pho'); s.every('moto', SANG ? 3.5 : 5, SANG ? 8 : 11, 1.5); if (SANG) s.every('chim', 4, 9, 2); }
        else if (kind === 'xe') {
          // máy xe số bốn thì: tiếng nổ trầm phành phạch theo nhịp, ga lên thì nhịp nhanh, tiếng cao hơn; engine(-1) là tắt máy
          const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square';
          const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 1.4;
          const am = ctx.createGain(), lfo = ctx.createOscillator(), dep = ctx.createGain(), g = ctx.createGain();
          am.gain.value = .6; dep.gain.value = .4; lfo.type = 'square'; lfo.frequency.value = 9; g.gain.value = .0001;
          lfo.connect(dep).connect(am.gain);
          o1.connect(lp); o2.connect(lp); lp.connect(am).connect(g).connect(s.inG);
          [o1, o2, lfo].forEach(o => o.start());
          s.engine = v => {
            if (v < 0) { setP(g.gain, .0001); return; }
            const k = Math.min(1, v / 3);
            setP(g.gain, .16 + k * .14); setP(o1.frequency, 36 + k * 30); setP(o2.frequency, 72 + k * 60); setP(lfo.frequency, 9 + k * 14); setP(lp.frequency, 480 + k * 600);
          };
          s.loop = () => { setP(g.gain, .0001); [o1, o2, lfo].forEach(o => { try { o.stop(ctx.currentTime + .5); } catch (e) {} }); };
        }
        return s;
      },
      // một tiếng phát một lần tại một điểm
      once(name, p) { const s = source(p, {}); const d = s.play(name); setTimeout(() => s.stop(), (d + 2.5) * 1000); return d; },
      stop() {
        live.forEach(s => s.stop()); rain.stop();
        bus.gain.setTargetAtTime(.0001, ctx.currentTime, .3);
        setTimeout(() => { try { bus.disconnect(); verb.disconnect(); wet.disconnect(); } catch (e) {} }, 2500);
      }
    };
  }

  /* ---------- tiếng hẻm theo bước chân (trang chính) ----------
     Bốn quán là bốn nguồn âm chạy suốt. Trang báo mỗi quán đang cách chỗ người xem bao xa, tính bằng số màn hình
     cuộn (0 là đang đứng trong quán). Quán càng xa thì càng nhỏ, càng tối (không khí nuốt bớt âm cao) và còn lại
     chủ yếu là tiếng vang của hẻm; tai dựa vào ba điều này để đoán khoảng cách, giống phần Hẻm 360°. Nên cuộn qua
     đoạn hẻm nối giữa hai quán là nghe quán cũ lùi dần sau lưng, quán mới rõ dần phía trước. Nền phố, mưa lất phất
     và nhạc chạy suốt; tới gần quán nào thì nhạc nhỏ bớt nhường chỗ cho tiếng quán. */
  let duckState = false, busyUntil = 0, busyLoops = 0, scape = null, mixTimer = null, lastMusic = 0;
  const prox = {}, hushed = {}, lastSet = new WeakMap();
  const LV = { amb: .16, music: .42 };
  // đổi một thông số thật êm; bỏ qua khi giá trị gần như không đổi để khỏi dồn lệnh vào bộ máy âm thanh
  function glide(prm, v, tc) {
    const o = lastSet.get(prm);
    if (o != null && Math.abs(o - v) <= Math.max(.0004, Math.abs(o) * .02)) return;
    lastSet.set(prm, v); prm.setTargetAtTime(v, ctx.currentTime, tc || .25);
  }
  // mưa lất phất: nền rì rào và những hạt rơi lách tách lệch trái phải ngẫu nhiên. Nút Bật/Tắt mưa ở Hẻm 360° phát sự kiện
  // 'hemrain': tạnh thì tiếng mưa nhỏ dần rồi thôi, giọt nước từ mái còn rớt thêm một lúc
  const rains = new Set();
  let rainOn = !SANG, rainOffAt = 0;
  window.addEventListener('hemrain', e => {
    rainOn = !(e.detail && e.detail.on === false);
    if (!rainOn && ctx) rainOffAt = ctx.currentTime;
    rains.forEach(r => r.level());
  });
  function makeRain(dest) {
    const out = ctx.createGain(); out.gain.value = rainOn ? 1 : .0001; out.connect(dest);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
    const g = ctx.createGain(); g.gain.value = .0001; g.gain.setTargetAtTime(.03, ctx.currentTime, 1.5);
    src.connect(hp).connect(lp).connect(g).connect(out); src.start();
    let alive = true, t1 = 0, t2 = 0;
    const drop = () => {
      if (!alive) return;
      if (rainOn) noise(ctx.currentTime + Math.random() * .05, .004 + Math.random() * .01, 'bandpass', 2500 + Math.random() * 4500, 1.6, .012 + Math.random() * .035, .001, (Math.random() - .5) * 1.6, out);
      t1 = setTimeout(drop, 60 + Math.random() * 150);
    };
    // giọt nước từ mái tôn rớt xuống vũng: tiếng "tọc" trầm, thưa; tạnh mưa rồi còn rớt thêm chừng mười giây
    const plink = () => {
      if (!alive) return;
      if (rainOn || ctx.currentTime - rainOffAt < 10) {
        const t = ctx.currentTime + .02, o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(900 + Math.random() * 500, t); o.frequency.exponentialRampToValueAtTime(320, t + .06);
        env(og, t, .05, .002, .09);
        let n = o.connect(og);
        if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (Math.random() - .5) * 1.4; n = n.connect(p); }
        n.connect(dest); o.start(t); o.stop(t + .14);
      }
      t2 = setTimeout(plink, 1400 + Math.random() * 3200);
    };
    drop(); t2 = setTimeout(plink, 900);
    const r = {
      level() { out.gain.cancelScheduledValues(ctx.currentTime); out.gain.setTargetAtTime(rainOn ? 1 : .0001, ctx.currentTime, rainOn ? .6 : 1.1); },
      stop() { alive = false; rains.delete(r); clearTimeout(t1); clearTimeout(t2); g.gain.setTargetAtTime(.0001, ctx.currentTime, .3); try { src.stop(ctx.currentTime + 1.5); } catch (e) {} }
    };
    rains.add(r);
    return r;
  }
  function makeScape() {
    const bus = ctx.createGain(); bus.gain.value = .0001; bus.connect(master);
    const verb = ctx.createConvolver(); verb.buffer = alleyIR();
    const wet = ctx.createGain(); wet.gain.value = .6; verb.connect(wet).connect(bus);
    const rain = makeRain(bus), em = {};
    function emitter(k, o) {
      const inG = ctx.createGain(); inG.gain.value = o.lv;
      const air = ctx.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 900; air.Q.value = .5;
      const dry = ctx.createGain(); dry.gain.value = .0001;
      const send = ctx.createGain(); send.gain.value = .0001;
      inG.connect(air); air.connect(dry); air.connect(send); send.connect(verb);
      let pan = null, lfo = null;
      if (ctx.createStereoPanner) { pan = ctx.createStereoPanner(); pan.pan.value = o.pan || 0; dry.connect(pan).connect(bus); } else dry.connect(bus);
      // gánh hủ tiếu không đứng yên: tiếng gõ trôi chậm từ bên này hẻm sang bên kia
      if (pan && o.sway) { lfo = ctx.createOscillator(); lfo.frequency.value = o.sway; const d = ctx.createGain(); d.gain.value = .55; lfo.connect(d).connect(pan.pan); lfo.start(); }
      const e = {
        inG, air, dry, send, pr: 0, alive: true, timers: [], beds: [],
        play(name, arg) {
          // ở xa quá thì khỏi phát cho đỡ tốn máy
          if (!e.alive || !S[name] || e.pr < .03) return 0;
          const prev = OUT; OUT = inG;
          try { return S[name](arg) || 0; } catch (x) { return 0; } finally { OUT = prev; }
        },
        every(name, min, max, first, arg) {
          const slot = e.timers.length; e.timers.push(0);
          const go = () => { if (!e.alive) return; e.play(name, arg); e.timers[slot] = setTimeout(go, (min + Math.random() * (max - min)) * 1000); };
          e.timers[slot] = setTimeout(go, (first != null ? first : Math.random() * min) * 1000);
        },
        // bếp than: tiếng xèo nền liên tục, mỡ nổ lách tách
        coals() {
          const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
          const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000; f.Q.value = .6;
          const g = ctx.createGain(); g.gain.value = .05;
          src.connect(f).connect(g).connect(inG); src.start();
          const slot = e.timers.length; e.timers.push(0);
          const pop = () => {
            if (!e.alive) return;
            if (e.pr >= .03) {
              const prev = OUT; OUT = inG; const now = ctx.currentTime;
              for (let i = 0; i < 3; i++) noise(now + Math.random() * .2, .006 + Math.random() * .012, 'bandpass', 2500 + Math.random() * 5000, 2, .08 + Math.random() * .2, .001);
              OUT = prev;
            }
            e.timers[slot] = setTimeout(pop, 130 + Math.random() * 170);
          };
          pop();
          e.beds.push(() => { try { src.stop(ctx.currentTime + .8); } catch (x) {} });
        },
        stop() {
          e.alive = false; e.timers.forEach(clearTimeout); e.beds.forEach(f => f());
          if (lfo) try { lfo.stop(ctx.currentTime + .8); } catch (x) {}
        }
      };
      em[k] = e;
      return e;
    }
    const bm = emitter('banhmi', { lv: .55, pan: -.2 });
    bm.every('crunch', 5, 9, 1.5); bm.every('knife', 3.5, 7, 3);
    const ht = emitter('hutieu', { lv: .7, sway: .035 });
    ht.every('knockPattern', 4.5, 8, .8);
    const ct = emitter('comtam', { lv: .6, pan: .22 });
    ct.coals(); ct.every('fan', 7, 12, 4);
    const cp = emitter('caphe', { lv: .6, pan: -.12 });
    cp.every('ice', 5, 9, 2); cp.every('stir', 12, 20, 7); cp.every('drip', 1.6, 3.2, 1); cp.every('moto', 6, 12, 3, .08);
    return {
      bus, em,
      stop() {
        Object.keys(em).forEach(k => em[k].stop()); rain.stop();
        bus.gain.cancelScheduledValues(ctx.currentTime);
        bus.gain.setTargetAtTime(.0001, ctx.currentTime, .3);
        setTimeout(() => { try { bus.disconnect(); verb.disconnect(); wet.disconnect(); } catch (e) {} }, 2500);
      }
    };
  }
  // trộn lại cả trang: gọi bốn lần mỗi giây khi đang bật tiếng
  function mix() {
    if (!ctx) return;
    const off = !!duckState, mute = duckState === 'mute';
    // khách đang tự làm món (bấm nghe, nướng, rót…) thì tiếng nền của quán đang đứng nhỏ lại cho rõ tiếng tay làm
    const busy = ctx.currentTime < busyUntil || busyLoops > 0;
    let near = 0;
    if (scape) {
      glide(scape.bus.gain, off ? .0001 : 1, .35);
      Object.keys(scape.em).forEach(k => {
        const e = scape.em[k], d = prox[k] == null ? 6 : Math.max(0, prox[k]);
        const pr = Math.exp(-d * 1.35) * (hushed[k] ? .06 : 1);
        e.pr = off ? 0 : pr; near = Math.max(near, pr);
        const dim = busy && d < .6 ? .35 : 1;
        glide(e.dry.gain, Math.max(.0001, pr * pr * dim));
        glide(e.send.gain, Math.max(.0001, pr * .32 * dim));
        glide(e.air.frequency, Math.max(650, Math.min(16000, 16000 * Math.exp(-d * 1.6))));
      });
    }
    if (ambient) glide(ambient.g.gain, mute ? .0001 : off ? .05 : LV.amb, .3);
    const mv = mute ? .0001 : off ? .14 : LV.music * (1 - .45 * near);
    if (music && Math.abs(mv - lastMusic) > .008) { lastMusic = mv; music.level(mv, .6); }
  }

  window.HemAudio = {
    get on() { return on; },
    supported: !!(window.AudioContext || window.webkitAudioContext),
    setOn(v) {
      if (!ensure()) return false;
      on = !!v;
      if (on) { startAmbient(); S.switchOn(); } else stopAmbient();
      try { window.dispatchEvent(new CustomEvent('hemaudio', { detail: { on } })); } catch (e) {}
      return on;
    },
    // phát một tiếng; trả về độ dài (giây)
    play(name, arg) {
      if (!ensure() || !S[name]) return 0;
      try { const d = S[name](arg) || 0; busyUntil = ctx.currentTime + Math.max(1.5, d + 1); return d; } catch (e) { return 0; }
    },
    // mở một tiếng kéo dài; trả về { level(v), stop() } hoặc null nếu không phát được
    loop(name) {
      if (!ensure() || !LOOPS[name]) return null;
      try {
        const l = LOOPS[name](), stop = l.stop; let alive = true;
        busyLoops++;
        l.stop = () => { if (alive) { alive = false; busyLoops = Math.max(0, busyLoops - 1); busyUntil = ctx.currentTime + 1; } stop(); };
        return l;
      } catch (e) { return null; }
    },
    // hạ nền khi đang xem animatic hay đứng trong Hẻm 360° (ở đó có tiếng không gian riêng); 'mute' khi phim có nhạc riêng đang phát
    duck(v) { duckState = v || false; mix(); },
    // trang báo mỗi quán cách người xem bao xa, tính bằng số màn hình: { banhmi: 0, hutieu: 1.4, … }
    near(o) { Object.assign(prox, o); },
    // tạm im tiếng nền của một quán (vd lúc khách đang ra cửa chờ gánh hủ tiếu: tiếng gõ là của trò chơi)
    hush(k, v) { hushed[k] = !!v; mix(); },
    // cho bộ kiểm thử tự động: mỗi quán đang to cỡ nào (0..1), nhạc nền, trạng thái hạ nền
    mixState() {
      const em = {};
      if (scape) Object.keys(scape.em).forEach(k => { em[k] = +scape.em[k].pr.toFixed(3); });
      return { on, ctx: ctx ? ctx.state : null, duck: duckState, music: +lastMusic.toFixed(3), em, hushed: Object.assign({}, hushed), rain: rainOn, rains: rains.size };
    },
    // âm thanh không gian cho Hẻm 360°: trả về bộ máy { listener, stall, once, stop } hoặc null
    space() {
      if (!ensure()) return null;
      try { return makeSpace(); } catch (e) { return null; }
    },
    // dùng cho công cụ dựng phim: gắn vào AudioContext và điểm ra có sẵn, phát bản nhạc 32 nhịp một lần
    attach(c, dest) { on = false; setup(c, dest); return ctx; },
    score(at) { const m = makeMusic(master, false); return { start: m.start(at), length: m.length, music: m }; }
  };
})();
