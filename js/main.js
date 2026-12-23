{
const $ = id => document.getElementById(id), now = () => Date.now(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLOURS = ['#d3301f', '#2563d9', '#14803f', '#8b3fd0', '#b06a00', '#0b7f93', '#c92d79', '#5b6168'], SITE = self.SITE, LINK = location.origin + location.pathname;
const CAP = { ffa: 4, teams: 6, drones: 6 }, MODE = { ffa: 'Free for all', teams: 'Teams', drones: 'Drone race' }, TEAM = [{ name: 'Blue', c: '#2563d9' }, { name: 'Orange', c: '#c2540a' }];

// Guns. dmg is against 100 health, rate in ms between shots, heat per shot out of 100, spread in views.
const GUNS = [
  { id: 'pip', name: 'Kestrel', note: 'Sidearm. Steady all-rounder', dmg: 20, rate: 260, heat: 9, spread: .008, head: 1.6, zoom: 1, rgb: '255,58,36', w: .006, tint: 0x7d2a20 },
  { id: 'rattler', name: 'Hornet', note: 'Submachine gun. Hold to spray', dmg: 9, rate: 95, heat: 5.5, spread: .035, head: 1.4, zoom: 1, auto: 1, rgb: '255,140,40', w: .0045, tint: 0xa58c62 },
  { id: 'knocker', name: 'Breaker', note: 'Shotgun. Brutal up close, weak far away', dmg: 58, rate: 850, heat: 32, spread: .02, tol: .07, head: 1.1, zoom: 1, near: 1, rgb: '255,170,70', w: .005, rays: 7, tint: 0x8e2f22 },
  { id: 'longshot', name: 'Longshot', note: 'Marksman rifle. Zoomed, one big hit', dmg: 62, rate: 1300, heat: 42, spread: .003, head: 1.7, zoom: 2.4, rgb: '120,200,255', w: .009, tint: 0x59624a },
  { id: 'bubbler', name: 'Hammer', note: 'Launcher. The blast catches near misses', dmg: 42, rate: 1100, heat: 36, spread: .012, head: 1, zoom: 1, blast: .17, rgb: '255,110,30', w: .012, tint: 0xa3491f }];
const MODS = {
  sight: [{ name: 'Iron sights', note: 'No extra zoom' }, { name: 'Reflex', note: '1.5× zoom', zoom: 1.5 }],
  barrel: [{ name: 'Stock', note: 'As it comes' }, { name: 'Heavy', note: '+20% damage, +30% heat', dmg: 1.2, heat: 1.3 }, { name: 'Tight', note: 'Half the spread, −10% damage', spread: .5, dmg: .9 }],
  cooler: [{ name: 'None', note: 'As it comes' }, { name: 'Fan', note: '−25% heat per shot, fires 10% slower', heat: .75, rate: 1.1 }, { name: 'Ice pack', note: 'Cools 60% faster, −10% damage', cool: 1.6, dmg: .9 }] };

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('sofa-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('sofa-' + k, JSON.stringify(v)); } catch {} } };
const load = Object.assign({ gun: 'pip', sight: 0, barrel: 0, cooler: 0 }, store.get('load', {}));
const opt = { m: 'ffa', t: 3 };
let screen = 'home', cam = 'idle', M = null, lastM = null, finished = {}, seq = 1, sigs = {}, people = [], queue = [], held = false, fired = false, scan = null, joinable = null;
let kick = 0, flashHit = 0, tip = null, lit = 0, hurtAt = 0, toastT = 0, back = 'home', dummy = null;
const video = $('cam'), fx = $('fx'), c = fx.getContext('2d'), stage = $('stage');
const equip = () => World.equip(gun().id, gun().tint, { sight: +load.sight, barrel: +load.barrel, cooler: +load.cooler });
function gun() {
  const g = GUNS.find(g => g.id === load.gun) || GUNS[0], m = Object.entries(MODS).map(([k, l]) => l[load[k]] || l[0]), f = k => m.reduce((a, x) => a * (x[k] || 1), 1);
  return { ...g, dmg: g.dmg * f('dmg'), heat: g.heat * f('heat'), rate: g.rate * f('rate'), spread: g.spread * f('spread'), zoom: g.zoom * f('zoom'), cool: f('cool') };
}

// ---- sound: all synthesised, through a short room echo ----
let ac = null, out = null;
function sound() {
  try {
    if (!ac) { ac = new (window.AudioContext || webkitAudioContext)(); const comp = ac.createDynamicsCompressor(), dry = ac.createGain(), wet = ac.createGain(), rev = ac.createConvolver(), b = ac.createBuffer(2, ac.sampleRate * .9, ac.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; } rev.buffer = b; wet.gain.value = .32; out = dry; dry.connect(comp); dry.connect(rev).connect(wet).connect(comp); comp.connect(ac.destination); }
    ac.resume();
  } catch {}
}
function sfx(k) {
  if (!ac || !out) return; const t = ac.currentTime;
  const tone = (type, a, b, len, vol = .12, at = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(a, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + at + len); g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.0008, t + at + len); o.connect(g).connect(out); o.start(t + at); o.stop(t + at + len); };
  const noise = (len, vol, f, type = 'lowpass', at = 0) => { const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; n.buffer = b; const g = ac.createGain(), q = ac.createBiquadFilter(); q.type = type; q.frequency.value = f; g.gain.value = vol; n.connect(q).connect(g).connect(out); n.start(t + at); };
  const shot = (body, crack, laser, len) => { tone('sine', body, 38, len, .55); noise(len * .7, crack, 2600); noise(.03, crack * .8, 3500, 'highpass'); tone('sawtooth', laser, laser * .16, len * .8, .1); };
  ({ pip: () => shot(170, .5, 1700, .16), rattler: () => shot(190, .34, 1300, .09), knocker: () => { shot(120, .95, 700, .32); noise(.09, .25, 1500, 'bandpass', .34); noise(.08, .25, 1900, 'bandpass', .48); }, longshot: () => { shot(130, .8, 2600, .42); noise(.09, .22, 2100, 'bandpass', .6); }, bubbler: () => { tone('sine', 110, 40, .3, .7); noise(.3, .5, 700); },
    hit: () => { noise(.04, .3, 3200, 'bandpass'); tone('triangle', 1250, 900, .05, .16); }, head: () => { noise(.05, .35, 3800, 'bandpass'); tone('triangle', 2100, 1700, .11, .2); }, down: () => { tone('triangle', 660, 660, .08, .18); tone('triangle', 990, 990, .2, .18, .09); }, hurt: () => { tone('sine', 120, 40, .25, .6); noise(.16, .5, 800); }, out: () => { tone('sine', 160, 30, .8, .6); noise(.5, .4, 500); },
    boom: () => { noise(1.1, 1.2, 520); tone('sine', 90, 24, .9, .9); noise(.08, .6, 3000, 'highpass'); }, flash: () => { noise(.2, .9, 2500, 'highpass'); tone('sine', 3400, 3350, 2, .05); }, smoke: () => noise(1.2, .3, 2400, 'bandpass'), hot: () => { noise(.8, .25, 4200, 'highpass'); tone('sine', 420, 140, .4, .1); }, beep: () => tone('sine', 880, 880, .09, .14), go: () => tone('sine', 1320, 1320, .35, .16), bolt: () => tone('sawtooth', 900, 160, .3, .06) })[k]?.();
}
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };

// ---- small DOM helpers ----
const seen = {}; function put(id, html) { if (seen[id] !== html) { seen[id] = html; $(id).innerHTML = html; } }
function toast(t, tone = '') { $('toast').textContent = t; $('toast').className = 'on ' + tone; clearTimeout(toastT); toastT = setTimeout(() => $('toast').className = '', 1500); }
const feedList = []; function feed(t) { feedList.push([now(), t]); while (feedList.length > 3) feedList.shift(); }
function show(s) {
  screen = s; document.body.dataset.screen = s; for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== s; $('panel').scrollTop = 0;
  document.body.classList.toggle('live', cam === 'on'); equip();
  if (s === 'scan' || (s === 'play' && M && !M.swarm)) looking();
  paint();
}

// ---- camera ----
async function camera(then) {
  if (cam === 'on' && video.srcObject?.getVideoTracks()[0]?.readyState === 'live') return true;
  if (then) store.set('then', { ...then, at: now() });
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    video.srcObject = s; await video.play(); cam = 'on'; store.set('then', null); Flow.reset(); document.body.classList.add('live'); Detect.load(progress); return true;
  } catch (e) { console.warn('camera', e.name || e); cam = 'off'; put('camwhy', e.name === 'NotFoundError' ? 'This device has no camera the page can use.' : ''); if (then) show('blocked'); return false; }
}
function progress(p) { put('finder', p < 0 ? 'The people finder could not load, so tagging won’t work here. Check your connection and reload.' : p < 1 ? `<span class="bar"><i style="width:${Math.round(p * 100)}%"></i></span>Loading the people finder, ${Math.round(p * 100)}%` : ''); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && cam === 'on') { if (video.srcObject?.getVideoTracks()[0]?.readyState !== 'live') { cam = 'idle'; camera().then(() => show(screen)); } else video.play().catch(() => {}); } });

