// Drone waves. Positions are in "views": 1 = the short side of the scope. The view moves when the phone does.
const DRONES = {
  buzzer: { hp: 34, size: .1, pts: 100, speed: .5 },
  spitter: { hp: 70, size: .13, pts: 200, speed: .32, shoots: 3.4, dmg: 12 },
  brick: { hp: 150, size: .17, pts: 350, speed: .2, shoots: 4.6, dmg: 18 },
  boss: { hp: 700, size: .32, pts: 2000, speed: .26, shoots: 1.5, dmg: 15 }
};
const BOSSES = ['Warden', 'Ironclad', 'Overseer', 'Goliath', 'Nightfall'];

function seeded(text) { let a = 2166136261; for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

class Swarm {
  constructor(seed, on) { this.rnd = seeded(seed); this.on = on; this.wave = 0; this.list = []; this.bolts = []; this.view = { x: 0, y: 0 }; this.rest = 1.2; }
  spawn(kind, i = 0) {
    const r = this.rnd, side = r() < .5 ? -1 : 1, t = DRONES[kind], scale = kind === 'boss' ? 1 + this.wave * .08 : 1 + Math.max(0, this.wave - 4) * .06;
    this.list.push({ kind, t, hp: t.hp * scale, max: t.hp * scale, x: this.view.x + side * (.9 + r() * .4), y: this.view.y - .3 + r() * .5, a: r() * 6.3, w: .5 + r() * .7, rx: .18 + r() * .28, ry: .1 + r() * .22, next: 1.6 + r() * (t.shoots || 0) + i * .3, flash: 0, age: 0, name: kind === 'boss' ? BOSSES[((this.wave / 3 | 0) - 1) % BOSSES.length] : '' });
  }
  nextWave() {
    this.wave++; const n = this.wave, r = this.rnd;
    if (n % 3 === 0) { this.spawn('boss'); for (let i = 0; i < Math.min(4, n / 3); i++) this.spawn('buzzer', i); }
    else for (let i = 0; i < Math.min(9, 2 + n); i++) this.spawn(n > 3 && r() < .22 ? 'brick' : n > 1 && r() < .45 ? 'spitter' : 'buzzer', i);
    this.on.wave(n, n % 3 === 0 && this.list[0]?.name);
  }
  step(dt, safe) {
    if (!this.list.length && (this.rest -= dt) <= 0) { this.rest = 2.4; this.nextWave(); }
    const v = this.view;
    for (const d of this.list) {
      d.age += dt; d.a += d.w * dt; d.flash = Math.max(0, d.flash - dt * 6);
      const tx = v.x + Math.cos(d.a) * d.rx * 1.3, ty = v.y - .06 + Math.sin(d.a * 1.7) * d.ry, dx = tx - d.x, dy = ty - d.y, l = Math.hypot(dx, dy) || 1, m = Math.min(l, d.t.speed * dt);
      d.x += dx / l * m; d.y += dy / l * m;
      if (d.t.shoots && (d.next -= dt) <= 0 && Math.abs(d.x - v.x) < .7) { d.next = d.t.shoots * (.8 + this.rnd() * .5); this.bolts.push({ x0: d.x, y0: d.y, x: v.x, y: v.y, t: 0, dmg: d.t.dmg }); this.on.bolt(); }
    }
    for (const b of this.bolts) if ((b.t += dt / 1.05) >= 1) { b.dead = 1; if (!safe && Math.hypot(b.x - v.x, b.y - v.y) < .15) this.on.hurt(b.dmg); else if (!safe) this.on.dodge(); }
    this.bolts = this.bolts.filter(b => !b.dead);
  }
  hit(ox, oy, dmg, tol, blast) {
    const x = this.view.x + ox, y = this.view.y + oy; let any = 0, down = 0;
    const near = this.list.map(d => [Math.hypot(d.x - x, d.y - y) - d.t.size * .55, d]).filter(([l]) => l < (blast || tol)).sort((a, b) => a[0] - b[0]);
    for (const [, d] of blast ? near : near.slice(0, 1)) {
      any++; d.hp -= dmg; d.flash = 1;
      if (d.hp <= 0) { down++; d.dead = 1; this.on.down(d); }
    }
    this.list = this.list.filter(d => !d.dead); return any;
  }
  draw(c, w, h, zoom, solid) {
    const u = Math.min(w, h) * zoom, X = x => w / 2 + (x - this.view.x) * u, Y = y => h / 2 + (y - this.view.y) * u;
    for (const d of this.list) {
      const x = X(d.x), y = Y(d.y), s = d.t.size * u, m = 10;
      if (x < -m || x > w + m) { const e = x < 0, k = e ? 1 : -1, ax = e ? 12 : w - 12, ay = Math.max(110, Math.min(h * .62, y)); c.fillStyle = '#ff3a24'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + 13 * k, ay - 11); c.lineTo(ax + 9 * k, ay); c.lineTo(ax + 13 * k, ay + 11); c.fill(); continue; }
      if (!solid) { c.fillStyle = '#33363b'; c.beginPath(); c.ellipse(x, y, s * .5, s * .32, 0, 0, 7); c.fill(); }
      c.globalCompositeOperation = 'lighter'; Fx.spot(c, d.t.shoots && d.next < .6 ? '255,210,190' : '255,45,24', x, y, s * (d.t.shoots && d.next < .6 ? .75 : .3), .8); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      if (d.hp < d.max && d.kind !== 'boss') { c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x - s * .5, y - s * .62, s, 4); c.fillStyle = '#fff'; c.fillRect(x - s * .5, y - s * .62, s * d.hp / d.max, 4); }
    }
    c.globalCompositeOperation = 'lighter';
    for (const b of this.bolts) { const k = b.t * b.t, x = X(b.x0 + (b.x - b.x0) * b.t), y = Y(b.y0 + (b.y - b.y0) * b.t), r = u * (.03 + k * .2); Fx.spot(c, '255,60,30', x, y, r); Fx.spot(c, '255,220,190', x, y, r * .4); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}

// Reads how far the picture slid since the last frame, so drones stay put in the room while the phone turns.
const Flow = (() => {
  const W = 40, H = 40, K = 7, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }); let key = null, was = { x: 0, y: 0 };
  // Compares each frame with a kept one, not just the frame before, so a slow turn adds up instead of rounding to nothing.
  return {
    reset() { key = null; },
    read(video, r) {
      c.drawImage(video, r.x, r.y, r.s, r.s, 0, 0, W, H); const d = c.getImageData(0, 0, W, H).data, g = new Int16Array(W * H);
      for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2];
      if (!key) { key = g; was = { x: 0, y: 0 }; return { x: 0, y: 0 }; }
      const memo = new Map(), cost = (dx, dy) => {
        const k = dx * 99 + dy; if (memo.has(k)) return memo.get(k); let s = 0;
        for (let y = K; y < H - K; y++) for (let x = K; x < W - K; x++) s += Math.abs(g[(y + dy) * W + x + dx] - key[y * W + x]);
        memo.set(k, s); return s;
      };
      let best = Infinity, bx = 0, by = 0;
      for (let dy = -K; dy <= K; dy++) for (let dx = -K; dx <= K; dx++) { const s = cost(dx, dy) + (Math.abs(dx) + Math.abs(dy)) * .01; if (s < best) { best = s; bx = dx; by = dy; } }
      const sub = (a, b, e) => { const m = Math.max(a, e) - b; return m > 0 ? (a - e) / (2 * m) : 0; };   // straight-sided fit, which suits summed differences
      const at = { x: (bx + (Math.abs(bx) < K ? sub(cost(bx - 1, by), cost(bx, by), cost(bx + 1, by)) : 0)) / W, y: (by + (Math.abs(by) < K ? sub(cost(bx, by - 1), cost(bx, by), cost(bx, by + 1)) : 0)) / H };
      const moved = { x: at.x - was.x, y: at.y - was.y }; was = at;
      if (Math.abs(bx) > 2 || Math.abs(by) > 2) { key = g; was = { x: 0, y: 0 }; }
      return moved;
    }
  };
})();
