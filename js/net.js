// Online play. Browsers talk directly to each other (WebRTC). PeerJS's free public service
// only introduces them to each other using the room code.
(function () {
  const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  const HASH = 'sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR';
  const PREFIX = 'pixelbrawl-v3-', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  const SILENCE = 8000; // ms without any message before we call it a disconnect
  let loading = null;

  function load() {
    if (window.Peer) return Promise.resolve();
    return loading = loading || new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = LIB; s.integrity = HASH; s.crossOrigin = 'anonymous';
      s.onload = ok; s.onerror = () => { loading = null; s.remove(); no(new Error('Could not load online play. Check your internet.')); };
      document.head.appendChild(s);
    });
  }
  const explain = (e) => ({
    'peer-unavailable': 'No room with that code. Is the host still playing?',
    'browser-incompatible': 'This browser does not support online play.',
  })[e.type] || 'Connection problem. Please try again.';

  // handlers: join(name, char) -> player id or -1 if full, input(id, list), leave(id)
  async function host(handlers) {
    await load();
    const code = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    const peer = new Peer(PREFIX + code), guests = new Map();
    await new Promise((ok, no) => {
      const timer = setTimeout(() => { peer.destroy(); no(new Error('Could not reach the matchmaking service. Try again.')); }, 15000);
      peer.on('open', () => { clearTimeout(timer); ok(); });
      peer.on('error', (e) => { clearTimeout(timer); no(new Error(explain(e))); });
    });
    // If matchmaking drops, current players stay connected; reconnect so new ones can join.
    let closed = false;
    peer.on('disconnected', () => setTimeout(() => { if (!closed && !peer.destroyed) peer.reconnect(); }, 2000));

    const drop = (conn) => {
      const g = guests.get(conn); if (!g) return;
      guests.delete(conn); handlers.leave(g.id); conn.close();
    };
    peer.on('connection', (conn) => {
      conn.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        const g = guests.get(conn);
        if (!g && m.t === 'hello') {
          const id = handlers.join(String(m.name), m.char);
          if (id < 0) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
          guests.set(conn, { id, seen: Date.now() });
          conn.send({ t: 'welcome', id });
        } else if (g) {
          g.seen = Date.now();
          if (m.t === 'i' && Array.isArray(m.q)) handlers.input(g.id, m.q);
          if (m.t === 'bye') drop(conn);
        }
      });
      conn.on('close', () => drop(conn));
      conn.on('error', () => drop(conn));
    });
    return {
      code,
      send(msg) {
        for (const [conn, g] of guests) {
          if (Date.now() - g.seen > SILENCE) { drop(conn); continue; }
          // Skip a frame for someone whose connection is backed up, rather than piling on.
          if (conn.open && !(conn.dataChannel && conn.dataChannel.bufferedAmount > 60000)) conn.send(msg);
        }
      },
      close() { closed = true; for (const c of guests.keys()) c.send({ t: 'bye' }); setTimeout(() => peer.destroy(), 200); },
    };
  }

  // handlers: state(msg), lost(reason)
  async function join(code, name, char, handlers) {
    await load();
    const peer = new Peer();
    let done = false, conn, watch;
    const stop = () => { done = true; clearInterval(watch); setTimeout(() => peer.destroy(), 200); };
    const id = await new Promise((ok, no) => {
      const fail = (msg) => { clearTimeout(timer); if (!done) { stop(); no(new Error(msg)); } };
      const timer = setTimeout(() => fail('Could not connect. One of your networks may block direct connections.'), 20000);
      peer.on('error', (e) => fail(explain(e)));
      peer.on('open', () => {
        conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
        conn.on('open', () => conn.send({ t: 'hello', name, char }));
        conn.on('data', (m) => {
          if (done) return;
          if (m.t === 'full') return fail('That room is full (4 players max).');
          if (m.t === 'welcome') { clearTimeout(timer); ok(m.id); }
          if (m.t === 'bye') { stop(); handlers.lost('The host ended the game.'); }
          if (m.t === 's') { seen = Date.now(); handlers.state(m); }
        });
        conn.on('close', () => { if (!done) { stop(); handlers.lost('Lost connection to the host.'); } });
      });
      let seen = Date.now();
      watch = setInterval(() => { if (conn && conn.open && Date.now() - seen > SILENCE) { stop(); handlers.lost('Lost connection to the host.'); } }, 1000);
    });
    return {
      id,
      send(msg) { if (!done && conn.open) conn.send(msg); },
      close() { if (!done) { if (conn.open) conn.send({ t: 'bye' }); stop(); } },
    };
  }

  window.Net = { host, join };
})();