function geo(zoom = 1) {
  const w = stage.clientWidth, h = stage.clientHeight, vw = video.videoWidth || 1, vh = video.videoHeight || 1, k = Math.max(w / vw, h / vh), s = Math.min(w, h) / k / zoom;
  return { w, h, u: Math.min(w, h), crop: { x: (vw - s) / 2, y: (vh - s) / 2, s } };
}

// ---- rooms ----
const myName = () => ($('name').value.trim() || `Player ${store.get('num', 0) || (store.set('num', 10 + Math.random() * 89 | 0), store.get('num', 42))}`).slice(0, 14);
function seat() { const m = Net.mates(), used = m.map(p => p.colour); let i = 0; while (used.includes(i) && i < 7) i++; return { n: myName(), c: i, tm: m.filter(p => p.team === 0).length > m.filter(p => p.team === 1).length ? 1 : 0, st: 'ok', hp: 100, sg: {}, g: null, x: [], by: {}, d: 0, sc: 0, sk: 0 }; }
async function hostRoom() {
  if (Net.state !== 'on') return;
  if (!await camera({ a: 'host' })) return; const L = 'ABCDEFGHJKLMNPRSTUVWXYZ'; let code; do code = Array.from({ length: 4 }, () => L[Math.random() * L.length | 0]).join(''); while (Net.rooms()[code]);
  sigs = {}; entered = now(); Net.enter(code, { ...seat(), h: 1, o: { ...opt } }); show('lobby');
}
async function joinRoom(code) {
  code = code.toUpperCase().trim(); const r = Net.rooms()[code]; $('codeerr').textContent = '';
  if (!r) { $('codeerr').textContent = code.length === 4 ? `No room called ${code} is open right now.` : 'A room code is four letters.'; return; }
  const cap = CAP[(r.find(p => p.host) || r[0]).opt.m]; if (r.length >= cap) { $('codeerr').textContent = `${code} is full (${cap} players).`; return; }
  if (!await camera({ a: 'join', code })) return; sigs = {}; entered = now(); Net.enter(code, {}); Net.pub({ ...seat(), h: null, o: { ...opt } }); show('lobby');
}
let entered = 0;
function leaveRoom() { if (M) { lastM = M; M = null; } Net.leave(); joinable = null; show('home'); }

function same() { const me = Net.me(); return Net.mates().concat(Net.all().filter(p => p.id === me)); }
function sigOf(id) { return sigs[id] && (sigs[id].s ||= Detect.decode(sigs[id].hex)); }

Net.on(() => {
  if (Net.code) {
    const mates = Net.mates(), h = Net.host();
    for (const p of mates) for (const [id, [v, hex]] of Object.entries(p.sg)) if (Detect.decode(hex) && v > (sigs[id]?.v || 0)) { sigs[id] = { v, hex }; }
    if (h && !Net.isHost()) { const o = mates.find(p => p.id === h)?.opt; if (o && (o.m !== opt.m || o.t !== opt.t)) { Object.assign(opt, o); Net.pub({ o: { ...opt } }); } }
    const me = Net.all().find(p => p.mine), clash = me && mates.find(p => p.colour === me.colour && p.id < me.id); if (clash) { const used = mates.map(p => p.colour); Net.pub({ c: COLOURS.findIndex((_, i) => !used.includes(i)) }); }
    joinable = null;
    for (const p of mates) {
      const g = Net.local(p); if (!g || g.e < now() || finished[g.id] || M?.id === g.id) continue;
      if ((g.s > now() - 1500 || g.s - 5000 > entered) && (!M || M.over) && lastM?.id !== g.id)   // here when Start was pressed, even if this phone was busy loading
        { begin(g); break; } else if (!M || M.over) joinable = g;
    }
    if (M) hear();
  }
  paint();
});

