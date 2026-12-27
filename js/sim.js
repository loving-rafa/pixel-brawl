// Fight rules. No drawing or networking here, so the host, the guests and the tests all share it.
// World units are pixels. The top of the main stage is y = 0, the middle is x = 0, and up is negative.
(function (root) {
  const { FIGHTERS, SHOTS } = typeof module !== 'undefined' ? require('./fighters.js') : root.Roster;
  const STAGES = typeof module !== 'undefined' ? require('./stages.js') : root.Stages;
  const LEFT = 1, RIGHT = 2, UP = 4, ATTACK = 8, DOWN = 16, SPECIAL = 32, SHIELD = 64, JUMP = 128;

  // ---- Easy things to tweak (60 ticks = 1 second) ----
  const TUNE = { stocks: 3, gravity: 0.22, maxFall: 3.4, fastFall: 5, respawnTicks: 60, safeTicks: 120, winTicks: 360 };
  // Bot skill: slowest reaction, extra random delay (ticks), chance to just stand there.
  const LEVELS = [null, { slow: 20, extra: 22, idle: 0.4 }, { slow: 11, extra: 14, idle: 0.2 }, { slow: 5, extra: 8, idle: 0 }, { slow: 3, extra: 4, idle: 0 }];
  const BLAST = { x: 290, top: -250, bottom: 190 }; // cross these lines and you lose a life

  // Options picked in the menu. A size stretches the map sideways; modes can be mixed.
  const SIZES = { small: 0.72, normal: 1, large: 1.4 };
  const MODES = {
    giant: ['GIANTS', 'everyone is huge'], tiny: ['TINY', 'everyone is small'],
    float: ['LOW GRAVITY', 'big floaty jumps'], turbo: ['TURBO', 'everything is faster'],
    jumps: ['JUMP PARTY', 'three extra jumps'], sudden: ['SUDDEN DEATH', 'start at 150% damage'],
    bombs: ['BOMB RAIN', 'bombs fall from the sky'], vampire: ['VAMPIRE', 'landing hits heals you'],
  };
  const sized = {};
  function stageOf(w) { // w is a game or a snapshot of one
    const k = SIZES[w.size] || 1, key = w.stage + ':' + k;
    if (sized[key]) return sized[key];
    const S = STAGES[w.stage], many = (list) => list && list.map((x) => Math.round(x * k));
    return (sized[key] = {
      ...S, blocks: S.blocks.map(many), plats: S.plats.map(([l, r, y]) => [...many([l, r]), y]),
      pads: many(S.pads), at: many(S.at), spawns: many(S.spawns || [-80, 80, -28, 28]), wall: BLAST.x + Math.round((k - 1) * 150),
    });
  }
  const HALF = 8, TALL = 22;                        // fighter body size

  // s startup, a active, r recovery (ticks). d damage, b base knockback, g growth per damage %,
  // ang launch angle, x/y/w/h hitbox centre and size, c can be charged, both hits both sides.
  // These are everyone's normal attacks. Specials live in fighters.js.
  const MOVES = {
    jab: { s: 3, a: 4, r: 8, d: 4, b: 1.8, g: 0.012, ang: 35, x: 16, y: -11, w: 24, h: 16 },
    side: { s: 9, a: 5, r: 17, d: 12, b: 2.6, g: 0.052, ang: 38, x: 19, y: -11, w: 30, h: 20, c: 1 },
    up: { s: 8, a: 6, r: 15, d: 10, b: 2.9, g: 0.05, ang: 85, x: 2, y: -30, w: 36, h: 26, c: 1, both: 1 },
    down: { s: 7, a: 6, r: 16, d: 9, b: 2.4, g: 0.044, ang: 28, x: 0, y: -5, w: 56, h: 14, c: 1, both: 1 },
    nair: { s: 3, a: 10, r: 8, d: 7, b: 2, g: 0.03, ang: 45, x: 0, y: -11, w: 40, h: 32, both: 1, air: 1 },
    fair: { s: 6, a: 5, r: 12, d: 10, b: 2.3, g: 0.042, ang: 40, x: 18, y: -11, w: 28, h: 24, air: 1 },
    uair: { s: 5, a: 5, r: 11, d: 8, b: 2.5, g: 0.04, ang: 82, x: 0, y: -30, w: 34, h: 24, both: 1, air: 1 },
    dair: { s: 9, a: 6, r: 16, d: 11, b: 2.2, g: 0.04, ang: -75, x: 0, y: 4, w: 22, h: 22, both: 1, air: 1 },
    land: { s: 0, a: 0, r: 6, d: 0 },
  };

  // Full move list per fighter. `slow` adds ticks to a heavy fighter's normal attacks, before and after.
  const LISTS = FIGHTERS.map((F) => {
    const list = { ...F.moves };
    for (const k in MOVES) list[k] = k === 'land' || !F.slow ? MOVES[k] : { ...MOVES[k], s: MOVES[k].s + F.slow, r: MOVES[k].r + F.slow * 2 };
    return list;
  });
  const moveOf = (p) => LISTS[p.char][p.act];
  const isActive = (p) => { const M = p.act && moveOf(p); return !!M && p.t >= M.s && p.t < M.s + M.a; };
  const sizeOf = (p) => (FIGHTERS[p.char].size || 1) * (p.mult || 1);

  // The solid block under or beside x (reach = how far past its edges still counts).
  const blockAt = (S, x, reach) => S.blocks.find(([l, r]) => x > l - reach && x < r + reach);

  function begin(p, act, face) {
    p.act = act; p.t = 0; p.chg = 0; p.hits = [];
    if (face) p.face = face;
    p.bufA = p.bufB = 0;
  }

  // Moves one fighter by one tick. Guests run this too, so their own controls feel instant.
  // `out` collects things only the real game acts on (sounds, projectiles).
  // `world` is the game (or snapshot): it says which stage, size and modes are on.
  function step(p, inp, world, out) {
    const F = FIGHTERS[p.char], S = stageOf(world), mods = world.mods, jumps = (F.jumps || 2) - 1 + (mods.jumps ? 3 : 0);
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
        leave(); p.x -= side * 21; p.y = 0; p.ground = true; p.inv = 14;
      } else if (press & DOWN || press & (side > 0 ? RIGHT : LEFT) || p.ledgeT > 150) leave();
      return;
    }

    p.shielding = false;
    let floaty = false;
    if (p.ground) { p.jumps = jumps; p.helpless = p.risen = p.dodged = p.dashed = false; p.grabbed = false; }

    if (p.stun > 0) {
      p.stun--; p.vx = p.vx * 0.985 + dir * 0.035;
      if (p.ground) p.vx *= S.ice ? 0.97 : 0.9;
    } else if (p.dodge > 0) {
      p.dodge--; p.vx = p.ground ? (p.dodge > 5 ? p.ddir * 3 : 0) : p.vx * 0.95;
    } else if (p.act) {
      const M = moveOf(p), before = p.t, held = inp & (MOVES[p.act] ? ATTACK : SPECIAL);
      if (M.c && (p.ground || M.ca) && p.t === M.s - 1 && held && p.chg < (M.cm || 45)) p.chg++;
      else if (M.stream && p.t === M.s && held && p.chg < M.cm) { if (++p.chg % M.stream === 0) out.push(['shoot', p.x, p.y]); }
      else p.t++;
      const now = p.t !== before;
      if (M.hop && now && p.t === 2 && p.ground) { p.vy = -M.hop; p.ground = false; }
      if (now && p.t === M.s) {
        if (M.shot) out.push(['shoot', p.x, p.y]);
        if (p.act === 'ub') { p.ground = false; p.jumps = 0; p.risen = true; }
        if (M.vy) { p.vy = -M.vy; p.vx = dir * 1.6; }
        if (M.vx) { p.vx = p.face * M.vx * (1 + p.chg / 60); p.dashed = true; if (M.dive && !p.ground) p.vy = M.dive; }
        if (M.aim) {
          const up = inp & UP ? -1 : inp & DOWN ? 1 : dir ? 0 : -1, len = Math.hypot(dir, up);
          p.vx = dir / len * M.aim; p.vy = up / len * M.aim;
        }
        if (M.lift && !p.ground) p.vy = -M.lift;
        if (M.plunge && !p.ground) p.vy = M.plunge;
        if (M.d) out.push(['swing', p.x, p.y]);
      }
      if (now && M.multi && p.t > M.s && (p.t - M.s) % M.multi === 0) p.hits = [];
      if (now && M.last && p.t === M.s + M.a - 4) p.hits = [];
      const active = p.t >= M.s && p.t < M.s + M.a;
      if (M.float && active) { floaty = true; if (M.vx) p.vy = 0; }
      else if (M.slide && active && p.ground) { if (!M.vx) p.vx += Math.max(-0.3, Math.min(0.3, dir * M.slide - p.vx)); }
      else if (M.vx && active) { /* keep the momentum */ }
      else if (p.ground) p.vx *= S.ice ? 0.96 : 0.82;
      else p.vx += Math.max(-0.1, Math.min(0.1, dir * (M.drift || F.run * 0.9) - p.vx));
      if (M.stall && p.t < M.s && !p.ground) p.vy = Math.min(p.vy, 0.3);
      if (M.hang && active && !p.ground) p.vy = Math.min(p.vy, 0.6);
      if (now && (M.aim || M.vx) && p.t === M.s + M.a) { p.vx *= 0.4; if (M.aim) p.vy *= 0.4; }
      if (p.t >= M.s + M.a + M.r) { if (p.act === 'ub' && !p.ground && !M.free) p.helpless = true; p.act = ''; }
    } else {
      const top = F.run * (p.ground ? 1 : 0.92), acc = p.ground ? (S.ice ? 0.07 : 0.35) : 0.16;
      p.vx += Math.max(-acc, Math.min(acc, dir * top - p.vx));
      if (dir && p.ground) p.face = dir;

      if (!p.helpless && p.bufB) {
        if (inp & UP) { if (!p.risen) { begin(p, 'ub', dir); p.bufJ = 0; } }
        else if (inp & DOWN) begin(p, 'db');
        else if (dir && !(p.dashed && F.moves.sb.vx)) begin(p, 'sb', dir);
        else if (!(p.dashed && F.moves.nb.vx)) begin(p, 'nb', dir);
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
      const cap = Math.max(F.fall || TUNE.maxFall, p.vy);
      p.vy = Math.min(cap, p.vy + TUNE.gravity * (S.grav || 1) * (mods.float ? 0.6 : 1));
    }

    const oldX = p.x, oldY = p.y, was = p.ground;
    p.x += p.vx + (was && S.belt && Math.abs(p.y) < 0.01 ? S.belt : 0); p.y += p.vy;
    p.ground = false;
    const land = (y) => {
      if (p.stun > 0 && p.vy > 3) { p.y = y; p.vy *= -0.6; return; } // bounce when launched into the floor
      if (S.pads && y === 0 && S.pads.some((x) => Math.abs(p.x - x) < 13)) {
        p.y = -0.02; p.vy = -7.2; p.jumps = jumps; p.helpless = p.risen = p.dashed = p.dodged = false;
        if (p.act === 'ub') p.act = '';
        out.push(['spring', p.x, p.y]);
        return;
      }
      p.y = y; p.vy = 0; p.ground = true;
      if (p.act && moveOf(p).air) { p.act = 'land'; p.t = 0; }
      if (p.act === 'ub' && p.t > moveOf(p).s) { p.act = 'land'; p.t = 0; }
      if (!was) out.push(['land', p.x, p.y]);
    };
    if (p.vy >= 0) {
      if (oldY <= 0.01 && p.y >= 0 && blockAt(S, p.x, 4)) land(0);
      else if (!p.drop && !(p.act && moveOf(p).plunge && p.t >= moveOf(p).s && !was)) for (const [l, r, y] of S.plats)
        if (oldY <= y + 0.01 && p.y >= y && p.x > l - 4 && p.x < r + 4) { land(y); break; }
    }
    // sides and underside of the solid ground
    const B = p.y > 0.01 && p.y - TALL < S.deep && blockAt(S, p.x, HALF);
    if (B) {
      const [l, r] = B;
      if (oldX <= l - HALF + 0.5 || oldX >= r + HALF - 0.5 || oldY - TALL < S.deep - 1) {
        p.x = oldX < (l + r) / 2 ? l - HALF : r + HALF; p.vx = p.stun > 0 ? -p.vx * 0.6 : 0;
      } else { p.y = S.deep + TALL; p.vy = Math.max(0, p.vy); }
    }
    // grab a ledge
    if (!p.ground && !p.stun && !p.ledgeCd && !p.dodge && p.vy >= 0 && !(inp & DOWN) && (!p.act || p.act === 'ub') && p.y > 4 && p.y < 40) {
      const near = blockAt(S, p.x, 20);
      if (near && !blockAt(S, p.x, 0)) {
        const side = p.x < near[0] ? -1 : 1;
        p.ledge = side; p.ledgeT = 0; p.x = side < 0 ? near[0] - 7 : near[1] + 7; p.y = 20; p.vx = p.vy = 0;
        p.face = -side; p.act = ''; p.helpless = false; p.jumps = jumps; p.dodged = p.dashed = p.risen = false;
        if (!p.grabbed) p.inv = Math.max(p.inv, 30);
        p.grabbed = true; // only the first grab before landing is safe
      }
    }
  }

  // The hitbox of a move in the world, or null when it is not dangerous right now.
  function hitbox(p) {
    if (!isActive(p)) return null;
    const M = moveOf(p);
    if (!M.d || p.t < M.s + (M.late || 0)) return null;
    const m = p.mult || 1, k = (MOVES[p.act] ? FIGHTERS[p.char].reach : 1) * m, w = M.w * k, h = M.h * m;
    return { x: p.x + p.face * M.x * k - w / 2, y: p.y + M.y * m - h / 2, w, h };
  }

  function createGame(rand, options) {
    rand = rand || Math.random;
    const g = { stage: 0, players: [], shots: [], events: [], winner: -1, winTimer: 0, nextId: 1, pick: -1, upNext: 0, hazard: null, hazardIn: 300, bombIn: 150, size: 'normal', mods: {}, ...options };
    const ev = (...e) => { if (g.events.length < 60) g.events.push(e.map((v) => (typeof v === 'number' ? Math.round(v) : v))); };

    function spawn(p, x, y, inv) {
      Object.assign(p, {
        x, y, vx: 0, vy: 0, face: x > 0 ? -1 : 1, ground: false, jumps: 1, prev: 0, bufA: 0, bufB: 0, bufJ: 0,
        act: '', t: 0, chg: 0, hits: [], stun: 0, freeze: 0, helpless: false, shield: 100, shielding: false,
        dodge: 0, ddir: 0, dodged: false, dashed: false, risen: false, inv, ledge: 0, ledgeT: 0, ledgeCd: 0, grabbed: false, drop: 0,
        pct: g.mods.sudden ? 150 : 0, mult: g.mods.giant ? 1.6 : g.mods.tiny ? 0.6 : 1, dead: 0, by: -1,
      });
    }
    const start = (p) => { p.stocks = TUNE.stocks; spawn(p, stageOf(g).spawns[p.id], -20, 60); };

    // pick -1 means a random map each match, otherwise always that one.
    const another = () => { const n = Math.floor(rand() * (STAGES.length - 1)); return g.pick >= 0 ? g.pick : n >= g.stage ? n + 1 : n; };
    g.choose = (pick) => { g.pick = pick; g.upNext = another(); };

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
        const free = FIGHTERS.map((_, c) => c).filter((c) => !g.players.some((p) => p.char === c));
        const c = free.length ? free[Math.floor(rand() * free.length)] : Math.floor(rand() * FIGHTERS.length);
        g.add('CPU', 'bot', c);
      }
    };

    function hit(a, b, M, dir, power, freeze, fromShot) {
      const B = b.act && isActive(b) ? moveOf(b) : null;
      if (B && B.counter) {
        b.t = B.s + B.a; b.inv = 14; ev('block', b.x, b.y - 11);
        if (!fromShot) { a.act = ''; hit(b, a, { d: Math.max(8, M.d * 1.3), b: 2.8, g: 0.044, ang: 40 }, Math.sign(a.x - b.x) || b.face, power, 8); }
        return;
      }
      if (B && B.armor && !b.shielding) { b.pct = Math.min(999, b.pct + M.d * power * 0.5); ev('block', b.x, b.y - 11); return; }
      if (M.light) { if (!b.shielding) b.pct = Math.min(999, b.pct + M.d); ev('spark', b.x, b.y - 11); return; }
      if (b.shielding) {
        b.shield -= M.d * 2.2 * power * (M.crack || 1); b.vx = dir * 1.5; b.freeze = freeze;
        ev('block', b.x, b.y - 11);
        if (b.shield <= 0) { b.shield = 50; b.stun = 130; b.vy = -3; b.ground = false; b.shielding = false; ev('break', b.x, b.y - 11); }
        return;
      }
      b.pct = Math.min(999, b.pct + M.d * power);
      if (g.mods.vampire && a.pct > 0) a.pct = Math.max(0, a.pct - M.d * power * 0.4);
      const kb = (M.b + b.pct * M.g) * power / FIGHTERS[b.char].weight;
      const r = M.ang * Math.PI / 180;
      b.vx = Math.cos(r) * kb * dir; b.vy = -Math.sin(r) * kb;
      if (b.ground && b.vy > 0) b.vy *= -0.8;
      b.stun = Math.round(8 + kb * 3.5); b.freeze = freeze;
      b.act = ''; b.dodge = 0; b.ledge = 0; b.helpless = false; b.ground = false; b.jumps = Math.max(b.jumps, 1); b.dashed = b.risen = false;
      b.by = a.id;
      ev(kb > 6 ? 'smash' : 'hit', b.x, b.y - 11);
    }

    function control(p, inp) {
      if (p.dead || p.stocks <= 0) return;
      const out = [];
      step(p, inp, g, out);
      for (const e of out) {
        if (e[0] !== 'shoot') { ev(...e); continue; }
        const kind = moveOf(p).shot, s = SHOTS[kind], full = moveOf(p).c ? p.chg / moveOf(p).cm : 0;
        const v = s.v * (s.chargeSpeed ? 1 + full * 0.9 : 1), pow = 1 + full * (s.chargeSize ? 3.2 : 1);
        g.shots.push({ id: g.nextId++, kind, owner: p.id, x: p.x + (s.v ? p.face * 14 : 0), y: p.y - 11, vx: p.face * v, vy: s.vy + (kind === 'flame' ? rand() - 0.5 : 0), life: s.life, pow, r: s.r * (s.chargeSize ? 1 + full * 1.8 : 1) });
        ev('shot', p.x + p.face * 14, p.y - 11);
      }
    }

    function think(p) {
      const S = stageOf(g), over = blockAt(S, p.x, -2), off = !p.ground && !over && !S.plats.some(([l, r, y]) => p.x > l && p.x < r && p.y <= y);
      if (--p.ai.t > 0 && !off) return p.ai.input;
      const L = LEVELS[p.level || 3];
      p.ai.t = L.slow + Math.floor(rand() * L.extra); // reaction time
      let i = 0;
      const gap = ([l, r]) => Math.max(l - p.x, p.x - r), home = [...S.blocks].sort((a, b) => gap(a) - gap(b))[0];
      const toMid = p.x > (home[0] + home[1]) / 2 ? LEFT : RIGHT;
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
      if (g.hazard && Math.abs(p.x - g.hazard.x) < 26) return (p.ai.input = p.x > g.hazard.x && over && over[1] - p.x > 20 || p.x < g.hazard.x && over && p.x - over[0] < 20 ? RIGHT : LEFT);
      let foe = null, best = 1e9;
      for (const q of g.players) if (q !== p && !q.dead && q.stocks > 0) {
        const d = Math.hypot(q.x - p.x, q.y - p.y) + (blockAt(S, q.x, 0) ? 0 : 120);
        if (d < best) { best = d; foe = q; }
      }
      if (!foe) return (p.ai.input = 0);
      const dx = foe.x - p.x, dy = foe.y - p.y, ax = Math.abs(dx), to = dx > 0 ? RIGHT : LEFT;
      const roll = rand(), rest = p.prev & (ATTACK | SPECIAL); // must let go before pressing again
      if (hitbox(foe) && ax < 50 && Math.abs(dy) < 40 && p.ground && roll < 0.45) return (p.ai.input = SHIELD);
      if (ax < 34 && Math.abs(dy) < 26) {
        i = rest || roll > 0.72 ? (roll > 0.9 ? to : 0) : roll < 0.3 ? to | ATTACK : roll < 0.42 ? ATTACK : roll < 0.54 ? DOWN | ATTACK : roll < 0.62 ? DOWN | SPECIAL : roll < 0.65 ? SPECIAL : to | ATTACK;
      } else if (ax < 26 && dy < -20 && dy > -75) i = rest ? 0 : p.ground && dy < -45 ? UP : UP | ATTACK;
      else if (ax < 18 && dy > 15 && !p.ground) i = DOWN | (rest ? 0 : ATTACK);
      else {
        i = !blockAt(S, foe.x, 0) && !blockAt(S, p.x + Math.sign(dx) * 30, 0) && S.blocks.length < 2 ? 0 : to;
        if (p.ground && p.y === 0 && !blockAt(S, p.x + Math.sign(dx) * 14, 0)) i |= UP; // hop over gaps
        if (dy < -30 && roll < 0.5) i |= UP;
        if (dy > 30 && p.ground && p.y < 0) i |= DOWN;
        const near = FIGHTERS[p.char].near;
        if (!rest && (near ? ax < 75 : ax > 70) && Math.abs(dy) < 20 && roll > 0.8) i = p.face === Math.sign(dx) ? SPECIAL : to;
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
        g.hazard = null; g.hazardIn = 300;
        if (g.next) return g.next(won); // single player decides what comes after a fight
        g.stage = g.upNext;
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
      const touches = (b, x, y, w, h) => { const z = sizeOf(b); return x < b.x + HALF * z && x + w > b.x - HALF * z && y < b.y && y + h > b.y - TALL * z; };
      const canHit = (p) => !p.dead && p.stocks > 0;
      for (const a of g.players) { // Kippy's gulp drags people in
        const M = canHit(a) && isActive(a) && moveOf(a);
        if (M && M.pull) for (const b of g.players) {
          const d = (b.x - a.x) * a.face;
          if (a !== b && open(b) && !b.shielding && d > 6 && d < M.pull && Math.abs(b.y - a.y) < 34) b.vx = -a.face * 2.1;
        }
      }
      for (const a of g.players) {
        const box = !a.dead && a.stocks > 0 && !a.freeze && hitbox(a);
        if (!box) continue;
        const base = moveOf(a), M = base.last && a.t >= base.s + base.a - 4 ? { ...base, ...base.last } : base;
        for (const b of g.players) {
          if (a === b || !open(b) || a.hits.includes(b.id) || !touches(b, box.x, box.y, box.w, box.h)) continue;
          a.hits.push(b.id);
          const freeze = M.multi && !(base.last && M.d === base.last.d) ? 1 : 3 + Math.round(M.d / 3);
          let power = FIGHTERS[a.char].power * (1 + a.chg / 90);
          if (FIGHTERS[a.char].tip) power *= Math.abs(b.x - a.x) > 27 ? 1.22 : 0.9; // the tip of the sword hurts most
          hit(a, b, M, M.both ? Math.sign(b.x - a.x) || a.face : a.face, power, freeze);
          if (!a.act) break; // countered
          a.freeze = freeze;
          if (a.act === 'dair') a.vy = -2.5;
        }
      }

      g.shots = g.shots.filter((s) => {
        const D = SHOTS[s.kind], S = stageOf(g);
        const a = s.owner < 0 ? { id: -1, x: s.x } : g.players.find((q) => q.id === s.owner);
        if (!a) return false;
        const aim = { ...D, ang: 40 };
        const explode = () => {
          ev('boom', s.x, s.y);
          for (const q of g.players) if (q.id !== s.owner && open(q) && touches(q, s.x - D.boom, s.y - D.boom, D.boom * 2, D.boom * 2))
            hit(a, q, { ...aim, ang: 60 }, Math.sign(q.x - s.x) || 1, s.pow, 5, true);
          return false;
        };
        if (D.home) {
          let foe = null, best = 1e9;
          for (const q of g.players) if (q.id !== s.owner && canHit(q)) { const d = Math.hypot(q.x - s.x, q.y - 11 - s.y); if (d < best) { best = d; foe = q; } }
          if (foe) s.vy = Math.max(-1.4, Math.min(1.4, s.vy + Math.sign(foe.y - 11 - s.y) * D.home));
        }
        if (D.back) s.vx -= Math.sign(D.back) * (s.dir = s.dir || Math.sign(s.vx)) * D.back;
        s.x += s.vx; s.y += s.vy; s.vy += D.grav;
        if ((D.bounce || D.rest) && s.vy > 0 && s.y > -s.r && s.y < 9 && blockAt(S, s.x, 0)) { s.y = -s.r; s.vy = D.bounce ? -D.bounce : 0; }
        if (--s.life <= 0) { if (D.boom) return explode(); return false; }
        if (s.y > 1 && s.y < S.deep && blockAt(S, s.x, 0)) { if (D.boom) return explode(); ev('spark', s.x, s.y); return false; }
        for (const q of g.players) {
          const M = q.id !== s.owner && canHit(q) && isActive(q) && moveOf(q), box = M && M.reflect && hitbox(q);
          if (!box || s.x < box.x - 6 || s.x > box.x + box.w + 6 || s.y < box.y - 6 || s.y > box.y + box.h + 6) continue;
          s.owner = q.id; s.vx *= -1.3; s.vy *= -1; s.dir = 0; s.life = D.life; s.pow *= 1.2;
          ev('block', s.x, s.y);
          return true;
        }
        const b = g.players.find((q) => q.id !== s.owner && open(q) && touches(q, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2));
        if (!b) return true;
        if (D.boom) return explode();
        hit(a, b, aim, Math.sign(s.vx) || 1, s.pow, D.d < 2 ? 0 : 3, true);
        return false;
      });

      if (g.mods.bombs && g.winner < 0 && --g.bombIn <= 0) {
        g.bombIn = 70 + Math.floor(rand() * 60);
        const reach = stageOf(g).wall - 150;
        g.shots.push({ id: g.nextId++, kind: 'bomb', owner: -1, x: (rand() * 2 - 1) * reach, y: -210, vx: rand() - 0.5, vy: 0, life: 200, pow: 1.1, r: 5 });
      }

      // map hazards: a warning first, then a strike
      const S = stageOf(g);
      if (S.hazard && g.winner < 0) {
        if (g.hazard) {
          const h = g.hazard;
          h.t++;
          if (h.t === 75) ev(h.kind === 'bolt' ? 'thunder' : 'boom', h.x, -8);
          if (h.t >= 75 && h.t < 100) for (const b of g.players)
            if (open(b) && !h.hits.includes(b.id) && touches(b, h.x - 14, h.kind === 'lava' ? -110 : -300, 28, h.kind === 'lava' ? 110 : 300)) {
              h.hits.push(b.id);
              hit({ id: -1, x: h.x }, b, { d: 12, b: 2.8, g: 0.03, ang: 78 }, Math.sign(b.x - h.x) || 1, 1, 5, true);
            }
          if (h.t > 105) g.hazard = null;
        } else if (--g.hazardIn <= 0) {
          g.hazardIn = S.every; g.hazard = { kind: S.hazard, x: S.at[Math.floor(rand() * S.at.length)], t: 0, hits: [] };
        }
      }

      for (const p of g.players) {
        if (p.dead || p.stocks <= 0 || !(Math.abs(p.x) > stageOf(g).wall || p.y > BLAST.bottom || (p.y < BLAST.top && p.stun > 0))) continue;
        if (g.winner < 0) p.stocks--;
        p.dead = TUNE.respawnTicks; p.ledge = 0;
        ev('ko', Math.max(-stageOf(g).wall, Math.min(stageOf(g).wall, p.x)), p.y, p.id);
      }
      const alive = g.players.filter((p) => p.stocks > 0);
      const humanOut = g.next && !alive.some((p) => p.kind === 'local'); // no need to watch the bots finish
      if (g.winner < 0 && g.players.length > 1 && (alive.length <= 1 || humanOut)) {
        g.winner = alive.length ? alive[0].id : g.players[0].id; g.winTimer = TUNE.winTicks; g.upNext = another(); ev('win', 0, 0);
      }
      if (g.players.length === 1 && !alive.length) start(g.players[0]); // practising alone
    };

    g.snapshot = () => ({
      stage: g.stage, size: g.size, mods: g.mods, upNext: g.upNext, hazard: g.hazard && { kind: g.hazard.kind, x: g.hazard.x, t: g.hazard.t }, winner: g.winner, label: g.label, note: g.note && g.winner >= 0 ? g.note(g.winner) : undefined,
      players: g.players.map(({ queue, ai, idle, input, ...p }) => ({ ...p, hits: [...p.hits] })),
      shots: g.shots.map((s) => ({ ...s })),
    });
    return g;
  }

  root.Sim = { LEFT, RIGHT, UP, ATTACK, DOWN, SPECIAL, SHIELD, JUMP, TUNE, BLAST, SIZES, MODES, stageOf, FIGHTERS, MOVES, SHOTS, STAGES, moveOf, isActive, sizeOf, blockAt, step, hitbox, createGame };
  if (typeof module !== 'undefined') module.exports = root.Sim;
})(typeof window !== 'undefined' ? window : globalThis);
