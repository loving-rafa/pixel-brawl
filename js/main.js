// Menus, controls and the main loop.
(function () {
  const { LEFT, RIGHT, UP, DOWN, ATTACK, SPECIAL, SHIELD, JUMP, FIGHTERS } = Sim;
  const $ = (id) => document.getElementById(id);
  const clean = (s) => String(s).toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim().slice(0, 8) || 'PLAYER';

  let mode = 'menu';           // menu | local | host | guest
  let game = Sim.createGame(); // the real game (everyone except guests)
  let locals = [], net = null, bots = 1, attempt = 0, char = 0, char2 = 1, map = -1, size = 'normal', mods = {};
  let guest = null;            // guest-only: { id, snaps, me, pending, seq, out }
  game.setBots(4);             // bots brawl behind the menu

  // ---- controls ----
  const LEFT_HAND = { KeyA: LEFT, KeyD: RIGHT, KeyW: UP, KeyS: DOWN, Space: JUMP, KeyF: ATTACK, KeyG: SPECIAL, KeyH: SHIELD };
  const RIGHT_HAND = { ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: UP, ArrowDown: DOWN, KeyI: ATTACK, KeyO: SPECIAL, KeyP: SHIELD };
  const SOLO = { ...LEFT_HAND, ...RIGHT_HAND };
  const down = new Set();
  let touch = 0;
  const read = (keys) => { let i = 0; for (const k in keys) if (down.has(k)) i |= keys[k]; return i; };
  // Game controllers: stick or d-pad, A attack, B special, X/Y jump, shoulders shield.
  function pad(n) {
    const g = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean)[n];
    if (!g) return 0;
    const b = (...list) => list.some((k) => g.buttons[k] && g.buttons[k].pressed), [x, y] = g.axes;
    return (x < -.45 || b(14) ? LEFT : 0) | (x > .45 || b(15) ? RIGHT : 0) | (y < -.6 || b(12) ? UP : 0) | (y > .6 || b(13) ? DOWN : 0)
      | (b(0) ? ATTACK : 0) | (b(1) ? SPECIAL : 0) | (b(2, 3) ? JUMP : 0) | (b(4, 5, 6, 7) ? SHIELD : 0);
  }
  const mine = () => read(SOLO) | touch | pad(0);
  addEventListener('keydown', (e) => {
    View.unlockSound();
    if (mode === 'menu' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyC') { if (!e.repeat) toggleControls(); return; }
    if (SOLO[e.code]) { down.add(e.code); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => { down.clear(); touch = 0; });
  addEventListener('pointerdown', () => View.unlockSound());
  for (const b of $('touch').querySelectorAll('button')) {
    const bit = +b.dataset.bit;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); touch |= bit; });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { touch &= ~bit; });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ---- screens ----
  const status = (s) => { $('status').textContent = s; };
  function busy(on) { for (const b of $('menu').querySelectorAll('button')) b.disabled = on; }
  // Controls panel: corner button or the C key. The choice is remembered.
  let controlsOn = !matchMedia('(pointer: coarse)').matches;
  try { const v = localStorage.getItem('pb-controls'); if (v) controlsOn = v === '1'; } catch (e) {}
  function showControls() {
    const two = mode === 'local' && locals.length === 2;
    const lines = two
      ? [['P1', 'Move', 'WASD', 'Attack', 'F', 'Special', 'G', 'Shield', 'H'], ['P2', 'Move', 'Arrows', 'Attack', 'I', 'Special', 'O', 'Shield', 'P']]
      : [['', 'Move', 'WASD / arrows', 'Attack', 'F / I', 'Special', 'G / O', 'Shield', 'H / P']];
    $('keys').replaceChildren(...lines.map(([who, ...pairs]) => {
      const line = document.createElement('div');
      if (who) line.append(who + ': ');
      for (let i = 0; i < pairs.length; i += 2) {
        const key = document.createElement('b'), item = document.createElement('span');
        key.textContent = pairs[i + 1]; item.append(pairs[i] + ' ', key); line.append(item);
      }
      return line;
    }));
    $('controls').hidden = false;
    $('keys').hidden = !controlsOn;
    $('controlsBtn').textContent = (controlsOn ? 'Hide' : 'Show') + ' controls (C)';
    $('controlsBtn').setAttribute('aria-expanded', controlsOn);
  }
  function toggleControls() {
    controlsOn = !controlsOn;
    try { localStorage.setItem('pb-controls', controlsOn ? '1' : '0'); } catch (e) {}
    showControls();
  }
  $('controlsBtn').onclick = () => { toggleControls(); $('controlsBtn').blur(); };
  // Map size and special modes. The host's choices apply to everyone in the room.
  const options = () => ({ size, mods: { ...mods } });
  function saveOptions() { try { localStorage.setItem('pb-options', JSON.stringify(options())); } catch (e) {} }
  function setSize(s) {
    size = s; saveOptions();
    for (const b of $('sizes').children) b.setAttribute('aria-pressed', b.dataset.size === size);
    setMap(map);
  }
  function toggleMode(m) {
    if (mods[m]) delete mods[m]; else mods[m] = 1;
    if (mods[m] && m === 'giant') delete mods.tiny;
    if (mods[m] && m === 'tiny') delete mods.giant;
    showModes(); saveOptions();
  }
  function showModes() { for (const b of $('modes').children) b.setAttribute('aria-pressed', !!mods[b.dataset.mode]); }
  function buildOptions() {
    try {
      const o = JSON.parse(localStorage.getItem('pb-options') || '{}');
      if (Object.hasOwn(Sim.SIZES, o.size)) size = o.size;
      for (const m in Sim.MODES) if (o.mods && o.mods[m]) mods[m] = 1;
    } catch (e) {}
    for (const s in Sim.SIZES) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.size = s; b.textContent = s; b.onclick = () => setSize(s);
      $('sizes').append(b);
    }
    for (const m in Sim.MODES) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.mode = m; b.textContent = Sim.MODES[m][0]; b.title = Sim.MODES[m][1]; b.onclick = () => toggleMode(m);
      $('modes').append(b);
    }
    showModes(); setSize(size);
  }

  // Map picker: -1 is random. During a match it changes which map comes next.
  const mapName = () => (map < 0 ? 'Random' : Sim.STAGES[map].name);
  function setMap(n) {
    const count = Sim.STAGES.length;
    map = (n + 1 + count + 1) % (count + 1) - 1;
    try { localStorage.setItem('pb-map', map); } catch (e) {}
    $('mapName').textContent = mapName();
    $('mapAbout').textContent = map < 0 ? 'a surprise each match' : Sim.STAGES[map].about || 'no tricks';
    const c = $('mapPic').getContext('2d');
    if (map >= 0) c.drawImage(View.preview(map, size), 0, 0);
    else Sim.STAGES.slice(0, 9).forEach((_, i) => c.drawImage(View.preview(i, size), i % 3 * 40, Math.floor(i / 3) * 23, 40, 23));
    if (mode !== 'menu' && mode !== 'guest') { game.choose(map); showBar(); }
  }
  $('mapPrev').onclick = () => setMap(map - 1);
  $('mapNext').onclick = () => setMap(map + 1);
  $('nextMap').onclick = () => { setMap(map + 1); $('nextMap').blur(); };

  function showBar() {
    $('nextMap').hidden = mode === 'guest' || !!game.next;
    $('nextMap').textContent = 'Next map: ' + mapName();
    $('room').hidden = mode !== 'host';
    $('bots').hidden = mode === 'guest' || !!game.next;
    $('bots').textContent = 'Bots: ' + bots;
    $('p2').hidden = !(mode === 'local' && locals.length === 2);
    showControls();
    $('p2').textContent = 'P2: ' + FIGHTERS[char2].name;
    $('mute').textContent = View.muted ? 'Sound: off' : 'Sound: on';
  }
  function enter(m) {
    mode = m; status(''); busy(false);
    down.clear();
    $('menu').hidden = true; $('bar').hidden = false;
    $('touch').hidden = !matchMedia('(pointer: coarse)').matches;
    if (document.activeElement) document.activeElement.blur();
    showBar();
  }
  function toMenu(message) {
    attempt++;
    if (net) net.close();
    net = null; guest = null; locals = [];
    game = Sim.createGame(); game.setBots(4);
    mode = 'menu'; busy(false); status(message || '');
    $('menu').hidden = false; $('bar').hidden = true; $('touch').hidden = true; $('controls').hidden = true;
  }
  function newGame(names) {
    game = Sim.createGame(null, options());
    game.choose(map); game.stage = game.upNext; game.choose(map);
    locals = names.map((n, i) => game.add(n, 'local', i ? char2 : char));
    game.setBots(bots);
  }
  const myName = () => { const n = clean($('name').value); try { localStorage.setItem('pb-name', n); } catch (e) {} return n; };

  // Single player: five fights, each harder than the last. Lose and you retry the same fight.
  $('arcade').onclick = () => {
    const name = myName(), rivals = FIGHTERS.map((_, c) => c).filter((c) => c !== char).sort(() => Math.random() - .5);
    const fights = [
      { chars: [rivals[0]], level: 1 },
      { chars: [rivals[1]], level: 2 },
      { chars: [rivals[2], rivals[3]], level: 2 },
      { chars: [rivals[4]], level: 3 },
      { chars: [char], level: 4, name: 'SHADOW' }, // last fight: yourself
    ];
    let round = 0;
    const maps = Sim.STAGES.map((_, i) => i).sort(() => Math.random() - .5);
    const isMe = (id) => locals[0] && id === locals[0].id;
    function fight() {
      const f = fights[round];
      game = Sim.createGame(null, options());
      game.stage = maps[round];
      locals = [game.add(name, 'local', char)];
      for (const c of f.chars) game.add(f.name || FIGHTERS[c].name, 'bot', c).level = f.level;
      game.label = 'FIGHT ' + (round + 1) + ' OF ' + fights.length;
      game.note = (id) => (!isMe(id) ? 'TRY AGAIN!' : round + 1 === fights.length ? 'YOU BEAT THE GAME!' : 'GET READY FOR FIGHT ' + (round + 2));
      game.next = (id) => {
        if (isMe(id) && ++round === fights.length) return toMenu('You beat all ' + fights.length + ' fights! Try another fighter.');
        fight();
      };
    }
    fight(); enter('local');
  };
  $('solo').onclick = () => { bots = 1; newGame([myName()]); enter('local'); };
  $('couch').onclick = () => { bots = 0; newGame([myName(), 'P2']); enter('local'); };

  $('host').onclick = async () => {
    const mine = ++attempt, name = myName();
    busy(true); status('Opening a room...');
    try {
      const n = await Net.host({
        join(who, pick) {
          if (game.players.length >= 4) { const b = game.players.filter((p) => p.kind === 'bot').pop(); if (!b) return -1; game.remove(b.id); }
          const p = game.add(clean(who), 'net', pick);
          game.setBots(bots);
          return p.id;
        },
        input(id, list) {
          const p = game.players.find((q) => q.id === id);
          if (p) for (const q of list.slice(0, 20))
            if (Array.isArray(q) && Number.isInteger(q[0]) && Number.isInteger(q[1]) && p.queue.length < 40) p.queue.push([q[0], q[1] & 255]);
        },
        leave(id) { game.remove(id); game.setBots(bots); },
      });
      if (mine !== attempt) return n.close();
      net = n; bots = 0; newGame([name]); enter('host');
      $('room').textContent = 'Room ' + n.code + ' - copy invite';
    } catch (e) { if (mine === attempt) toMenu(e.message); }
  };

  $('joinForm').onsubmit = async (e) => {
    e.preventDefault();
    const code = $('code').value.toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 5) return status('Room codes are 5 letters.');
    const mine = ++attempt, name = myName();
    busy(true); status('Joining ' + code + '...');
    const g = { id: -1, snaps: [], me: null, pending: [], seq: 0, out: [] };
    try {
      const n = await Net.join(code, name, char, {
        state: (m) => receive(g, m),
        lost: (why) => { if (guest === g) toMenu(why); },
      });
      if (mine !== attempt) return n.close();
      net = n; g.id = n.id; guest = g; enter('guest');
    } catch (err) { if (mine === attempt) toMenu(err.message); }
  };

  $('room').onclick = async () => {
    // A link only helps friends if the game is on a real website, not this computer.
    const shared = location.protocol === 'https:' && !/^(localhost|127\.)/.test(location.hostname);
    const invite = shared ? location.origin + location.pathname + '?room=' + net.code : net.code;
    const label = 'Room ' + net.code;
    try { await navigator.clipboard.writeText(invite); $('room').textContent = label + ' - copied!'; }
    catch (e) { $('room').textContent = label; }
    setTimeout(() => { if (mode === 'host') $('room').textContent = label + ' - copy invite'; }, 1500);
    $('room').blur();
  };
  $('bots').onclick = () => { bots = (bots + 1) % 4; game.setBots(bots); showBar(); $('bots').blur(); };
  $('p2').onclick = () => { char2 = (char2 + 1) % FIGHTERS.length; locals[1].char = char2; showBar(); $('p2').blur(); };
  $('mute').onclick = () => { View.toggleMute(); showBar(); $('mute').blur(); };
  $('leave').onclick = () => toMenu();
  addEventListener('pagehide', () => { if (net) net.close(); });

  // ---- guest side ----
  function receive(g, m) {
    g.snaps.push({ at: performance.now(), s: m.s });
    if (g.snaps.length > 20) g.snaps.shift();
    if (guest === g) View.play(m.e);
    // Take the host's word for where we are, then replay the inputs it has not seen yet.
    const me = m.s.players.find((p) => p.id === g.id);
    if (!me) return;
    g.me = { ...me, hits: [...me.hits] };
    g.pending = g.pending.filter((q) => q[0] > me.ack);
    if (!me.dead && me.stocks > 0) for (const q of g.pending) Sim.step(g.me, q[1], m.s, []);
  }
  function guestTick() {
    const inp = mine(), q = [++guest.seq, inp];
    guest.pending.push(q); guest.out.push(q);
    if (guest.pending.length > 120) guest.pending.shift();
    if (guest.me && !guest.me.dead && guest.me.stocks > 0) Sim.step(guest.me, inp, guest.snaps[guest.snaps.length - 1].s, []);
    if (guest.out.length >= 2) { net.send({ t: 'i', q: guest.out }); guest.out = []; }
  }
  // Everyone else is drawn slightly in the past, blended between two host updates.
  function guestView() {
    const { snaps } = guest;
    if (!snaps.length) return null;
    const t = performance.now() - 80;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].at > t) i--;
    const A = snaps[i], B = snaps[i + 1] || A;
    const k = B === A ? 0 : Math.max(0, Math.min(1, (t - A.at) / (B.at - A.at)));
    const blend = (list, next) => list.map((a) => {
      const b = next.find((q) => q.id === a.id);
      if (!b || Math.abs(b.x - a.x) > 60 || Math.abs(b.y - a.y) > 60) return a;
      return { ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    });
    const now = snaps[snaps.length - 1].s;
    return {
      stage: now.stage, size: now.size, mods: now.mods, upNext: now.upNext, hazard: now.hazard, winner: now.winner,
      players: blend(A.s.players, B.s.players).map((p) => (p.id === guest.id && guest.me ? guest.me : p)),
      shots: blend(A.s.shots, B.s.shots),
    };
  }

  // ---- main loop, 60 ticks a second ----
  let frame = 0, outbox = [];
  function tick() {
    if (mode === 'guest') return guestTick();
    if (locals.length === 1) locals[0].input = mine();
    if (locals.length === 2) { locals[0].input = read(LEFT_HAND) | touch | pad(0); locals[1].input = read(RIGHT_HAND) | pad(1); }
    game.tick();
    if (mode !== 'menu') View.play(game.events);
    if (mode === 'host') {
      outbox.push(...game.events);
      if (++frame % 2 === 0) { net.send({ t: 's', s: game.snapshot(), e: outbox }); outbox = []; }
    }
    game.events = [];
  }
  let last = performance.now(), owed = 0;
  function pump() {
    const now = performance.now();
    const world = mode === 'guest' ? guest.snaps.length && guest.snaps[guest.snaps.length - 1].s : game;
    const speed = world && world.mods.turbo ? 1.35 : 1;
    owed = Math.min(owed + (now - last) * 60 / 1000 * speed, 12); last = now;
    while (owed >= 1) { owed--; tick(); }
  }
  // A worker keeps time even when the host switches tabs, so friends do not freeze.
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 8)'])));
    w.onmessage = pump;
  } catch (e) { setInterval(pump, 8); }

  function render() {
    const s = mode === 'guest' ? guestView() : game.snapshot();
    if (s) View.draw(s, mode === 'guest' ? guest.id : locals.length ? locals[0].id : -1);
    requestAnimationFrame(render);
  }
  render();

  // Save the game for offline play (only possible on a real website, not a double-clicked file).
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

  try { $('name').value = localStorage.getItem('pb-name') || ''; } catch (e) {}
  try { char = Math.min(FIGHTERS.length - 1, Math.max(0, +localStorage.getItem('pb-fighter') || 0)); } catch (e) {}
  FIGHTERS.forEach((f, i) => {
    const b = document.createElement('button');
    b.append(View.portrait(i), f.name);
    b.type = 'button';
    b.onclick = () => {
      char = i; try { localStorage.setItem('pb-fighter', i); } catch (e) {}
      [...$('fighters').children].forEach((c, k) => c.setAttribute('aria-pressed', k === char));
      const list = f.specials.map((move, n) => {
        const line = document.createElement('span'), key = document.createElement('b');
        key.textContent = ['G', 'Side+G', 'Up+G', 'Down+G'][n]; line.append(key, ' ' + move); return line;
      });
      const title = document.createElement('strong'); title.textContent = f.name + ': ' + f.desc;
      $('moves').replaceChildren(title, ...list);
    };
    $('fighters').append(b);
  });
  $('fighters').children[char].click();
  let saved = -1;
  try { saved = parseInt(localStorage.getItem('pb-map') || '-1', 10); } catch (e) {}
  setMap(saved >= -1 && saved < Sim.STAGES.length ? saved : -1);
  buildOptions();
  $('name').placeholder = 'PLAYER';
  const room = new URLSearchParams(location.search).get('room');
  if (room) { $('code').value = room.slice(0, 5).toUpperCase(); status('Pick a name, then press Join.'); }
})();