// ---- match ----
function startMatch() {
  const s = now() + 5000; begin({ id: Math.random().toString(36).slice(2, 10), m: opt.m, s, e: s + opt.t * 60000 });
}
function begin(g) {
  if (lastM?.id === g.id) M = lastM; else
    M = { id: g.id, mode: g.m, s: g.s, e: g.e, hp: 100, st: 'safe', until: g.s + 2500, by: {}, outs: 0, hits: [], heard: {}, stats: {}, score: 0, heat: 0, cooled: 0, next: 0, shots: 0, landed: 0, kit: kit(), smoke: 0, beep: 9 };
  if ((g.m === 'drones' || g.m === 'solo') && !M.swarm) M.swarm = new Swarm(g.id, {
    wave(n, boss) { toast(boss ? `Boss: ${boss}` : `Wave ${n}`, 'big'); if (n > 1) { M.hp = Math.min(100, M.hp + 30); M.kit.boom = Math.min(3, M.kit.boom + 1); } sfx('go'); },
    bolt: () => sfx('bolt'), dodge: () => feed('Dodged'), hurt: d => hurt(d, null), down(d) { M.score += d.t.pts; M.downs = (M.downs || 0) + 1; sfx('boom'); { const { w, h, u } = geo(), z = gun().zoom; Fx.boom(w / 2 + (d.x - M.swarm.view.x) * u * z, h / 2 + (d.y - M.swarm.view.y) * u * z, u, d.t.size * 1.3 * z); } feed(`${d.name || { buzzer: 'Scout', spitter: 'Gunner', brick: 'Heavy' }[d.kind]} down, +${d.t.pts}`); if (Net.code) Net.pub({ sc: M.score }); } });
  queue = []; people = []; held = false; joinable = null; Flow.reset();
  if (Net.code) Net.pub({ g: { id: g.id, m: g.m, s: g.s, e: g.e }, x: M.hits, by: M.by, d: M.outs, sc: M.score, hp: M.hp, st: M.st, sk: 0 });
  try { navigator.wakeLock?.request('screen').catch(() => {}); } catch {}
  show('play');
  if (M.mode === 'range') M.kit = { boom: 2, flash: 0, smoke: 0 }; lit = 0; Fx.clear();
}
const kit = () => ({ boom: 2, flash: 1, smoke: 1 });
async function solo(m = 'solo') {
  if (!await camera({ a: m })) return; M = null; const s = now() + 3000; if (m === 'range') dummy = { id: 'dummy', name: 'Target', colour: 0, st: 'ok', hp: 100 };
  begin({ id: m + s, m, s, e: m === 'range' ? s + 60000 : Infinity });
}

const rivals = () => M?.mode === 'range' ? [dummy] : M ? Net.mates().filter(p => p.g?.id === M.id) : [];
const myTeam = () => Net.all().find(p => p.mine)?.team ?? 0;

function hear() {
  const me = Net.me(), first = {}; if (!M || !me) return;
  for (const p of rivals()) {
    const old = M.stats[p.id]; first[p.id] = !old;
    for (const [k, n] of Object.entries(p.by)) if (old && n > (old.by[k] || 0)) { feed(`${k === me ? 'You' : nameOf(k)} tagged ${p.name}`); if (k === me) { toast(`${p.name} down`, 'good'); sfx('down'); buzz([30, 40, 30]); } }
    M.stats[p.id] = { name: p.name, c: p.colour, team: p.team, by: p.by, outs: p.outs, score: p.score };
    for (const h of p.hits) if (h.to === me && h.n > (M.heard[p.id] || 0)) { M.heard[p.id] = h.n; if (!M.over && !(M.mode === 'teams' && p.team === myTeam())) h.kind === 3 ? dazzle(p) : hurt(h.dmg, p, h.kind); }
  }
  const mine = Net.all().find(p => p.mine); M.stats[me] = { name: mine.name, c: mine.colour, team: mine.team, by: M.by, outs: M.outs, score: M.score, me: 1 };
}
const nameOf = id => M?.stats[id]?.name || Net.all().find(p => p.id === id)?.name || 'Someone';
const tagsOf = id => Object.entries(M.stats).reduce((n, [k, s]) => n + (k !== id && s.by[id] || 0), 0);

function hurt(d, from, kind) {
  if (!M || M.st !== 'ok' || now() < M.s) return;
  M.hp = Math.max(0, Math.round(M.hp - d)); hurtAt = now(); sfx('hurt'); buzz(80);
  if (M.hp <= 0) {
    M.outs++; if (from) M.by[from.id] = (M.by[from.id] || 0) + 1; sfx('out'); buzz([120, 60, 200]); held = false; M.outBy = from?.name;
    if (M.mode === 'solo') { M.st = 'out'; return finish(); }
    M.st = 'out'; M.until = now() + 5000;
  } else if (from) toast(`${from.name} hit you${kind === 1 ? ' in the head' : ''}`, 'bad');
  if (Net.code) Net.pub({ hp: M.hp, st: M.st, d: M.outs, by: { ...M.by } });
}
function dazzle(p) { if (M.st !== 'ok') return; const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'on'; sfx('flash'); feed(`${p.name} dazzled you`); }
function finish() { if (!M || M.over) return; M.over = now(); finished[M.id] = 1; held = false; if (M.swarm && M.mode === 'solo') { const b = store.get('best', { score: 0, wave: 0 }); M.record = M.score > b.score; if (M.record) store.set('best', { score: M.score, wave: M.swarm.wave }); } sfx('go'); show('results'); }

