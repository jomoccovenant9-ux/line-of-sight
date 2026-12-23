// Live channel for the stand-alone website, where nobody has a Claude account.
// It offers the same calls as the room inside Claude, carried by free public MQTT relays.
// Every message goes to all relays and copies are ignored, so the game keeps going if one is down.
// Relays are public: only names, scores, hits and top colours travel. Never video.
{
  const SITE = self.SITE ||= {}, LIB = 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';
  const urls = SITE.relays || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const hash = [...(location.host + location.pathname.replace(/index\.html$/, ''))].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(36);
  const base = `line-of-sight/${SITE.id || hash}/`, ok = v => typeof v === 'string' && /^[a-z0-9]{12,20}$/.test(v);
  const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => (b % 36).toString(36)).join('');
  const peers = new Map(), subs = [], conn = [], heard = {}; let snap = Object.freeze([]), links = [], n = 0, out = 0, due = 0, up = false;
  const mk = (peer, presence, mine) => Object.freeze({ peer, by: null, isMe: mine, sameTab: mine, kind: 'viewer', guest: false, presence: Object.freeze(presence), updatedAt: Date.now() });
  peers.set(id, mk(id, {}, true));

  function changed() {
    due ||= setTimeout(() => {
      due = 0; const old = new Map(snap.map(p => [p.peer, p])); snap = Object.freeze([...peers.values()]);
      const c = { peers: snap, joined: snap.filter(p => !old.has(p.peer)), updated: snap.filter(p => old.has(p.peer) && old.get(p.peer) !== p), left: [...old.values()].filter(p => !peers.has(p.peer)) };
      for (const f of subs) f(c);
    }, 16);
  }
  const say = o => { const t = JSON.stringify({ i: id, n: ++n, ...o }); for (const l of links) if (l.connected) l.publish(base + id, t, { qos: 0 }); };
  const send = () => { out ||= setTimeout(() => { out = 0; const p = peers.get(id).presence; if (p.r) say({ p }); else if (send.was) say({ x: 1 }); send.was = !!p.r; }, 60); };   // silent until you are in a room
  function hear(text) {
    let m; if (text.length > 6000) return; try { m = JSON.parse(text); } catch { return; }
    if (!m || !ok(m.i) || m.i === id) return;
    if (m.x === 1) { if (peers.delete(m.i)) changed(); return; }
    if (typeof m.n !== 'number' || m.n <= (heard[m.i]?.n || 0)) return;            // a copy from the other relay, or late
    heard[m.i] = { n: m.n, at: Date.now() }; if (m.q === 1) return send();
    if (!m.p || typeof m.p !== 'object' || Array.isArray(m.p) || (peers.size > 60 && !peers.has(m.i))) return; peers.set(m.i, mk(m.i, m.p, false)); changed();
  }
  setInterval(() => { for (const k of peers.keys()) if (k !== id && Date.now() - (heard[k]?.at || 0) > 9000) { peers.delete(k); changed(); } }, 1500);
  function status() { const c = links.some(l => l.connected); if (c !== up) { up = c; for (const f of conn) f(up); } }

  const room = {
    onConnection(f) { conn.push(f); setTimeout(() => f(up), 0); }, onPeers(f) { subs.push(f); changed(); }, peers: () => snap, connected: () => up,
    async presence(patch) { const p = { ...peers.get(id).presence }; for (const k in patch) if (patch[k] === null) delete p[k]; else p[k] = patch[k]; peers.set(id, mk(id, JSON.parse(JSON.stringify(p)), true)); changed(); send(); }
  };
  const ready = new Promise(done => {
    const s = document.createElement('script'); s.src = LIB; s.onerror = () => done(null); s.onload = () => {
      links = urls.map(u => { const l = mqtt.connect(u, { clientId: 'los-' + id + Math.random().toString(36).slice(2, 6), clean: true, keepalive: 20, reconnectPeriod: 2500, connectTimeout: 9000 });
        l.on('connect', () => l.subscribe(base + '+', { qos: 0 }, () => { status(); say({ q: 1 }); send(); })); l.on('message', (_, b) => hear(b.toString())); l.on('close', status); l.on('error', e => console.warn('relay', u, e.message)); return l; });
      done(room);
    }; document.head.append(s);
  });
  addEventListener('pagehide', () => say({ x: 1 }));
  window.claude = { use: name => name === 'room' ? ready : Promise.resolve(null) };
}
