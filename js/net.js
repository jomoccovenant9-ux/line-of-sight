// Multiplayer. Everyone with this page open shares one live channel; a four-letter code splits it into rooms.
// Each phone publishes its own state (never commands), so a dropped message is healed by the next one.
const Net = (() => {
  let room = null, subs = [], last = {}; const offs = {}, stamp = {};
  const api = { state: 'connecting', code: null, start, pub, on: f => subs.push(f), all, mates, me, enter, leave, local, host, isHost, rooms };
  const num = (v, lo, hi, d = 0) => typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

  async function start() {
    try { room = await window.claude?.use?.('room') ?? null; } catch { room = null; }
    if (!room) { api.state = 'off'; return fire(); }
    const dead = () => { api.state = 'off'; fire(); };
    room.onConnection(c => { api.state = c ? 'on' : 'connecting'; fire(); }, dead);
    room.onPeers(({ updated, joined, left }) => {
      for (const p of [...joined, ...updated]) {          // learn how far each phone's clock is from ours
        const ts = p.presence.ts; if (typeof ts !== 'number' || stamp[p.peer] === ts) continue;
        stamp[p.peer] = ts; const o = p.updatedAt - ts; offs[p.peer] = Math.min(offs[p.peer] ?? Infinity, o);
      }
      fire(left);
    }, dead);
    setInterval(() => api.code && pub({}), 2000);
  }
  function fire(left = []) { for (const f of subs) f(left); }
  function pub(patch) { Object.assign(last, patch); if (room) room.presence({ ...patch, ts: Date.now() }).catch(e => console.warn('presence', e.code, e.message)); }

  // Everything heard is another phone's word, so it is cleaned here, once.
  const cache = new WeakMap();
  function clean(p) {
    if (cache.has(p)) return cache.get(p);
    const d = p.presence, g = obj(d.g), by = {}, sg = {};
    for (const [k, v] of Object.entries(obj(d.by)).slice(0, 12)) by[k] = num(v, 0, 999);
    for (const [k, v] of Object.entries(obj(d.sg)).slice(0, 12)) if (Array.isArray(v)) sg[k] = [num(v[0], 0, 1e6), String(v[1])];
    const o = { id: p.peer, mine: p.sameTab, name: String(d.n || '').slice(0, 14) || 'Player', code: typeof d.r === 'string' ? d.r.slice(0, 4) : null, host: d.h === 1,
      colour: num(d.c, 0, 7) | 0, team: d.tm === 1 ? 1 : 0, st: d.st === 'out' || d.st === 'safe' ? d.st : 'ok', smoke: d.sk === 1, hp: num(d.hp, 0, 100, 100), outs: num(d.d, 0, 999), score: num(d.sc, 0, 1e7),
      by, sg, opt: { m: ['ffa', 'teams', 'drones'].includes(obj(d.o).m) ? d.o.m : 'ffa', t: [2, 3, 5].includes(obj(d.o).t) ? d.o.t : 3 },
      g: typeof g.id === 'string' ? { id: g.id.slice(0, 16), m: ['ffa', 'teams', 'drones'].includes(g.m) ? g.m : 'ffa', s: num(g.s, 0, 1e14), e: num(g.e, 0, 1e14) } : null,
      hits: Array.isArray(d.x) ? d.x.slice(-12).filter(Array.isArray).map(h => ({ n: num(h[0], 0, 1e9), to: h[1], dmg: num(h[2], 0, 120), kind: num(h[3], 0, 3) | 0 })) : [] };
    cache.set(p, o); return o;
  }
  function all() { return room ? room.peers().filter(p => p.kind === 'viewer').map(clean) : []; }
  function me() { return all().find(p => p.mine)?.id ?? null; }
  function mates() { return api.code ? all().filter(p => !p.mine && p.code === api.code) : []; }
  function local(p) { return p.g && { ...p.g, s: p.g.s + (offs[p.id] ?? 0), e: p.g.e + (offs[p.id] ?? 0) }; }
  function host() { const m = api.code ? all().filter(p => p.code === api.code) : [], h = m.filter(p => p.host); return (h.length ? h : m).map(p => p.id).sort()[0]; }
  function isHost() { return host() === me(); }
  function rooms() { const r = {}; for (const p of all()) if (p.code && !p.mine) (r[p.code] ||= []).push(p); return r; }
  function enter(code, patch) { api.code = code; pub({ r: code, ...patch }); fire(); }
  function leave() { api.code = null; pub(Object.fromEntries(Object.keys(last).map(k => [k, null]))); last = {}; fire(); }
  return api;
})();