// ---- shooting ----
function trigger() {
  if (!M || M.over || M.st === 'out' || now() < M.s) return;
  const g = gun(), t = now(); if (M.locked || t < M.next || (fired && !g.auto)) return;
  fired = true; M.next = t + g.rate; M.heat = Math.min(100, M.heat + g.heat); M.cooled = t; M.shots++; kick = 1; sfx(g.id); buzz(12);
  if (M.heat >= 100) { M.locked = true; sfx('hot'); toast('Overheated', 'bad'); }
  if (M.st === 'safe') { M.st = 'ok'; if (Net.code) Net.pub({ st: 'ok' }); }
  const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * g.spread, s = { x: Math.cos(a) * r, y: Math.sin(a) * r, dmg: g.dmg, tol: g.tol || .014, head: g.head, near: g.near, blast: g.blast, kind: 0 };
  const { w, h, u } = geo(), X = w / 2 + s.x * u, Y = h / 2 + s.y * u; for (let i = 0; i < (g.rays || 1); i++) { const q = g.rays ? Math.random() * 6.3 : 0, k = g.rays ? Math.random() * .06 * u : 0; Fx.beam(tip, X + Math.cos(q) * k, Y + Math.sin(q) * k, g.rgb, g.w); }
  if (g.blast) { Fx.boom(X, Y, u, g.blast); sfx('boom'); }
  land(s);
}
function land(s) {
  if (!M.swarm) return queue.push(s);
  const z = gun().zoom, n = M.swarm.hit(s.x / z, s.y / z, s.dmg, (s.tol + .02) / z, s.blast && s.blast / (s.kind ? 1 : z)); if (n) { M.landed++; mark(0); spray(s.x, s.y); }
}
function use(k) {
  if (!M || M.over || M.st === 'out' || now() < M.s || !M.kit[k]) return; M.kit[k]--; const id = M.id;
  if (k === 'smoke') { M.smoke = now() + 6000; sfx('smoke'); toast('Smoke: nobody can lock on for 6 s'); if (Net.code) Net.pub({ sk: 1 }); if (M.swarm) M.swarm.bolts = []; return paint(); }
  toast(k === 'boom' ? 'Grenade out' : 'Flashbang out');
  setTimeout(() => { if (M?.id !== id || M.over) return; sfx(k === 'boom' ? 'boom' : 'flash'); { const { w, h, u } = geo(); Fx.boom(w / 2, h / 2, u, .5, k !== 'boom'); }
    if (k === 'boom') land({ x: 0, y: 0, dmg: M.swarm ? 130 : 65, tol: 0, blast: .5, kind: 2 }); else if (M.swarm) { for (const d of M.swarm.list) d.next = Math.max(d.next, 5); M.swarm.bolts = []; } else land({ x: 0, y: 0, dmg: 0, tol: 0, blast: .55, kind: 3 }); }, 650);
  paint();
}
function spray(x, y) { const { w, h, u } = geo(); Fx.sparks(w / 2 + x * u, h / 2 + y * u, u, 12); Fx.puff(w / 2 + x * u, h / 2 + y * u, u, 1, .5); }
function mark(z) { flashHit = z ? 2 : 1; sfx(z ? 'head' : 'hit'); }

// Which player is this? Two players: whoever you see. More: the closest outfit match.
function match(p, r) {
  if (!p.outfit) return r.length === 1 ? [0, r[0]] : null;
  const k = r.map(q => [sigOf(q.id) ? Detect.sim(sigOf(q.id), p.outfit) : -1, q]).sort((a, b) => b[0] - a[0]);
  if (r.length === 1) return k[0][0] >= 0 && k[0][0] < .4 ? null : k[0];
  if (k[0][0] >= .6) return k[0];
  const un = k.filter(([s]) => s < 0); return un.length === 1 ? un[0] : null;
}
// A player is in one place at a time: of several look-alikes in view, the best match (then the nearest) keeps the name.
function name(list) {
  const r = rivals(), best = {}; for (const p of list) p.who = null; if (!r.length) return;
  if (M.mode === 'range') { const n = list.map(p => [Math.hypot(p.top.x - .5, p.top.y - .5) - p.unit, p]).sort((a, b) => a[0] - b[0])[0]; if (n) n[1].who = dummy; return; }
  for (const p of list) { const m = match(p, r); if (m) { const v = m[0] * 4 + p.unit, b = best[m[1].id]; if (!b || v > b.v) best[m[1].id] = { v, p, q: m[1] }; } }
  for (const b of Object.values(best)) b.p.who = b.q;
}
function resolve(s) {
  const x = .5 + s.x, y = .5 + s.y;
  if (s.blast) { let n = 0; for (const p of people) { const d = Math.hypot((p.top.x + p.bot.x) / 2 - x, (p.top.y + p.bot.y) / 2 - y) - p.unit * .5; if (d < s.blast) n += hitPlayer(p, 'body', s, s.kind === 3 ? 0 : 1 - .4 * clamp(d / s.blast, 0, 1)); } if (n) mark(0); return; }
  for (const p of people) { const z = Detect.zone(p, x, y, s.tol); if (z) { if (hitPlayer(p, z, s, z === 'head' ? s.head : z === 'limb' ? .6 : 1)) { mark(z === 'head'); spray(s.x, s.y); } return; } }
}
function hitPlayer(p, z, s, k) {
  const q = p.who; if (!q) return toast('Can’t tell who that is'), 0;
  if (M.mode === 'teams' && q.team === myTeam()) return toast(`${q.name} is on your team`), 0;
  if (q.st === 'out') return 0; if (q.st === 'safe') return toast(`${q.name} is shielded`), 0; if (q.smoke) return toast(`${q.name} is in smoke`), 0;
  if (s.near && !s.kind) k *= clamp(p.unit / .26, .25, 1.15);
  if (M.mode === 'range') { M.landed++; if (z === 'head') M.heads = (M.heads || 0) + 1; q.hp = Math.max(0, Math.round(q.hp - s.dmg * k)); if (!q.hp) { q.st = 'out'; q.until = now() + 1800; M.score++; toast('Target down', 'good'); sfx('down'); buzz([30, 40, 30]); } return 1; }
  M.hits = [...M.hits, [seq++, q.id, Math.round(s.dmg * k), s.kind || (z === 'head' ? 1 : 0)]].slice(-12); M.landed++; Net.pub({ x: M.hits }); return 1;
}

let busy = false, near = false;
const touches = (list, s) => list.some(p => s.blast ? Math.hypot((p.top.x + p.bot.x) / 2 - .5 - s.x, (p.top.y + p.bot.y) / 2 - .5 - s.y) - p.unit * .5 < s.blast : Detect.zone(p, .5 + s.x, .5 + s.y, s.tol));
async function looking() {
  if (busy) return; busy = true;
  while (screen === 'scan' || (screen === 'play' && M && !M.swarm)) {
    if (!Detect.ready || cam !== 'on' || !video.videoWidth) { await new Promise(r => setTimeout(r, 150)); continue; }
    const shots = queue.splice(0), z = screen === 'play' ? gun().zoom : 1, { crop } = geo(z), wide = clamp(Math.max(video.videoWidth, video.videoHeight) / crop.s, 1, 1.9), k = near ? wide : 1;
    try {
      let list = await Detect.see(video, crop, k);
      // Before a shot counts as a miss, look again at the other width: someone close up only fits in the wide view.
      if (wide > 1.1 && shots.length && !shots.every(s => touches(list, s))) { const other = await Detect.see(video, crop, near ? 1 : wide); if (shots.filter(s => touches(other, s)).length > shots.filter(s => touches(list, s)).length) { list = other; near = !near; } }
      else if (!list.some(p => Detect.zone(p, .5, .5, .06))) near = !near;   // nobody under the crosshair at this width, so try the other
      people = list;
    } catch (e) { console.warn('look', e); await new Promise(r => setTimeout(r, 300)); continue; }
    if (screen === 'play' && M) { name(people); shots.forEach(resolve); } else if (screen === 'scan') sample();
    await new Promise(r => setTimeout(r, 12));
  }
  busy = false; people = [];
}

