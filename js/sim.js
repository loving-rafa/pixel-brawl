// Fight rules. No drawing or networking here, so the host, the guests and the tests all share it.
// World units are pixels. The top of the main stage is y = 0, the middle is x = 0, and up is negative.
(function (root) {
  const LEFT = 1, RIGHT = 2, UP = 4, ATTACK = 8, DOWN = 16, SPECIAL = 32, SHIELD = 64, JUMP = 128;

  // ---- Easy things to tweak (60 ticks = 1 second) ----
  const TUNE = { stocks: 3, gravity: 0.22, maxFall: 3.4, fastFall: 5, respawnTicks: 60, safeTicks: 120, winTicks: 360 };
  // Bot skill: slowest reaction, extra random delay (ticks), chance to just stand there.
  const LEVELS = [null, { slow: 20, extra: 22, idle: 0.4 }, { slow: 11, extra: 14, idle: 0.2 }, { slow: 5, extra: 8, idle: 0 }, { slow: 3, extra: 4, idle: 0 }];
  const BLAST = { x: 290, top: -250, bottom: 190 }; // cross these lines and you lose a life
  const HALF = 8, TALL = 22;                        // fighter body size

  // rise = up special height, dash = side special speed, shot = neutral special
  const FIGHTERS = [
    { name: 'EMBER', weight: 1.0, run: 2.0, jump: 5.2, power: 1.0, reach: 1.0, rise: 6.6, dash: 4.2, shot: { v: 3.2, vy: -1, grav: 0.07, d: 7, b: 2, g: 0.02, life: 80 } },
    { name: 'HOPS', weight: 0.95, run: 1.8, jump: 5.9, power: 1.0, reach: 1.25, rise: 7.2, dash: 3.8, shot: { v: 1.7, vy: 0, grav: -0.004, d: 9, b: 2.2, g: 0.022, life: 130 } },
    { name: 'VOLT', weight: 1.12, run: 1.55, jump: 5.0, power: 1.0, reach: 1.02, rise: 6.4, dash: 4.6, shot: { v: 6, vy: 0, grav: 0, d: 5, b: 1.4, g: 0.01, life: 45 } },
    { name: 'DASH', weight: 0.97, run: 2.4, jump: 5.5, power: 1.03, reach: 1.12, rise: 6.8, dash: 5.2, shot: { v: 4.2, vy: 0, grav: 0.02, d: 6, b: 1.8, g: 0.015, life: 55 } },
  ];

  // s startup, a active, r recovery (ticks). d damage, b base knockback, g growth per damage %,
  // ang launch angle, x/y/w/h hitbox centre and size, c can be charged, both hits both sides.
  const MOVES = {
    jab: { s: 3, a: 4, r: 8, d: 4, b: 1.8, g: 0.012, ang: 35, x: 16, y: -11, w: 24, h: 16 },
    side: { s: 9, a: 5, r: 17, d: 12, b: 2.6, g: 0.052, ang: 38, x: 19, y: -11, w: 30, h: 20, c: 1 },
    up: { s: 8, a: 6, r: 15, d: 10, b: 2.9, g: 0.05, ang: 85, x: 2, y: -30, w: 36, h: 26, c: 1, both: 1 },
    down: { s: 7, a: 6, r: 16, d: 9, b: 2.4, g: 0.044, ang: 28, x: 0, y: -5, w: 56, h: 14, c: 1, both: 1 },
    nair: { s: 3, a: 10, r: 8, d: 7, b: 2, g: 0.03, ang: 45, x: 0, y: -11, w: 40, h: 32, both: 1, air: 1 },
    fair: { s: 6, a: 5, r: 12, d: 10, b: 2.3, g: 0.042, ang: 40, x: 18, y: -11, w: 28, h: 24, air: 1 },
    uair: { s: 5, a: 5, r: 11, d: 8, b: 2.5, g: 0.04, ang: 82, x: 0, y: -30, w: 34, h: 24, both: 1, air: 1 },
    dair: { s: 9, a: 6, r: 16, d: 11, b: 2.2, g: 0.04, ang: -75, x: 0, y: 4, w: 22, h: 22, both: 1, air: 1 },
    nb: { s: 11, a: 1, r: 18, d: 0 },
    sb: { s: 9, a: 13, r: 18, d: 9, b: 2.6, g: 0.036, ang: 42, x: 8, y: -11, w: 28, h: 22 },
    ub: { s: 4, a: 18, r: 6, d: 7, b: 2.6, g: 0.03, ang: 78, x: 0, y: -14, w: 36, h: 38, both: 1 },
    db: { s: 14, a: 8, r: 20, d: 13, b: 3, g: 0.046, ang: 62, x: 0, y: -7, w: 78, h: 20, both: 1 },
    land: { s: 0, a: 0, r: 6, d: 0 },
  };

  // edge = half the width of the solid stage, deep = its thickness. plats = [left, right, y].
  const STAGES = [
    { name: 'SKY CASTLE', edge: 135, deep: 46, plats: [[-100, -40, -46], [40, 100, -46], [-32, 32, -90]] },
    { name: 'TREETOPS', edge: 120, deep: 60, plats: [[-88, -20, -44], [20, 88, -44]] },
    { name: 'MOON BASE', edge: 145, deep: 38, plats: [] },
  ];

  function begin(p, act, face) {
    p.act = act; p.t = 0; p.chg = 0; p.hits = [];
    if (face) p.face = face;
    p.bufA = p.bufB = 0;
  }

  // Moves one fighter by one tick. Guests run this too, so their own controls feel instant.
  // `out` collects things only the real game acts on (sounds, projectiles).
  function step(p, inp, stage, out) {
    const F = FIGHTERS[p.char], S = STAGES[stage];
    const press = inp & ~p.prev;
    p.prev = inp;
    p.bufA = press & ATTACK ? 6 : Math.max(0, p.bufA - 1);
    p.bufB = press & SPECIAL ? 6 : Math.max(0, p.bufB - 1);
    p.bufJ = press & (UP | JUMP) ? 6 : Math.max(0, p.bufJ - 1);
    if (p.freeze > 0) { p.freeze--; return; }
    for (const k of ['inv', 'ledgeCd', 'drop']) if (p[k] > 0) p[k]--;
    const dir = (inp & RIGHT ? 1 : 0) - (inp & LEFT ? 1 : 0);

    // hanging on a ledge
    if (p.ledge) {
      const side = p.ledge;
      p.ledgeT++;
      const leave = () => { p.ledge = 0; p.ledgeCd = 24; p.bufA = p.bufB = p.bufJ = 0; };
      if (p.bufJ) { leave(); p.vy = -F.jump; p.vx = -side * 0.8; out.push(['jump', p.x, p.y]); }
      else if (p.ledgeT > 10 && (press & (ATTACK | SHIELD) || press & (side > 0 ? LEFT : RIGHT))) {
        leave(); p.x = side * (S.edge - 14); p.y = 0; p.ground = true; p.inv = 14;
      } else if (press & DOWN || press & (side > 0 ? RIGHT : LEFT) || p.ledgeT > 150) leave();
      return;
    }

    p.shielding = false;
    let floaty = false;
    if (p.ground) { p.jumps = 1; p.helpless = false; p.dodged = false; p.dashed = false; p.grabbed = false; }

    if (p.stun > 0) {
      p.stun--; p.vx = p.vx * 0.985 + dir * 0.035;
      if (p.ground) p.vx *= 0.9;
    } else if (p.dodge > 0) {
      p.dodge--; p.vx = p.ground ? (p.dodge > 5 ? p.ddir * 3 : 0) : p.vx * 0.95;
    } else if (p.act) {
      const M = MOVES[p.act];
      if (M.c && p.ground && p.t === M.s - 1 && inp & ATTACK && p.chg < 45) p.chg++;
      else p.t++;
      if (p.t === M.s) {
        if (p.act === 'nb') out.push(['shoot', p.x, p.y]);
        if (p.act === 'ub') { p.vy = -F.rise; p.vx = dir * 1.6; p.ground = false; p.jumps = 0; }
        if (p.act === 'sb') { p.vx = p.face * F.dash; p.dashed = true; }
        if (p.act === 'db' && !p.ground) p.vy = 5.5;
        if (M.d) out.push(['swing', p.x, p.y]);
      }
      const active = p.t >= M.s && p.t < M.s + M.a;
      if (p.act === 'sb' && active) { floaty = true; p.vy = 0; }
      else if (p.ground) p.vx *= 0.82;
      else p.vx += Math.max(-0.1, Math.min(0.1, dir * F.run * 0.9 - p.vx));
      if (p.t >= M.s + M.a + M.r) { if (p.act === 'ub' && !p.ground) p.helpless = true; p.act = ''; }
    } else {
      const top = F.run * (p.ground ? 1 : 0.92), acc = p.ground ? 0.35 : 0.16;
      p.vx += Math.max(-acc, Math.min(acc, dir * top - p.vx));
      if (dir && p.ground) p.face = dir;

      if (!p.helpless && p.bufB) {
        if (inp & UP) { begin(p, 'ub', dir); p.bufJ = 0; }
        else if (inp & DOWN) begin(p, 'db');
        else if (dir && !p.dashed) begin(p, 'sb', dir);
        else begin(p, 'nb', dir);
      } else if (!p.helpless && p.bufA) {
        const v = inp & UP ? 'up' : inp & DOWN ? 'down' : '';
        if (p.ground) begin(p, v || (dir ? 'side' : 'jab'), dir);
        else begin(p, v === 'up' ? 'uair' : v === 'down' ? 'dair' : dir ? 'fair' : 'nair', dir);
      } else if (inp & SHIELD && p.ground && p.shield > 5) {
        if (press & (LEFT | RIGHT)) { p.dodge = 22; p.ddir = dir; p.inv = Math.max(p.inv, 16); out.push(['jump', p.x, p.y]); }
        else if (press & DOWN) { p.dodge = 20; p.ddir = 0; p.inv = Math.max(p.inv, 16); }
        else { p.shielding = true; p.vx *= 0.7; }
      } else if (press & SHIELD && !p.ground && !p.dodged && !p.helpless) {
        p.dodged = true; p.dodge = 22; p.ddir = 0; p.inv = Math.max(p.inv, 18);
      }
      if (!p.act && !p.dodge && p.bufJ && !p.helpless && (p.ground || p.jumps > 0)) {
        if (!p.ground) p.jumps--;
        p.vy = p.ground ? -F.jump : -F.jump * 0.95;
        p.ground = false; p.shielding = false; p.bufJ = 0;
        out.push(['jump', p.x, p.y]);
      }
      if (!(inp & (UP | JUMP)) && p.vy < -2.6 && !p.helpless) p.vy += 0.25; // short hop
      if (press & DOWN) { if (p.ground && p.y < 0 && !p.shielding) { p.drop = 12; p.ground = false; } else if (!p.ground && p.vy > -1) p.vy = TUNE.fastFall; }
    }
    p.shield = p.shielding ? p.shield - 0.35 : Math.min(100, p.shield + 0.15);

    if (!floaty) {
      const cap = Math.max(TUNE.maxFall, p.vy);
      p.vy = Math.min(cap, p.vy + TUNE.gravity);
    }

    const oldX = p.x, oldY = p.y, was = p.ground;
    p.x += p.vx; p.y += p.vy;
    p.ground = false;
    const land = (y) => {
      if (p.stun > 0 && p.vy > 3) { p.y = y; p.vy *= -0.6; return; } // bounce when launched into the floor
      p.y = y; p.vy = 0; p.ground = true;
      if (p.act && MOVES[p.act].air) { p.act = 'land'; p.t = 0; }
      if (p.act === 'ub' && p.t > MOVES.ub.s) { p.act = 'land'; p.t = 0; }
      if (!was) out.push(['land', p.x, p.y]);
    };
    if (p.vy >= 0) {
      if (oldY <= 0.01 && p.y >= 0 && Math.abs(p.x) < S.edge + 4) land(0);
      else if (!p.drop && !(p.act === 'db' && !was)) for (const [l, r, y] of S.plats)
        if (oldY <= y + 0.01 && p.y >= y && p.x > l - 4 && p.x < r + 4) { land(y); break; }
    }
    // sides and underside of the solid stage
    if (p.y > 0.01 && p.y - TALL < S.deep && Math.abs(p.x) < S.edge + HALF) {
      if (Math.abs(oldX) >= S.edge + HALF - 0.5 || oldY - TALL < S.deep - 1) {
        const side = Math.sign(oldX) || 1;
        p.x = side * (S.edge + HALF); p.vx = p.stun > 0 ? -p.vx * 0.6 : 0;
      } else { p.y = S.deep + TALL; p.vy = Math.max(0, p.vy); }
    }
    // grab the ledge
    const past = Math.abs(p.x) - S.edge;
    if (!p.ground && !p.stun && !p.ledgeCd && !p.dodge && p.vy >= 0 && !(inp & DOWN) && (!p.act || p.act === 'ub')
      && past > 0 && past < 20 && p.y > 4 && p.y < 40) {
      const side = Math.sign(p.x);
      p.ledge = side; p.ledgeT = 0; p.x = side * (S.edge + 7); p.y = 20; p.vx = p.vy = 0;
      p.face = -side; p.act = ''; p.helpless = false; p.jumps = 1; p.dodged = p.dashed = false;
      if (!p.grabbed) p.inv = Math.max(p.inv, 30);
      p.grabbed = true; // only the first grab before landing is safe
    }
  }

  // The hitbox of a move in the world, or null when it is not dangerous right now.
  function hitbox(p) {
    const M = p.act && MOVES[p.act];
    if (!M || !M.d || p.t < M.s || p.t >= M.s + M.a) return null;
    const w = M.w * FIGHTERS[p.char].reach;
    return { x: p.x + p.face * M.x * FIGHTERS[p.char].reach - w / 2, y: p.y + M.y - M.h / 2, w, h: M.h };
  }

  function createGame(rand) {
    rand = rand || Math.random;
    const g = { stage: 0, players: [], shots: [], events: [], winner: -1, winTimer: 0, nextId: 1 };
    const ev = (...e) => { if (g.events.length < 60) g.events.push(e.map((v) => (typeof v === 'number' ? Math.round(v) : v))); };

    function spawn(p, x, y, inv) {
      Object.assign(p, {
        x, y, vx: 0, vy: 0, face: x > 0 ? -1 : 1, ground: false, jumps: 1, prev: 0, bufA: 0, bufB: 0, bufJ: 0,
        act: '', t: 0, chg: 0, hits: [], stun: 0, freeze: 0, helpless: false, shield: 100, shielding: false,
        dodge: 0, ddir: 0, dodged: false, dashed: false, inv, ledge: 0, ledgeT: 0, ledgeCd: 0, grabbed: false, drop: 0,
        pct: 0, dead: 0, by: -1,
      });
    }
    const start = (p) => { p.stocks = TUNE.stocks; spawn(p, [-80, 80, -28, 28][p.id], -20, 60); };

    g.add = (name, kind, char) => {
      if (g.players.length >= 4) return null;
      let id = 0;
      while (g.players.some((p) => p.id === id)) id++;
      const p = { id, name, kind, char: FIGHTERS[char] ? char : 0, queue: [], ack: 0, idle: 0, ai: { t: 0, input: 0 } };
      g.players.push(p);
      g.players.sort((a, b) => a.id - b.id);
      start(p);
      return p;
    };
    g.remove = (id) => { g.players = g.players.filter((p) => p.id !== id); g.shots = g.shots.filter((s) => s.owner !== id); };
    g.setBots = (want) => {
      const bots = () => g.players.filter((p) => p.kind === 'bot');
      const room = Math.min(want, 4 - (g.players.length - bots().length));
      while (bots().length > room) g.remove(bots().pop().id);
      while (bots().length < room) {
        const free = [0, 1, 2, 3].filter((c) => !g.players.some((p) => p.char === c));
        const c = free.length ? free[Math.floor(rand() * free.length)] : Math.floor(rand() * 4);
        g.add('CPU', 'bot', c);
      }
    };

    function hit(a, b, M, dir, power, freeze) {
      if (b.shielding) {
        b.shield -= M.d * 2.2 * power; b.vx = dir * 1.5; b.freeze = freeze;
        ev('block', b.x, b.y - 11);
        if (b.shield <= 0) { b.shield = 50; b.stun = 130; b.vy = -3; b.ground = false; b.shielding = false; ev('break', b.x, b.y - 11); }
        return;
      }
      b.pct = Math.min(999, b.pct + M.d * power);
      const kb = (M.b + b.pct * M.g) * power / FIGHTERS[b.char].weight;
      const r = M.ang * Math.PI / 180;
      b.vx = Math.cos(r) * kb * dir; b.vy = -Math.sin(r) * kb;
      if (b.ground && b.vy > 0) b.vy *= -0.8;
      b.stun = Math.round(8 + kb * 3.5); b.freeze = freeze;
      b.act = ''; b.dodge = 0; b.ledge = 0; b.helpless = false; b.ground = false; b.jumps = Math.max(b.jumps, 1); b.dashed = false;
      b.by = a.id;
      ev(kb > 6 ? 'smash' : 'hit', b.x, b.y - 11);
    }

    function control(p, inp) {
      if (p.dead || p.stocks <= 0) return;
      const out = [];
      step(p, inp, g.stage, out);
      for (const e of out) {
        if (e[0] !== 'shoot') { ev(...e); continue; }
        const s = FIGHTERS[p.char].shot;
        g.shots.push({ id: g.nextId++, char: p.char, owner: p.id, x: p.x + p.face * 14, y: p.y - 11, vx: p.face * s.v, vy: s.vy, life: s.life });
        ev('shot', p.x + p.face * 14, p.y - 11);
      }
    }

    function think(p) {
      const S = STAGES[g.stage], off = Math.abs(p.x) > S.edge - 2 && !p.ground;
      if (--p.ai.t > 0 && !off) return p.ai.input;
      const L = LEVELS[p.level || 3];
      p.ai.t = L.slow + Math.floor(rand() * L.extra); // reaction time
      let i = 0;
      const toMid = p.x > 0 ? LEFT : RIGHT;
      if (p.ledge) return (p.ai.input = p.prev ? 0 : rand() < 0.15 ? (rand() < 0.5 ? UP : toMid) : 0);
      if (off) {
        i = toMid;
        if (p.y > -10 && p.vy > 0) {
          if (p.jumps > 0) i |= p.prev & UP ? 0 : UP;
          else if (p.y > 25 && !p.helpless && !p.act) i |= UP | (p.prev & SPECIAL ? 0 : SPECIAL);
        }
        return (p.ai.input = i);
      }
      if (rand() < L.idle) return (p.ai.input = 0);
      let foe = null, best = 1e9;
      for (const q of g.players) if (q !== p && !q.dead && q.stocks > 0) {
        const d = Math.hypot(q.x - p.x, q.y - p.y) + (Math.abs(q.x) > S.edge ? 120 : 0);
        if (d < best) { best = d; foe = q; }
      }
      if (!foe) return (p.ai.input = 0);
      const dx = foe.x - p.x, dy = foe.y - p.y, ax = Math.abs(dx), to = dx > 0 ? RIGHT : LEFT;
      const roll = rand(), rest = p.prev & (ATTACK | SPECIAL); // must let go before pressing again
      if (hitbox(foe) && ax < 50 && Math.abs(dy) < 40 && p.ground && roll < 0.45) return (p.ai.input = SHIELD);
      if (ax < 34 && Math.abs(dy) < 26) {
        i = rest || roll > 0.72 ? (roll > 0.9 ? to : 0) : roll < 0.3 ? to | ATTACK : roll < 0.42 ? ATTACK : roll < 0.54 ? DOWN | ATTACK : roll < 0.62 ? DOWN | SPECIAL : to | ATTACK;
      } else if (ax < 26 && dy < -20 && dy > -75) i = rest ? 0 : p.ground && dy < -45 ? UP : UP | ATTACK;
      else if (ax < 18 && dy > 15 && !p.ground) i = DOWN | (rest ? 0 : ATTACK);
      else {
        i = Math.abs(foe.x) > S.edge && Math.abs(p.x) > S.edge - 30 ? 0 : to;
        if (dy < -30 && roll < 0.5) i |= UP;
        if (dy > 30 && p.ground && p.y < 0) i |= DOWN;
        if (!rest && ax > 90 && Math.abs(dy) < 20 && roll > 0.8) i = p.face === Math.sign(dx) ? SPECIAL : to;
        if (!rest && ax > 45 && ax < 85 && Math.abs(dy) < 16 && roll < 0.12) i = to | SPECIAL;
        if (roll > 0.5 && roll < 0.56) i |= UP;
      }
      if (i & UP && p.prev & UP) i &= ~UP;
      return (p.ai.input = i);
    }

    g.tick = () => {
      if (g.winner >= 0 && --g.winTimer <= 0) {
        const won = g.winner;
        g.winner = -1; g.shots = [];
        if (g.next) return g.next(won); // single player decides what comes after a fight
        g.stage = (g.stage + 1) % STAGES.length;
        g.players.forEach(start);
      }

      for (const p of g.players) {
        if (p.dead && --p.dead <= 0 && p.stocks > 0) spawn(p, 0, -140, TUNE.safeTicks);
        if (p.kind === 'net') {
          // Play each remote input exactly once, so the guest's prediction matches ours.
          const n = p.queue.length > 6 ? 2 : 1;
          for (let k = 0; k < n && p.queue.length; k++) { const q = p.queue.shift(); p.ack = q[0]; p.idle = 0; control(p, q[1]); }
          if (++p.idle > 20) control(p, 0);
        } else control(p, p.kind === 'bot' ? think(p) : p.input || 0);
      }

      const open = (b) => !b.dead && b.stocks > 0 && b.inv <= 0;
      const touches = (b, x, y, w, h) => x < b.x + HALF && x + w > b.x - HALF && y < b.y && y + h > b.y - TALL;
      for (const a of g.players) {
        const box = !a.dead && a.stocks > 0 && !a.freeze && hitbox(a);
        if (!box) continue;
        const M = MOVES[a.act];
        for (const b of g.players) {
          if (a === b || !open(b) || a.hits.includes(b.id) || !touches(b, box.x, box.y, box.w, box.h)) continue;
          a.hits.push(b.id);
          const freeze = 3 + Math.round(M.d / 3);
          hit(a, b, M, M.both ? Math.sign(b.x - a.x) || a.face : a.face, FIGHTERS[a.char].power * (1 + a.chg / 90), freeze);
          a.freeze = freeze;
          if (a.act === 'dair') a.vy = -2.5;
        }
      }

      g.shots = g.shots.filter((s) => {
        const D = FIGHTERS[s.char].shot, S = STAGES[g.stage];
        s.x += s.vx; s.y += s.vy; s.vy += D.grav;
        if (s.char === 0 && s.y > -4 && s.y < 8 && Math.abs(s.x) < S.edge) { s.y = -4; s.vy = -1.6; } // fireballs bounce
        if (--s.life <= 0 || (s.y > 1 && s.y < S.deep && Math.abs(s.x) < S.edge)) { ev('spark', s.x, s.y); return false; }
        const b = g.players.find((q) => q.id !== s.owner && open(q) && touches(q, s.x - 5, s.y - 5, 10, 10));
        const a = g.players.find((q) => q.id === s.owner);
        if (!b || !a) return !!a;
        hit(a, b, { ...D, ang: 40 }, Math.sign(s.vx), 1, 3);
        return false;
      });

      for (const p of g.players) {
        if (p.dead || p.stocks <= 0 || !(Math.abs(p.x) > BLAST.x || p.y > BLAST.bottom || (p.y < BLAST.top && p.stun > 0))) continue;
        if (g.winner < 0) p.stocks--;
        p.dead = TUNE.respawnTicks; p.ledge = 0;
        ev('ko', Math.max(-BLAST.x, Math.min(BLAST.x, p.x)), p.y, p.id);
      }
      const alive = g.players.filter((p) => p.stocks > 0);
      const humanOut = g.next && !alive.some((p) => p.kind === 'local'); // no need to watch the bots finish
      if (g.winner < 0 && g.players.length > 1 && (alive.length <= 1 || humanOut)) {
        g.winner = alive.length ? alive[0].id : g.players[0].id; g.winTimer = TUNE.winTicks; ev('win', 0, 0);
      }
      if (g.players.length === 1 && !alive.length) start(g.players[0]); // practising alone
    };

    g.snapshot = () => ({
      stage: g.stage, winner: g.winner, label: g.label, note: g.note && g.winner >= 0 ? g.note(g.winner) : undefined,
      players: g.players.map(({ queue, ai, idle, input, ...p }) => ({ ...p, hits: [...p.hits] })),
      shots: g.shots.map((s) => ({ ...s })),
    });
    return g;
  }

  root.Sim = { LEFT, RIGHT, UP, ATTACK, DOWN, SPECIAL, SHIELD, JUMP, TUNE, BLAST, FIGHTERS, MOVES, STAGES, step, hitbox, createGame };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
