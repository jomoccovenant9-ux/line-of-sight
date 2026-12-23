// Light, sparks and smoke drawn over the camera picture.
const Fx = (() => {
  const cache = {}; let parts = [], beams = [], rings = [];
  function glow(rgb) { return cache[rgb] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.25, `rgba(${rgb},.45)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c; })(); }
  const smoke = (() => { const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'); for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3, r = Math.random() * 46, R = 18 + Math.random() * 34, X = 96 + Math.cos(a) * r, Y = 96 + Math.sin(a) * r, v = 150 + Math.random() * 80 | 0, g = x.createRadialGradient(X, Y - R * .2, 0, X, Y, R); g.addColorStop(0, `rgba(${v},${v},${v + 4},.2)`); g.addColorStop(1, `rgba(${v},${v},${v + 4},0)`); x.fillStyle = g; x.fillRect(0, 0, 192, 192); } return c; })();
  const spot = (c, rgb, x, y, r, a = 1) => { c.globalAlpha = a; c.drawImage(glow(rgb), x - r, y - r, r * 2, r * 2); };
  function beam(from, x, y, rgb, w) { beams.push({ from, x, y, rgb, w, t: 1 }); }
  function sparks(x, y, u, n, rgb = '255,190,110', k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = u * (.25 + Math.random() * .9) * k; parts.push({ kind: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - u * .2, t: .25 + Math.random() * .4, m: .6, rgb, g: u * 2 }); } }
  function puff(x, y, u, n, k = 1) { for (let i = 0; i < n; i++) parts.push({ kind: 'p', x: x + (Math.random() - .5) * u * .12 * k, y: y + (Math.random() - .5) * u * .12 * k, vx: (Math.random() - .5) * u * .22 * k, vy: -u * (.04 + Math.random() * .12), t: .9 + Math.random() * .7, m: 1.6, r: u * (.07 + Math.random() * .08) * k, a: Math.random() * 6.3, g: 0 }); }
  function boom(x, y, u, r, flash) { rings.push({ x, y, r: u * r, t: 1, flash }); if (!flash) { sparks(x, y, u, 46, '255,180,90', 1.5); puff(x, y, u, 12, 1.9); } }
  function cloud(c, x, y, r, t, a = 1) { for (let i = 0; i < 8; i++) { const b = i * 2.4 + t / 5200, k = r * (.12 + i * .085), R = r * (.62 + .07 * Math.sin(t / 700 + i * 2)); c.save(); c.translate(x + Math.cos(b) * k, y + Math.sin(b) * k * 1.2); c.rotate(t / 4000 * (i % 2 ? 1 : -1) + i); c.globalAlpha = a; c.drawImage(smoke, -R, -R, R * 2, R * 2); c.restore(); } c.globalAlpha = 1; }
  function draw(c, dt, u, tip) {
    for (const p of parts) if (p.kind === 'p') { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = Math.max(0, p.t / p.m), R = p.r * (2 - k); c.save(); c.translate(p.x, p.y); c.rotate(p.a + p.t * .4); c.globalAlpha = Math.min(1, k * 1.5) * .85; c.drawImage(smoke, -R, -R, R * 2, R * 2); c.restore(); }
    c.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      b.t -= dt * 6; if (b.t <= 0) continue; const a = b.from || tip; if (!a) continue; const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = b.w * u;
      const strip = (k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(a.x + nx * w * k, a.y + ny * w * k); c.lineTo(b.x + nx * w * k * .3, b.y + ny * w * k * .3); c.lineTo(b.x - nx * w * k * .3, b.y - ny * w * k * .3); c.lineTo(a.x - nx * w * k, a.y - ny * w * k); c.fill(); };
      c.globalAlpha = b.t; strip(3.2, `rgba(${b.rgb},.13)`); strip(1.8, `rgba(${b.rgb},.28)`); strip(1, `rgba(${b.rgb},.9)`); strip(.45, '#fff'); spot(c, b.rgb, a.x, a.y, w * 11, b.t); spot(c, '255,255,255', a.x, a.y, w * 4, b.t); spot(c, b.rgb, b.x, b.y, w * 6, b.t);
    }
    for (const r of rings) { r.t -= dt * (r.flash ? 1.6 : 1.9); if (r.t <= 0) continue; const k = 1 - r.t; spot(c, r.flash ? '255,255,255' : '255,96,20', r.x, r.y, r.r * (1.05 + k), r.t * (r.flash ? 1 : .75)); spot(c, r.flash ? '255,255,255' : '255,190,90', r.x, r.y, r.r * .5, r.t * r.t); c.globalAlpha = r.t * .7; c.strokeStyle = r.flash ? '#fff' : 'rgb(255,190,120)'; c.lineWidth = u * .03 * r.t; c.beginPath(); c.arc(r.x, r.y, r.r * (.3 + k * 1.1), 0, 7); c.stroke(); }
    c.lineCap = 'round'; for (const p of parts) if (p.kind === 's') { p.t -= dt; p.vy += p.g * dt; const x = p.x, y = p.y; p.x += p.vx * dt; p.y += p.vy * dt; c.globalAlpha = Math.max(0, Math.min(1, p.t * 3)); c.strokeStyle = `rgb(${p.rgb})`; c.lineWidth = u * .006; c.beginPath(); c.moveTo(x - p.vx * .02, y - p.vy * .02); c.lineTo(p.x, p.y); c.stroke(); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    parts = parts.filter(p => p.t > 0); beams = beams.filter(b => b.t > 0); rings = rings.filter(r => r.t > 0);
  }
  function vignette(c, w, h, rgb, a) { const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .32, w / 2, h / 2, Math.hypot(w, h) * .56); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(1, `rgba(${rgb},${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  return { beam, sparks, puff, boom, cloud, draw, spot, vignette, clear() { parts = []; beams = []; rings = []; } };
})();