// ---- outfit scan ----
function startScan(id) { scan = { id, got: [] }; if (cam !== 'on') { camera().then(ok => ok ? show('scan') : paint()); return; } show('scan'); }
function sample() {
  const p = people.filter(p => p.outfit && Detect.zone(p, .5, .5, .06))[0]; scan.on = !!p;
  if (p) scan.got.push(p.outfit); else if (scan.got.length) scan.got.pop();
  if (scan.got.length >= 8) {
    const s = Detect.blend(scan.got); sigs[scan.id] = { v: (sigs[scan.id]?.v || 0) + 1, hex: Detect.encode(s) }; Net.pub({ sg: Object.fromEntries(Object.entries(sigs).filter(([id]) => same().some(p => p.id === id)).map(([k, v]) => [k, [v.v, v.hex]])) });
    sfx('down'); toast(`Got ${nameOf(scan.id)}`, 'good'); const next = Net.mates().find(p => !sigs[p.id]); if (next) scan = { id: next.id, got: [] }; else { scan = null; return show('lobby'); }
  }
  paint();
}
const invited = () => (location.hash.slice(1).toUpperCase().match(/^[A-Z]{4}$/) || [])[0];
function twins() { const p = same(), out = []; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const a = sigOf(p[i].id), b = sigOf(p[j].id); if (a && b && Detect.sim(a, b) > .86) out.push([p[i], p[j]]); } return out; }

