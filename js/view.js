// Pixel art, particles and sound.
(function () {
  const { STAGES, FIGHTERS, moveOf } = Sim;
  const W = 480, H = 270, OX = 240, OY = 172; // where the middle of the stage sits on screen
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');

  const COLORS = Roster.ART; // sprites and colours live in fighters.js
  const THEMES = [
    { sky: '#2b2140', far: '#3b2e56', top: '#a08fb5', body: '#6b5b85', dark: '#4a3d62', plat: '#b9793f', platDark: '#7a4a25' },
    { sky: '#1d3b4a', far: '#28545a', top: '#6fcf4f', body: '#8a5a3c', dark: '#64402b', plat: '#c79a55', platDark: '#80592c' },
    { sky: '#0d0f26', far: '#1d2148', top: '#dfe4f2', body: '#8a93b5', dark: '#5f688c', plat: '#4fd0c0', platDark: '#24857f' },
    { sky: '#2a1016', far: '#47191c', top: '#f0782c', body: '#4c3a40', dark: '#33262b', plat: '#8d8791', platDark: '#58535c' },
    { sky: '#1b3558', far: '#2c5480', top: '#e8fbff', body: '#7fc4e4', dark: '#5a9dc4', plat: '#cfeefa', platDark: '#7fb4d0' },
    { sky: '#2f2a5c', far: '#c46a62', top: '#8fd45a', body: '#b98a55', dark: '#8a6239', plat: '#d9a860', platDark: '#8a6239' },
    { sky: '#23303f', far: '#33475c', top: '#4d545e', body: '#c9483c', dark: '#96332a', plat: '#f2c13c', platDark: '#a87d18' },
    { sky: '#150f2e', far: '#261b4d', top: '#35e0d0', body: '#3a2f63', dark: '#281f49', plat: '#f04fa8', platDark: '#8f2a68' },
    { sky: '#1c2430', far: '#2c3848', top: '#c9b27a', body: '#7d7360', dark: '#5a5244', plat: '#a8946a', platDark: '#6a5c40' },
    { sky: '#4a7fc0', far: '#6ea0d8', top: '#ffffff', body: '#e6effa', dark: '#c0d2ea', plat: '#ffffff', platDark: '#c0d2ea' },
  ];

  function sprite(rows, colors) {
    const c = document.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    const x = c.getContext('2d');
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (colors[ch]) { x.fillStyle = colors[ch]; x.fillRect(i, j, 1, 1); } }));
    return c;
  }
  const flip = (s) => {
    const c = document.createElement('canvas'); c.width = s.width; c.height = s.height;
    const x = c.getContext('2d'); x.scale(-1, 1); x.drawImage(s, -s.width, 0); return c;
  };
  const heroes = Roster.ART.map((art) => {
    const right = sprite(art.r, { k: '#120c1c', w: '#ffffff', ...art });
    return { 1: right, [-1]: flip(right) };
  });
  const TAGS = ['#ff5d5d', '#5db4ff', '#ffd23f', '#6be36b']; // player colours P1-P4

  // Tiny pixel font, 5 tall. Letters are 3 wide, except M and W which are 5.
  const FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
    G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '1000111011101011000110001', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
    S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '1000110001101011101110001', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110',
    '%': '101001010100101', '!': '010010010000010', ':': '000010000010000', '-': '000000111000000', '.': '000000000000010',
  };
  const wide = (ch) => (FONT[ch] ? FONT[ch].length / 5 : 3);
  const textWidth = (str) => [...String(str).toUpperCase()].reduce((w, ch) => w + wide(ch) + 1, -1);
  function text(c, str, x, y, color, size = 1, shadow = true) {
    str = String(str).toUpperCase();
    const pass = (ox, oy, col) => {
      c.fillStyle = col;
      let at = 0;
      for (const ch of str) {
        const f = FONT[ch] || '', w = wide(ch);
        for (let i = 0; i < f.length; i++) if (f[i] === '1') c.fillRect(ox + (at + i % w) * size, oy + Math.floor(i / w) * size, size, size);
        at += w + 1;
      }
    };
    x = Math.round(x); y = Math.round(y);
    if (shadow) pass(x + size, y + size, '#0a0711');
    pass(x, y, color);
  }
  const centered = (str, x, y, color, size = 1) => text(ctx, str, x - textWidth(str) * size / 2, y, color, size);

  // Draw each backdrop and stage once, then reuse the pictures.
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const pictures = {};
  const picture = (w) => pictures[w.stage + (w.size || 'normal')] || (pictures[w.stage + (w.size || 'normal')] = paint(Sim.stageOf(w), w.stage));
  function paint(S, n) {
    const th = THEMES[n];
    let s = 7 + n; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const back = canvas(W, H), x = back.getContext('2d');
    const R = (c, col, a, b, w, h) => { c.fillStyle = col; c.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
    R(x, th.sky, 0, 0, W, H);
    if (n === 0) for (let i = 0; i < 8; i++) { const a = i * 64 - 10, h = 70 + rnd() * 90; R(x, th.far, a, H - h, 42, h); for (let k = 0; k < 4; k++) R(x, th.far, a + k * 12, H - h - 8, 6, 9); R(x, th.sky, a + 17, H - h + 18, 8, 14); }
    if (n === 1) for (let i = 0; i < 11; i++) { const a = i * 48 - 14, h = 80 + rnd() * 90; R(x, th.far, a + 16, H - h, 8, h); for (let k = 0; k < 5; k++) R(x, th.far, a + 12 - k * 4, H - h - 20 + k * 14, 16 + k * 8, 14); }
    if (n === 2) { for (let i = 0; i < 130; i++) R(x, rnd() < .3 ? '#fff' : '#6c74a8', rnd() * W, rnd() * H, rnd() < .15 ? 2 : 1, 1); R(x, th.far, 330, 24, 56, 72); R(x, th.far, 322, 32, 72, 56); R(x, th.sky, 342, 40, 14, 10); R(x, th.sky, 368, 66, 10, 10); }

    if (n === 3) { // volcano and falling embers
      for (let k = 0; k < 26; k++) R(x, th.far, 150 - k * 5, 90 + k * 7, 100 + k * 10, 7);
      R(x, '#f0782c', 156, 88, 88, 5); R(x, '#f0782c', 190, 93, 10, 60); R(x, '#f0782c', 215, 93, 6, 34); R(x, '#ffd23f', 193, 93, 4, 46);
      for (let i = 0; i < 40; i++) R(x, rnd() < .5 ? '#f0782c' : '#8f3a1b', rnd() * W, rnd() * 200, 2, 2);
      R(x, '#c43a1c', 0, 252, W, 18); for (let i = 0; i < 30; i++) R(x, '#f0782c', rnd() * W, 252 + rnd() * 14, 14, 2);
    }
    if (n === 4) { // mountains and northern lights
      for (let i = 0; i < 60; i++) { const a = i * 8, y = 40 + Math.sin(i / 6) * 14; R(x, '#3f9f92', a, y, 8, 12 + Math.sin(i / 3) * 6); R(x, '#5a6fc0', a, y + 18, 8, 7); }
      for (const [cx, top] of [[70, 110], [210, 85], [360, 120], [450, 95]]) for (let k = 0; k < 30; k++) R(x, k < 5 ? '#e8fbff' : th.far, cx - k * 4, top + k * 7, k * 8 + 4, 7);
    }
    if (n === 5) { // sunset sea
      ['#4a3570', '#7a4577', '#b05a6c', '#e08560'].forEach((c, i) => R(x, c, 0, 70 + i * 30, W, 30));
      R(x, '#ffd98a', 216, 136, 48, 54); R(x, '#ffd98a', 210, 146, 60, 44); R(x, '#33508a', 0, 190, W, 80);
      for (let i = 0; i < 40; i++) R(x, i % 3 ? '#4a6cab' : '#ffd98a', rnd() * W, 192 + rnd() * 76, 16, 1);
    }
    if (n === 6) { // gears and pipes
      for (const [cx, cy, q] of [[80, 80, 34], [390, 100, 44], [250, 50, 22]]) {
        for (let k = 0; k < 8; k++) R(x, th.far, cx + Math.cos(k * .785) * q - 6, cy + Math.sin(k * .785) * q - 6, 12, 12);
        for (let y = -q; y < q; y += 2) { const w = Math.sqrt(q * q - y * y); R(x, th.far, cx - w, cy + y, w * 2, 2); }
        R(x, th.sky, cx - q / 4, cy - q / 4, q / 2, q / 2);
      }
      for (let i = 0; i < 7; i++) R(x, th.far, i * 76, 190, 14, 80); R(x, th.far, 0, 206, W, 10);
    }
    if (n === 7) for (let i = 0; i < 14; i++) { // city lights
      const a = i * 36 - 6, h = 80 + rnd() * 120; R(x, th.far, a, H - h, 30, h);
      for (let yy = H - h + 6; yy < H; yy += 9) for (let k = 0; k < 3; k++) if (rnd() < .45) R(x, ['#f04fa8', '#35e0d0', '#ffd23f'][Math.floor(rnd() * 3)], a + 4 + k * 9, yy, 4, 4);
    }
    if (n === 8) { // storm clouds and broken columns
      for (let i = 0; i < 6; i++) { const a = i * 88 + 10, h = 90 + rnd() * 80; R(x, th.far, a, H - h, 22, h); R(x, th.far, a - 5, H - h, 32, 8); }
      for (let i = 0; i < 26; i++) R(x, i % 2 ? '#36455a' : '#40516a', rnd() * W - 40, rnd() * 46 - 10, 80, 16);
      for (let i = 0; i < 70; i++) R(x, '#4f6480', rnd() * W, rnd() * H, 1, 6);
    }
    if (n === 9) { // fluffy clouds and a rainbow
      ['#f07a7a', '#f5b85a', '#f5ec7a', '#7ad58a', '#7ab0f5'].forEach((c, i) => { for (let a = 0; a < 90; a++) R(x, c, 240 + Math.cos(Math.PI * (1 + a / 89)) * (190 - i * 6) - 3, 250 + Math.sin(Math.PI * (1 + a / 89)) * (190 - i * 6), 7, 6); });
      for (let i = 0; i < 12; i++) { const a = rnd() * W, b = 20 + rnd() * 220; R(x, '#a8c8ec', a - 20, b, 44, 10); R(x, '#a8c8ec', a - 10, b - 7, 24, 8); }
    }

    const front = canvas(600, S.deep + 120), f = front.getContext('2d'), X = 300, Y = 110; // x = 0, y = 0 in this picture
    for (const [l, right] of S.blocks) {
      const wide = right - l;
      for (let row = 0; row * 8 < S.deep; row++) {
        const inset = Math.min(wide / 2 - 8, row < 2 ? 0 : (row - 1) * 7); // taper underneath
        R(f, th.body, X + l + inset, Y + row * 8, wide - inset * 2, 8);
        if (n === 9) continue;
        R(f, th.dark, X + l + inset, Y + 7 + row * 8, wide - inset * 2, 1);
        for (let a = inset + (row % 2 ? 8 : 16); a < wide - inset; a += 16) R(f, th.dark, X + l + a, Y + row * 8, 1, 8);
      }
      if (n === 9) for (let a = 4; a < wide - 10; a += 14) R(f, th.dark, X + l + a, Y + 14 + (a % 3) * 4, 8, 3);
      R(f, th.top, X + l, Y, wide, 4);
      if (S.ice) for (let a = 6; a < wide - 10; a += 22) R(f, '#ffffff', X + l + a, Y + 6, 9, 1);
      else if (!S.belt) for (let a = 0; a < wide; a += 4) if (rnd() < .5) R(f, th.top, X + l + a, Y + 4, 3, 2);
    }
    for (const [l, right, y] of S.plats) { R(f, th.plat, X + l, Y + y, right - l, 5); R(f, th.platDark, X + l, Y + y + 5, right - l, 2); }
    return { back, front };
  }

  // ---- sound ----
  let ac = null, muted = false;
  try { muted = localStorage.getItem('pb-muted') === '1'; } catch (e) {}
  function beep(from, to, dur, type = 'square', vol = 0.05, delay = 0) {
    if (muted || !ac) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  const SOUNDS = {
    jump: () => beep(260, 520, .09, 'square', .02),
    shot: () => beep(880, 180, .1, 'square', .03),
    hit: () => beep(300, 90, .14, 'sawtooth', .06),
    smash: () => { beep(500, 50, .28, 'sawtooth', .09); beep(120, 40, .25, 'square', .07); },
    spring: () => beep(200, 900, .16, 'square', .04),
    thunder: () => { beep(1200, 40, .4, 'sawtooth', .1); beep(80, 30, .5, 'square', .08); },
    boom: () => { beep(160, 35, .35, 'sawtooth', .1); beep(90, 30, .3, 'square', .07); },
    swing: () => beep(420, 240, .06, 'triangle', .04),
    block: () => beep(700, 600, .06, 'square', .03),
    break: () => { beep(900, 80, .5, 'square', .07); },
    ko: () => { beep(420, 45, .4, 'sawtooth', .08); beep(180, 40, .5, 'square', .05, .05); },
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => beep(f, f, .14, 'square', .05, i * .13)),
  };

  // ---- effects ----
  let bits = [], shake = 0, last = performance.now();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function burst(x, y, n, colors, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, s = Math.random() * speed;
      bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - .5, life: 15 + Math.random() * 20, c: colors[i % colors.length], s: Math.random() < .4 ? 2 : 1 });
    }
  }
  function play(events) {
    for (const [type, x, y, who] of events) {
      if (SOUNDS[type]) SOUNDS[type]();
      if (type === 'jump' || type === 'land') burst(x, y, 5, ['#ffffff'], .9);
      if (type === 'spark') burst(x, y, 5, ['#ffd23f', '#fff'], 1.2);
      if (type === 'block') burst(x, y, 6, ['#8fe0ff', '#fff'], 1.6);
      if (type === 'break') { burst(x, y, 30, ['#8fe0ff', '#fff'], 3); shake = 6; }
      if (type === 'spring') burst(x, y, 8, ['#ffd23f', '#f04fa8'], 1.6);
      if (type === 'thunder') { burst(x, y, 26, ['#ffe93f', '#fff'], 3); shake = Math.max(shake, 6); }
      if (type === 'boom') { burst(x, y, 34, ['#ffd23f', '#f0583c', '#fff'], 3.2); shake = Math.max(shake, 5); }
      if (type === 'hit') { burst(x, y, 10, ['#fff', '#ffd23f'], 2.4); shake = Math.max(shake, 2); }
      if (type === 'smash') { burst(x, y, 24, ['#fff', '#ffd23f', '#f0583c'], 4); shake = Math.max(shake, 7); }
      if (type === 'ko') { // a beam from the edge back towards the stage
        shake = 11;
        const d = Math.hypot(x, y + 30) || 1;
        for (let i = 0; i < 90; i++) {
          const v = Math.random() * 9;
          bits.push({ x, y, vx: -x / d * v + Math.random() - .5, vy: -(y + 30) / d * v + Math.random() - .5, life: 20 + Math.random() * 25, c: i % 3 ? TAGS[who] : '#fff', s: 3 });
        }
      }
    }
  }

  let camX = 0, camY = 0;
  function drawShot(s, now) {
    ctx.save(); ctx.translate(Math.round(s.x), Math.round(s.y));
    const R = (c, a, b, w, h) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
    const r = Math.round(s.r), way = Math.sign(s.vx) || 1, blink = Math.floor(now / 60) % 2;
    if (s.kind === 'fire') { R('#f0583c', -5, -5, 10, 10); R('#ffd23f', -3, -3, 6, 6); R('#fff', -1, -1, 3, 3); }
    if (s.kind === 'arrow') { ctx.rotate(Math.atan2(s.vy, s.vx)); R('#c79a55', -8, -1, 14, 2); R('#fff', 5, -2, 4, 4); R('#e8423f', -9, -2, 3, 4); }
    if (s.kind === 'boomer') { ctx.rotate(now / 50); R('#ffd23f', -6, -6, 12, 4); R('#ffd23f', -6, -6, 4, 12); R('#e8423f', -6, -6, 4, 4); }
    if (s.kind === 'bomb' || s.kind === 'mine') { const c = s.kind === 'bomb' ? '#2c3570' : '#2fa8a0'; R(c, -5, -3, 10, 7); R(c, -3, -5, 6, 11); R('#fff', -3, -3, 2, 2); R(blink ? '#ffd23f' : '#f0583c', 1, -8, 3, 3); }
    if (s.kind === 'zap') { R('#fff6b8', -6, blink ? -3 : 0, 5, 3); R('#ffe93f', -2, blink ? 0 : -3, 5, 3); R('#fff6b8', 2, blink ? -3 : 0, 5, 3); }
    if (s.kind === 'plasma') { R('#ffb03a', -r, -r + 2, r * 2, r * 2 - 4); R('#ffb03a', -r + 2, -r, r * 2 - 4, r * 2); R('#fff', -r + 3, -r + 3, r * 2 - 6, r * 2 - 6); }
    if (s.kind === 'missile') { R('#d8d8e4', -5, -2, 10, 5); R('#c9508a', way > 0 ? 4 : -6, -1, 3, 3); R(blink ? '#ffd23f' : '#f0583c', way > 0 ? -9 : 6, -1, 4, 3); }
    if (s.kind === 'laser') { R('#ff5d5d', -9, -1, 18, 3); R('#fff', -7, 0, 14, 1); }
    if (s.kind === 'flame') { const k = 1 - s.life / 22, q = Math.round(3 + k * 5); R(k > .6 ? '#c43a2a' : '#f0583c', -q, -q, q * 2, q * 2); R('#ffd23f', -q + 2, -q + 2, q * 2 - 4, q * 2 - 4); }
    ctx.restore();
  }

  function drawFighter(p, now) {
    const M = p.act && moveOf(p), F = FIGHTERS[p.char], size = Sim.sizeOf(p), on = Sim.isActive(p);
    const moving = p.ground && Math.abs(p.vx) > .4 && !M;
    let tilt = 0, sx = 1, sy = 1, lunge = 0;
    if (p.stun > 0 && !p.ground) tilt = Math.floor(now / 60) * .8;
    else if (p.dodge > 0 && p.ddir) tilt = (22 - p.dodge) / 22 * Math.PI * 2 * p.ddir;
    else if (M && M.d) {
      if (p.t < M.s) { sx = .9; sy = 1.08; lunge = -2; } else if (p.t < M.s + M.a) { sx = 1.15; sy = .92; lunge = M.both ? 0 : 5; }
      if (p.act === 'sb' && p.t >= M.s && p.t < M.s + M.a) tilt = p.face * .5;
      if (p.act === 'nair' && p.t < M.s + M.a) tilt = p.t * .5 * p.face;
    } else if (!p.ground && !p.ledge) { sx = .93; sy = 1.07; } else if (moving && Math.floor(now / 80) % 2) sy = .94;
    if (on && M.vx || on && M.aim) tilt = Math.floor(now / 40) * .8 * p.face; // tumbling dashes
    if (M && (M.slide || (M.multi && !F.sword)) && on) sx = Math.cos(now / 45) > 0 ? 1 : -1; // spinning
    const wobble = p.chg > 0 && M && p.t < M.s ? Math.round(Math.random() * 2 - 1) : 0;

    ctx.save();
    ctx.translate(Math.round(p.x + p.face * lunge) + wobble, Math.round(p.y - 11 * size));
    ctx.rotate(tilt); ctx.scale(sx * size, sy * size);
    if ((p.inv > 0 && Math.floor(now / 70) % 2) || (p.helpless && Math.floor(now / 120) % 2)) ctx.globalAlpha = .45;
    ctx.drawImage(heroes[p.char][p.face], -12, -13, 24, 20);
    ctx.fillStyle = '#120c1c';
    const st = moving ? Math.floor(now / 80) % 2 : -1;
    ctx.fillRect(-8, 7, 6, st === 0 ? 2 : 4); ctx.fillRect(2, 7, 6, st === 1 ? 2 : 4);
    if (p.freeze > 0 || (p.chg > 0 && Math.floor(now / 50) % 2)) { ctx.globalAlpha = .45; ctx.fillStyle = '#fff'; ctx.fillRect(-10, -9, 20, 16); }
    ctx.restore();

    // held weapons
    if (F.sword && !p.ledge && !(p.stun > 0)) {
      const hit = M && M.d, k = !hit ? 0 : p.t < M.s ? -1 : on ? (p.t - M.s) / M.a * 2 - 1 : 1;
      let a = p.face > 0 ? -.45 : Math.PI + .45; // resting, held up and forward
      if (hit) {
        const up = p.act === 'up' || p.act === 'uair', low = p.act === 'down' || p.act === 'dair';
        a = p.act === 'ub' || p.act === 'nair' ? now / 35 : (up ? -Math.PI / 2 : low ? Math.PI / 2 : p.act === 'sb' ? Math.sin(now / 35) * .8 : 0) + k * (p.act === 'nb' ? .15 : 1);
        if (p.face < 0) a = Math.PI - a;
      }
      if (M && M.counter) a = -Math.PI / 2;
      for (let d = 8; d < 27; d += 2) {
        ctx.fillStyle = d < 11 ? '#ffd23f' : M && M.counter && on ? '#8fe0ff' : d > 23 ? '#fff' : '#c9d4ea';
        ctx.fillRect(Math.round(p.x + Math.cos(a) * d * p.mult - 1), Math.round(p.y + (Math.sin(a) * d - 9) * p.mult - 1), 3, 3);
      }
    }
    if (F.name === 'KIPPY' && p.act === 'sb') { // big hammer
      const k = p.t < M.s ? -1.9 : on ? -1.9 + (p.t - M.s) / M.a * 2.2 : .3, hx = p.x + Math.cos(k) * 22 * p.face, hy = p.y - 10 + Math.sin(k) * 22;
      for (let d = 4; d < 20; d += 3) { ctx.fillStyle = '#c79a55'; ctx.fillRect(Math.round(p.x + Math.cos(k) * d * p.face - 1), Math.round(p.y - 10 + Math.sin(k) * d - 1), 3, 3); }
      ctx.fillStyle = '#e0604f'; ctx.fillRect(Math.round(hx - 7), Math.round(hy - 7), 14, 14); ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(hx - 7), Math.round(hy - 2), 14, 4);
    }
    if (on && M.pull) for (let i = 0; i < 9; i++) { // air rushing in
      const d = M.pull - (now / 5 + i * 23) % M.pull;
      ctx.fillStyle = i % 2 ? '#fff' : '#d9c8ff'; ctx.fillRect(Math.round(p.x + p.face * (8 + d)), Math.round(p.y - 10 + ((i * 7) % 21 - 10) * d / M.pull), 5, 1);
    }
    if (on && M.armor) { ctx.fillStyle = '#8a8a99'; ctx.fillRect(Math.round(p.x - 13), Math.round(p.y - 22), 26, 22); ctx.fillStyle = '#b9b9c6'; ctx.fillRect(Math.round(p.x - 10), Math.round(p.y - 20), 12, 4); }
    if (on && M.bolt) for (let y = -134; y < 0; y += 6) {
      const j = Math.round(Math.random() * 8 - 4);
      ctx.fillStyle = '#ffe93f'; ctx.fillRect(Math.round(p.x) - 5 + j, Math.round(p.y) + y, 10, 6); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(p.x) - 2 + j, Math.round(p.y) + y, 4, 6);
    }
    if (on && M.reflect && M.both) { ctx.strokeStyle = '#6ff2ff'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 7; i++) ctx.lineTo(p.x + Math.cos(i * Math.PI / 3) * 21, p.y - 11 + Math.sin(i * Math.PI / 3) * 19); ctx.stroke(); }
    if (p.act === 'nb' && M.shot === 'plasma' && p.chg) { const q = 3 + Math.round(p.chg / 11); ctx.fillStyle = '#ffb03a'; ctx.fillRect(Math.round(p.x + p.face * 15 - q), Math.round(p.y - 11 - q), q * 2, q * 2); ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(p.x + p.face * 15 - q / 2), Math.round(p.y - 11 - q / 2), q, q); }

    // swoosh over the exact area that can hit
    const box = Sim.hitbox(p);
    if (box && !M.bolt && !M.armor && !(M.reflect && M.both)) {
      const k = (p.t - M.s) / M.a, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      ctx.globalAlpha = .9 - k * .6;
      for (let i = 0; i < 12; i++) {
        const a = p.act === 'up' || p.act === 'uair' ? Math.PI * (1 + i / 11) : p.act === 'down' || p.act === 'db' || p.act === 'dair' ? Math.PI * i / 11
          : M.both ? Math.PI * 2 * i / 12 + p.t * .6 : (p.face > 0 ? -1.3 + i * .24 : Math.PI + 1.3 - i * .24);
        ctx.fillStyle = i % 3 ? '#fff' : COLORS[p.char].a;
        const q = i < 4 || i > 8 ? 3 : 4;
        ctx.fillRect(Math.round(cx + Math.cos(a) * box.w * .46 - q / 2), Math.round(cy + Math.sin(a) * box.h * .46 - q / 2), q, q);
      }
      ctx.globalAlpha = 1;
    }
    if (p.shielding) {
      const r = (9 + p.shield / 100 * 11) * Math.max(.8, size);
      ctx.globalAlpha = .5; ctx.fillStyle = TAGS[p.id];
      for (let y = -r; y < r; y += 2) { const w = Math.sqrt(r * r - y * y); ctx.fillRect(Math.round(p.x - w), Math.round(p.y - 11 + y), Math.round(w * 2), 2); }
      ctx.globalAlpha = 1;
    }
    if (p.stun > 40 && p.ground) for (let i = 0; i < 3; i++) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(p.x + Math.cos(now / 200 + i * 2.1) * 12), Math.round(p.y - 30 + Math.sin(now / 200 + i * 2.1) * 3), 3, 3); }
  }

  function drawHazard(h, now) {
    const lava = h.kind === 'lava', R = (c, a, b, w, t) => { ctx.fillStyle = c; ctx.fillRect(Math.round(h.x + a), Math.round(b), Math.round(w), Math.round(t)); };
    if (h.t < 75) { // warning
      if (Math.floor(now / 90) % 2) { R(lava ? '#ff8a3c' : '#fff6a8', -14, -2, 28, 4); R(lava ? '#ff8a3c' : '#fff6a8', -2, -22, 4, 10); R(lava ? '#ff8a3c' : '#fff6a8', -2, -9, 4, 4); }
    } else if (h.t < 100) {
      if (lava) { const k = Math.min(1, (h.t - 74) / 5) * 110; R('#f0582c', -14, -k, 28, k + 3); R('#ffb03a', -9, -k + 4, 18, k); R('#fff0a8', -4, -k + 8, 8, k - 6); for (let i = 0; i < 5; i++) R('#ffb03a', Math.random() * 40 - 20, -k - Math.random() * 14, 4, 4); }
      else for (let y = -300; y < 0; y += 8) { const j = Math.random() * 12 - 6; R('#ffe93f', j - 8, y, 16, 8); R('#fff', j - 3, y, 6, 8); }
    }
  }

  function draw(s, myId) {
    const now = performance.now(), dt = Math.min(4, (now - last) / 16.67); last = now;
    const pic = picture(s), S = Sim.stageOf(s), pan = 60 + Math.max(0, S.wall - 290);
    const up = s.players.filter((p) => !p.dead && p.stocks > 0);
    // drift gently towards the action
    let tx = 0, ty = 0;
    if (up.length) { tx = up.reduce((a, p) => a + p.x, 0) / up.length * .45; ty = (up.reduce((a, p) => a + p.y, 0) / up.length + 35) * .4; }
    camX += (Math.max(-pan, Math.min(pan, tx)) - camX) * .06 * dt; camY += (Math.max(-60, Math.min(35, ty)) - camY) * .06 * dt;
    let jx = 0, jy = 0;
    if (shake > 0) { if (!calm) { jx = (Math.random() - .5) * shake; jy = (Math.random() - .5) * shake; } shake -= dt * .5; }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic.back, 0, 0);
    ctx.save();
    const vx = Math.round(OX - camX + jx), vy = Math.round(OY - camY + jy);
    ctx.translate(vx, vy);
    ctx.drawImage(pic.front, -300, -110);
    if (S.belt) for (const [l, right] of S.blocks) for (let a = (now / 24) % 16; a < right - l - 6; a += 16) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(l + a), 1, 3, 2); ctx.fillRect(Math.round(l + a) + 3, 0, 2, 4); }
    for (const x of S.pads || []) { const k = Math.sin(now / 180) > 0 ? 1 : 0; ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 12, -3 - k, 24, 3); ctx.fillStyle = '#f04fa8'; ctx.fillRect(x - 7, -k, 14, 3 + k); }
    if (s.hazard) drawHazard(s.hazard, now);
    for (const q of s.shots) drawShot(q, now);
    for (const p of up) {
      drawFighter(p, now);
      const tag = p.name === 'CPU' ? 'CPU' : p.name;
      centered(tag, p.x, p.y - 34 * Math.max(1, Sim.sizeOf(p)), p.id === myId ? '#fff' : TAGS[p.id]);
      ctx.fillStyle = TAGS[p.id]; ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y - 27 * Math.max(1, Sim.sizeOf(p))), 5, 1); ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y - 27 * Math.max(1, Sim.sizeOf(p))) + 1, 3, 1);
    }
    bits = bits.filter((b) => {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += .06 * dt; b.life -= dt;
      ctx.fillStyle = b.c; ctx.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
      return b.life > 0;
    });
    ctx.restore();

    // bubble for anyone off screen
    for (const p of up) {
      const x = p.x + vx, y = p.y - 11 + vy;
      if (x > -8 && x < W + 8 && y > -8 && y < H + 8) continue;
      const bx = Math.max(16, Math.min(W - 16, x)), by = Math.max(16, Math.min(H - 16, y));
      ctx.fillStyle = TAGS[p.id]; ctx.fillRect(bx - 13, by - 11, 26, 22); ctx.fillRect(bx - 11, by - 13, 22, 26);
      ctx.fillStyle = '#0a0711'; ctx.fillRect(bx - 11, by - 11, 22, 22);
      ctx.drawImage(heroes[p.char][p.face], Math.round(bx - 6), Math.round(by - 5));
    }

    // damage and lives
    const gap = 112, left = OX - gap * s.players.length / 2;
    s.players.forEach((p, i) => {
      const x = Math.round(left + i * gap + 6), y = H - 32;
      ctx.globalAlpha = p.stocks > 0 ? 1 : .4;
      ctx.fillStyle = 'rgba(10,7,17,.82)'; ctx.fillRect(x, y, gap - 12, 28);
      ctx.fillStyle = TAGS[p.id]; ctx.fillRect(x, y, 3, 28);
      ctx.drawImage(heroes[p.char][1], x + 6, y + 3, 24, 20);
      const heat = Math.min(1, p.pct / 150), col = `rgb(255,${Math.round(255 - heat * 200)},${Math.round(255 - heat * 215)})`;
      text(ctx, p.stocks > 0 ? Math.floor(p.pct) + '%' : 'OUT', x + 35, y + 3, col, 3);
      text(ctx, p.name, x + 35, y + 21, TAGS[p.id]);
      for (let k = 0; k < p.stocks; k++) { ctx.fillStyle = COLORS[p.char].a; ctx.fillRect(x + 76 + k * 7, y + 21, 5, 5); }
      ctx.globalAlpha = 1;
    });

    if (s.label) text(ctx, s.label, 8, 8, '#ffd23f', 2);
    const on = Object.keys(Sim.MODES).filter((m) => s.mods[m]).map((m) => Sim.MODES[m][0]);
    if (s.size !== 'normal') on.unshift(s.size + ' map');
    on.forEach((t, i) => text(ctx, t, 8, (s.label ? 24 : 8) + i * 8, '#d9c8ff'));

    if (s.winner >= 0) {
      const w = s.players.find((p) => p.id === s.winner);
      ctx.fillStyle = 'rgba(10,7,17,.8)'; ctx.fillRect(0, 82, W, 62);
      centered(w ? (w.name === 'CPU' ? 'CPU ' + FIGHTERS[w.char].name : w.name) + ' WINS!' : 'GAME!', OX, 92, TAGS[s.winner], 5);
      centered(s.note || 'NEXT MAP: ' + STAGES[s.upNext].name, OX, 126, '#fff', 2);
    }
  }

  // logo
  const lc = document.getElementById('logo').getContext('2d');
  text(lc, 'PIXEL', 0, 2, '#ffd23f', 3); text(lc, 'BRAWL', 63, 17, '#f0583c', 3);
  [[0, 66, 2], [4, 82, 2], [8, 98, 2], [6, 114, 2], [2, 2, 21], [3, 17, 21], [7, 32, 21], [9, 47, 21]].forEach(([c, x, y]) => lc.drawImage(heroes[c][1], x, y));

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const spaceH = innerHeight - (matchMedia('(pointer: coarse)').matches ? 170 : 76);
    const scale = Math.max(1, Math.floor(Math.min((innerWidth - 16) / W, spaceH / H) * dpr)) / dpr;
    cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px';
  }
  addEventListener('resize', resize); resize();

  window.View = {
    draw, play,
    preview(n, size) { // small picture of a map for the menu
      const c = canvas(120, 68), x = c.getContext('2d');
      const pic = picture({ stage: n, size });
      x.drawImage(pic.back, 0, 0, 120, 68); x.drawImage(pic.front, (OX - 300) / 4, (OY - 110) / 4, 150, pic.front.height / 4);
      return c;
    },
    portrait(char) { const c = canvas(12, 12), x = c.getContext('2d'); x.drawImage(heroes[char][1], 0, 0); x.fillStyle = '#120c1c'; x.fillRect(2, 10, 3, 2); x.fillRect(7, 10, 3, 2); return c; },
    unlockSound() { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; try { localStorage.setItem('pb-muted', muted ? '1' : '0'); } catch (e) {} },
  };
})();