// ---- panels ----
const seg = (name, items, on, off) => `<div class="seg" role="group">${items.map(([v, t]) => `<button data-do="${name}" data-v="${v}" aria-pressed="${v === on}" ${off ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>`;
const swatch = id => { const s = sigOf(id); return s ? `<i class="sw" style="background:rgb(${[16, 17, 18].map(i => Math.round(s[i] * 255))})" title="Scanned top"></i>` : ''; };
function paint() {
  const st = Net.state, mates = Net.mates();
  if (screen === 'home') {
    const r = Object.entries(Net.rooms()).filter(([k]) => /^[A-Z]{4}$/.test(k)), b = store.get('best', null);
    for (const b of document.querySelectorAll('.needs-net')) b.disabled = st !== 'on';
    put('netnote', st === 'on' ? '' : st === 'connecting' ? 'Connecting to other players…' : SITE ? 'Can’t reach the game server. Practice and drones still work.' : 'Playing with others needs a Claude sign-in and an invite to this page. Solo works without one.');
    put('open', r.map(([k, p]) => `<button data-do="join" data-v="${k}" class="row"><b>${k}</b><span>${esc((p.find(q => q.host) || p[0]).name)}’s room</span><span>${p.length} in</span></button>`).join(''));
    put('best', b ? `Best ${b.score.toLocaleString()}, wave ${b.wave}` : 'Drone waves, a boss every third');
  }
  if (screen === 'home' && SITE) { const k = invited(), r = k && Net.rooms()[k]; $('invitejoin').hidden = !k; if (k) put('invitejoin', r ? `Join ${esc((r.find(q => q.host) || r[0]).name)}’s match` : st === 'on' ? `Waiting for room ${k} to open` : `Finding room ${k}`), $('invitejoin').dataset.v = k, $('invitejoin').disabled = !r; }
  if (screen === 'lobby') {
    const host = Net.isHost(), h = Net.host(), list = same().sort((a, b) => a.id < b.id ? -1 : 1), n = list.length, tag = opt.m !== 'drones', un = tag && n > 2 ? mates.concat(list.filter(p => p.mine)).filter(p => !sigs[p.id]) : [];
    put('code', esc(Net.code || '')); put('modes', seg('mode', Object.entries(MODE), opt.m, !host) + seg('mins', [[2, '2 min'], [3, '3 min'], [5, '5 min']], opt.t, !host));
    put('modenote', { ffa: 'Same room, everyone for themselves, 2 to 4 players.', teams: 'Same room, up to 3 against 3. Tap a team to switch.', drones: 'Play from anywhere. Same drones for everyone, top score wins.' }[opt.m]);
    put('players', list.map(p => `<li><i class="dot" style="background:${opt.m === 'teams' ? TEAM[p.team].c : COLOURS[p.colour]}"></i><span class="nm">${esc(p.name)}${p.mine ? ' <small>you</small>' : p.id === h ? ' <small>host</small>' : ''}</span>${opt.m === 'teams' ? p.mine ? `<button class="mini" data-do="team">${TEAM[p.team].name}</button>` : `<small>${TEAM[p.team].name}</small>` : ''}${tag ? swatch(p.id) : ''}${tag && !p.mine ? `<button class="mini" data-do="scan" data-v="${esc(p.id)}">${sigs[p.id] ? 'Rescan' : 'Scan top'}</button>` : ''}</li>`).join(''));
    const tw = tag ? twins()[0] : null;
    put('lobbynote', cam !== 'on' && tag ? `<p class="warn">Your camera stopped. Turn it back on to play.</p><button data-do="cam">Turn on camera</button>` : tw ? `<p class="warn">${esc(tw[0].name)} and ${esc(tw[1].name)} look alike to the game. One of you, change your top.</p>` : un.length ? `<p class="warn">With three or more, the game tells players apart by their tops. Still to scan: ${un.map(p => p.mine ? 'you (ask a friend)' : esc(p.name)).join(', ')}.</p>` : '');
    const both = opt.m !== 'teams' || (list.some(p => p.team) && list.some(p => !p.team)), ok = n > 1 && both && n <= CAP[opt.m];
    put('startrow', joinable ? '<button class="go" data-do="jump">Match on now. Jump in</button>' : host ? `<button class="go" data-do="start" ${ok ? '' : 'disabled'}>${n < 2 ? 'Waiting for a second player' : !both ? 'Each team needs a player' : n > CAP[opt.m] ? `${CAP[opt.m]} players at most` : 'Start match'}</button>` : `<button class="go" disabled>Waiting for ${esc(list.find(p => p.id === h)?.name || 'the host')} to start</button>`);
  }
  if (screen === 'smith') {
    const g = gun(), bar = (t, v) => `<div class="stat"><span>${t}</span><b><i style="width:${clamp(v, 4, 100)}%"></i></b></div>`;
    put('guns', GUNS.map(x => `<button data-do="gun" data-v="${x.id}" aria-pressed="${x.id === load.gun}"><b>${x.name}</b></button>`).join(''));
    put('gunstats', `<p>${g.note}</p>` + bar('Damage', g.dmg / 75 * 100) + bar('Speed', 9500 / g.rate) + bar('Accuracy', 100 - g.spread * 2400) + bar('Shots before overheating', 100 / g.heat / 24 * 100));
    put('mods', Object.entries(MODS).map(([k, l]) => `<h3>${k[0].toUpperCase() + k.slice(1)}</h3>${seg('mod-' + k, l.map((m, i) => [i, m.name]), load[k])}<p class="tiny">${l[load[k]].note}</p>`).join(''));
  }
  if (screen === 'scan' && scan) { const p = Math.round(scan.got.length / 8 * 100); put('scanwho', esc(nameOf(scan.id))); put('scanbar', `<i style="width:${p}%"></i>`); put('scannote', !Detect.ready ? `Loading the people finder, ${Math.round(Detect.progress * 100)}%` : scan.on ? 'Hold it there' : 'Stand two or three steps back, with their head and hips in view'); }
  if (screen === 'play' && M) hud();
  if (screen === 'results' && M) results();
}
function hud() {
  const g = gun(), left = M.e === Infinity ? null : Math.max(0, Math.ceil((M.e - Math.max(now(), M.s)) / 1000)), me = Net.me();
  put('clock', left === null ? `Wave ${M.swarm.wave || 1}` : `${left / 60 | 0}:${String(left % 60).padStart(2, '0')}`);
  let sc = ''; if (M.mode === 'range') sc = `${M.score} down`; else if (M.swarm) sc = M.score.toLocaleString(); else if (me && M.stats[me]) { const ids = Object.keys(M.stats); if (M.mode === 'teams') { const t = [0, 1].map(t => ids.filter(i => M.stats[i].team === t).reduce((n, i) => n + tagsOf(i), 0)); sc = `<i style="background:${TEAM[0].c}">${t[0]}</i><i style="background:${TEAM[1].c}">${t[1]}</i>`; } else sc = ids.sort((a, b) => tagsOf(b) - tagsOf(a)).slice(0, 4).map(i => `<i style="background:${COLOURS[M.stats[i].c]}">${esc(M.stats[i].me ? 'You' : M.stats[i].name)} ${tagsOf(i)}</i>`).join(''); }
  put('score', sc); put('feed', feedList.filter(([t]) => now() - t < 4000).map(([, t]) => `<p>${esc(t)}</p>`).join(''));
  put('hp', `<span>${M.hp}</span><b><i style="width:${M.hp}%"></i></b>`); $('hp').classList.toggle('low', M.hp <= 35);
  for (const k of ['boom', 'flash', 'smoke']) { $('n-' + k).textContent = M.kit[k]; $('b-' + k).disabled = !M.kit[k]; }
  $('fire').style.setProperty('--heat', M.heat + '%'); $('fire').classList.toggle('hot', !!M.locked); put('firetext', M.locked ? 'Too hot' : 'Fire'); put('gunname', g.name);
  const wait = Math.ceil((M.s - now()) / 1000), boss = M.swarm?.list.find(d => d.kind === 'boss');
  put('over', wait > 0 ? `<b>${wait}</b><p>${M.swarm ? 'Drones incoming. Turn to aim, move to dodge' : M.mode === 'range' ? 'Point at anyone who’s up for it' : 'Spread out and find cover'}</p>` : M.st === 'out' ? `<b>${Math.max(1, Math.ceil((M.until - now()) / 1000))}</b><p>${M.outBy ? esc(M.outBy) + ' got you. ' : 'You’re down. '}${M.swarm ? 'Hang on' : 'Move somewhere new'}</p>` : '');
  put('boss', boss ? `<span>${boss.name}</span><b><i style="width:${boss.hp / boss.max * 100}%"></i></b>` : '');
  $('finder').hidden = !!M.swarm; $('safe').hidden = M.st !== 'safe' || wait > 0;
}
function results() {
  const ids = Object.keys(M.stats), acc = M.shots ? Math.round(M.landed / M.shots * 100) : 0;
  if (M.mode === 'range') { put('restitle', M.score ? `${M.score} ${M.score === 1 ? 'target' : 'targets'} down` : 'Practice over'); put('podium', ''); put('table', [['Shots fired', M.shots], ['Accuracy', acc + '%'], ['Headshots', M.heads || 0]].map(([a, b]) => `<li><span class="nm">${a}</span><b>${b}</b></li>`).join('')); put('who', ''); put('again', '<button class="go" data-do="range">Go again</button><button data-do="home">Leave</button>'); return; }
  if (M.mode === 'solo') { put('restitle', M.record ? 'New best score' : `Down in wave ${M.swarm.wave}`); put('podium', `<div class="solo"><b>${M.score.toLocaleString()}</b><span>points</span></div>`); put('table', [['Wave reached', M.swarm.wave], ['Drones down', M.downs || 0], ['Accuracy', acc + '%'], ['Best', store.get('best', { score: 0 }).score.toLocaleString()]].map(([a, b]) => `<li><span class="nm">${a}</span><b>${b}</b></li>`).join('')); put('who', ''); put('again', '<button class="go" data-do="drones">Play again</button><button data-do="home">Leave</button>'); return; }
  const val = M.mode === 'drones' ? i => M.stats[i].score : tagsOf, rank = ids.sort((a, b) => val(b) - val(a) || M.stats[a].outs - M.stats[b].outs), me = Net.me(), top = rank[0], tie = rank.length > 1 && val(rank[1]) === val(top) && M.stats[rank[1]].outs === M.stats[top].outs;
  let title = !top ? 'Match over' : tie ? 'It’s a draw' : M.stats[top].me ? 'You win' : `${M.stats[top].name} wins`;
  if (M.mode === 'teams') { const t = [0, 1].map(t => ids.filter(i => M.stats[i].team === t).reduce((n, i) => n + tagsOf(i), 0)); title = t[0] === t[1] ? `Draw, ${t[0]} each` : `${TEAM[t[0] > t[1] ? 0 : 1].name} win ${Math.max(...t)} to ${Math.min(...t)}`; }
  put('restitle', esc(title));
  put('podium', [1, 0, 2].filter(i => rank[i]).map(i => `<div class="p${i + 1}"><span>${esc(M.stats[rank[i]].name)}</span><b style="background:${M.mode === 'teams' ? TEAM[M.stats[rank[i]].team].c : COLOURS[M.stats[rank[i]].c]}">${val(rank[i]).toLocaleString()}</b></div>`).join(''));
  put('table', rank.map(i => `<li><i class="dot" style="background:${M.mode === 'teams' ? TEAM[M.stats[i].team].c : COLOURS[M.stats[i].c]}"></i><span class="nm">${esc(M.stats[i].name)}${i === me ? ' <small>you</small>' : ''}</span><span>${M.mode === 'drones' ? `${M.stats[i].score.toLocaleString()} points` : `${tagsOf(i)} ${tagsOf(i) === 1 ? 'tag' : 'tags'}`}, out ${M.stats[i].outs}</span></li>`).join(''));
  put('who', M.mode === 'drones' ? `Your accuracy: ${acc}%` : ids.flatMap(v => Object.entries(M.stats[v].by).filter(([k]) => M.stats[k]).map(([k, n]) => `<span>${esc(M.stats[k].name)} tagged ${esc(M.stats[v].name)}${n > 1 ? ` ×${n}` : ''}</span>`)).join('') + `<span>Your accuracy ${acc}%</span>`);
  put('again', (joinable ? '<button class="go" data-do="jump">Match on now. Jump in</button>' : Net.isHost() ? `<button class="go" data-do="start" ${Net.mates().length ? '' : 'disabled'}>Play again</button>` : '<button class="go" disabled>Waiting for the host</button>') + '<button data-do="lobby">Back to room</button>');
}

// ---- clicks ----
const acts = {
  host: hostRoom, cam: () => camera().then(paint), start: startMatch, home: () => { M = null; show('home'); }, lobby: () => show('lobby'), leave: leaveRoom, jump: () => joinable && begin(joinable),
  join: v => joinRoom(v), code: () => joinRoom($('codein').value), mode: v => { opt.m = v; Net.pub({ o: { ...opt } }); paint(); }, mins: v => { opt.t = +v; Net.pub({ o: { ...opt } }); paint(); },
  team: () => { Net.pub({ tm: 1 - myTeam() }); }, scan: startScan, scanback: () => { scan = null; show('lobby'); }, smith: () => { back = screen; show('smith'); }, smithback: () => show(back),
  gun: v => { load.gun = v; store.set('load', load); equip(); paint(); }, quit: () => { if (!Net.code) return finish(); lastM = M; M = null; Net.pub({ g: null, st: 'ok' }); show('lobby'); },
  range: () => solo('range'), drones: () => solo('solo'), retry: () => { const t = store.get('then'); acts.resume(t); },
  copy: async () => { try { await navigator.clipboard.writeText(LINK); put('copied', 'Copied. Paste it into Safari or Chrome.'); } catch { put('copied', 'Press and hold the link above to copy it.'); } },
  invite: async () => {
    const url = `${LINK}#${Net.code}`, text = `Join my match in Line of Sight. Room ${Net.code}`;
    try { if (navigator.share) return await navigator.share({ title: 'Line of Sight', text, url }); } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); put('invited', 'Link copied. Paste it to your friends.'); } catch { put('invited', `Send them this link: ${esc(url)}`); }
  },
  resume: () => { const t = store.get('then'); store.set('then', null); $('resume').hidden = true; t?.a === 'join' ? joinRoom(t.code) : t?.a === 'host' ? hostRoom() : solo(t?.a === 'range' ? 'range' : 'solo'); }
};
for (const k in MODS) acts['mod-' + k] = v => { load[k] = +v; store.set('load', load); equip(); paint(); };
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); sound(); if (b && !b.disabled) acts[b.dataset.do]?.(b.dataset.v); });
const fire = $('fire'); fire.addEventListener('pointerdown', e => { e.preventDefault(); held = true; fired = false; }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { held = false; });
addEventListener('keydown', e => { if (screen !== 'play' || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); held = true; fired = false; } const k = { KeyG: 'boom', KeyF: 'flash', KeyC: 'smoke' }[e.code]; if (k) use(k); }); addEventListener('keyup', e => { if (e.code === 'Space') held = false; });
for (const k of ['boom', 'flash', 'smoke']) $('b-' + k).addEventListener('click', () => use(k));
document.addEventListener('contextmenu', e => e.preventDefault());
$('codein').addEventListener('keydown', e => { if (e.key === 'Enter') acts.code(); }); $('name').value = store.get('name', ''); $('name').addEventListener('input', () => store.set('name', $('name').value));
{ const t = store.get('then'); if (t && now() - t.at < 90000) $('resume').hidden = false; }

// ---- drawing ----
const turn = { x: 0, y: 0 };
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - (frame.t || t)) / 1000); frame.t = t;
  const { w, h, u, crop } = geo(), dpr = Math.min(2, devicePixelRatio || 1); if (fx.width !== Math.round(w * dpr) || fx.height !== Math.round(h * dpr)) { fx.width = Math.round(w * dpr); fx.height = Math.round(h * dpr); }
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const play = screen === 'play' && M, g = gun(), z = play ? g.zoom : 1, seen = cam === 'on' && video.readyState > 1, sw = play && M.swarm;
  if (seen && t - lit > 5000) { lit = t; World.light(video); }          // the room itself lights the gun
  if (play) {
    if (held) trigger();
    if (now() - M.cooled > 200) M.heat = Math.max(0, M.heat - dt * (M.locked ? 45 : 34) * g.cool); if (M.locked && !M.heat) M.locked = false;
    kick = Math.max(0, kick - dt * 7);
    if (seen) { const f = Flow.read(video, crop), k = Math.min(1, dt * 14); if (dt) { turn.x += (f.x / dt / 60 - turn.x) * k; turn.y += (f.y / dt / 60 - turn.y) * k; } if (sw) { sw.view.x -= f.x / z; sw.view.y -= f.y / z; } }
    if (sw && now() > M.s) sw.step(M.st === 'out' ? 0 : dt, M.st !== 'ok' || M.smoke > now());
  }
  const lift = play ? 0 : $('panel').offsetHeight * (innerWidth > innerHeight ? 0 : 1);
  tip = World.frame({ w, h, dt: calm && !play ? 0 : dt, t, play: play && M.st !== 'out', hero: ['home', 'smith', 'lobby', 'results', 'blocked'].includes(screen), lift, top: screen === 'home' ? 52 : 0, heat: M?.heat, locked: M?.locked, kick, turn, zoom: z, drones: sw && sw.list, view: sw && sw.view }) || { x: w * .7, y: h * .7 };
  if (play) { if (sw) sw.draw(c, w, h, z, World.ok); else drawPeople(w, h, u); overlay(w, h, u, dt, g); } else if (screen === 'scan') drawScan(w, h, u);
  video.style.transform = z === 1 ? '' : `scale(${z})`;
}
function brackets(x0, y0, x1, y1, l, col, lw) { c.lineCap = 'butt'; for (const [s, k] of [['rgba(0,0,0,.45)', lw + 2], [col, lw]]) { c.strokeStyle = s; c.lineWidth = k; c.beginPath(); for (const [x, y, a, d] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { c.moveTo(x + a * l, y); c.lineTo(x, y); c.lineTo(x, y + d * l); } c.stroke(); } }
function label(t, x, y, col) { c.font = '700 15px "Saira Condensed", sans-serif'; const w = c.measureText(t).width + 14; c.fillStyle = col; c.fillRect(x - w / 2, y - 20, w, 20); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(t, x, y - 5); }
function drawPeople(w, h, u) {
  const X = x => w / 2 + (x - .5) * u, Y = y => h / 2 + (y - .5) * u;
  for (const p of people) {
    const q = p.who, b = p.box, x0 = X(b.x0), x1 = X(b.x1), y0 = Y(b.y0), y1 = Y(b.y1), mx = (x0 + x1) / 2, l = Math.min(22, (x1 - x0) * .25);
    if (!q) { brackets(x0, y0, x1, y1, l * .6, 'rgba(255,255,255,.55)', 1); continue; }
    if (q.smoke) { Fx.cloud(c, mx, (y0 + y1) / 2, (y1 - y0) * .55, now()); continue; }
    const col = q.st === 'out' ? '#5b6168' : M.mode === 'teams' ? TEAM[q.team].c : COLOURS[q.colour], top = Math.max(104, y0 - 10);
    brackets(x0, y0, x1, y1, l, q.st === 'out' ? '#aeb3b9' : '#fff', 2.5); label(q.st === 'out' ? `${q.name}, down` : q.st === 'safe' ? `${q.name}, shielded` : q.name, mx, top, col);
    if (q.st === 'ok') { const bw = clamp(x1 - x0, 50, 110); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(mx - bw / 2, top + 2, bw, 5); c.fillStyle = '#fff'; c.fillRect(mx - bw / 2, top + 2, bw * q.hp / 100, 5); }
  }
}
function drawScan(w, h, u) {
  const p = people.find(p => Detect.zone(p, .5, .5, .06)); brackets(w / 2 - u * .3, h / 2 - u * .42, w / 2 + u * .3, h / 2 + u * .42, 34, p ? '#ff3a24' : '#fff', 4);
  if (p) { c.strokeStyle = 'rgba(255,58,36,.6)'; c.lineWidth = Math.max(4, p.unit * u * .3); c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2 + (p.top.x - .5) * u, h / 2 + (p.top.y - .5) * u); c.lineTo(w / 2 + (p.bot.x - .5) * u, h / 2 + (p.bot.y - .5) * u); c.stroke(); }
}
function overlay(w, h, u, dt, g) {
  Fx.draw(c, dt, u, tip); if (M.smoke > now()) { const a = clamp((M.smoke - now()) / 1200, 0, 1); for (const [x, y] of [[0, .16], [1, .1], [0, .78], [1, .7], [.5, 1.02]]) Fx.cloud(c, w * x, h * y, u * .42, now(), a); }
  if (M.locked) Fx.puff(tip.x, tip.y, u, Math.random() < .2 ? 1 : 0, .35);
  if (M.hp <= 35 && M.st !== 'out') Fx.vignette(c, w, h, '150,0,0', .35 + .12 * Math.sin(now() / 240)); const hu = 1 - (now() - hurtAt) / 550; if (hu > 0) Fx.vignette(c, w, h, '215,20,10', hu * .9);
  if (M.st === 'out') return;
  const on = M.swarm ? M.swarm.list.some(d => Math.hypot(d.x - M.swarm.view.x, d.y - M.swarm.view.y) < d.t.size * .55 + .02) : people.some(p => p.who && Detect.zone(p, .5, .5, g.tol || .014)), x = w / 2, y = h / 2;
  if (g.zoom > 2) { c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - u * .42, y); c.lineTo(x + u * .42, y); c.moveTo(x, y - u * .42); c.lineTo(x, y + u * .42); c.stroke(); c.lineWidth = u * .012; c.beginPath(); c.arc(x, y, u * .43, 0, 7); c.stroke(); }
  const r = u * (.022 + g.spread + kick * .025), n = u * .03; for (const [col, lw] of [['rgba(0,0,0,.6)', 4], [on ? '#ff3a24' : '#fff', 2]]) { c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw; c.lineCap = 'butt'; c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * r, y + b * r); c.lineTo(x + a * (r + n), y + b * (r + n)); } c.stroke(); c.beginPath(); c.arc(x, y, lw * .8, 0, 7); c.fill(); }
  if (g.tol) { c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, u * g.tol, 0, 7); c.stroke(); }
  if (flashHit > 0) { const f = flashHit > 1; flashHit = Math.max(0, flashHit - dt * 6); if (f && flashHit <= 1) flashHit = 0; c.strokeStyle = f ? '#ff3a24' : '#fff'; c.lineWidth = 3; c.beginPath(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.moveTo(x + a * u * .03, y + b * u * .03); c.lineTo(x + a * u * .062, y + b * u * .062); } c.stroke(); }
}

// Runs on a timer, not on frames, so a match still starts and ends on a phone that paused drawing.
setInterval(() => {
  if (M && !M.over) {
    const t = now(), w = Math.ceil((M.s - t) / 1000); if (w >= 0 && w <= 3 && w < M.beep) { M.beep = w; sfx(w ? 'beep' : 'go'); }
    if (M.st === 'out' && t > M.until && M.mode !== 'solo') { M.st = 'safe'; M.until = t + 3000; M.hp = 100; M.heat = 0; M.locked = false; M.kit = kit(); if (M.swarm) M.swarm.bolts = []; if (Net.code) Net.pub({ hp: 100, st: 'safe' }); }
    else if (M.st === 'safe' && t > M.until) { M.st = 'ok'; if (Net.code) Net.pub({ st: 'ok' }); }
    if (M.smoke && t > M.smoke) { M.smoke = 0; if (Net.code) Net.pub({ sk: 0 }); }
    if (M.mode === 'range' && dummy.st === 'out' && t > dummy.until) { dummy.st = 'ok'; dummy.hp = 100; }
    if (t > M.e) finish();
  }
  if (screen === 'play' || screen === 'scan' || (screen === 'results' && M?.over && now() - M.over < 4000)) paint();
}, 100);

addEventListener('hashchange', paint);
window.claude?.hot?.snapshot?.(() => ({ name: $('name').value }));
show('home'); requestAnimationFrame(frame); Net.start();
}
