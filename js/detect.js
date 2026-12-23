// Finds people in the camera picture, works out what the crosshair is on,
// and tells players apart by the colours of their tops. Runs on the phone: no frame is sent anywhere.
const Detect = (() => {
  const R = 321, S = 160, MODEL_BYTES = 1595000;
  const LIBS = ['https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
    'https://cdn.jsdelivr.net/npm/@tensorflow-models/posenet@2.2.2/dist/posenet.min.js'];
  const big = document.createElement('canvas'), small = document.createElement('canvas');
  big.width = big.height = R; small.width = small.height = S;
  const bx = big.getContext('2d'), sx = small.getContext('2d', { willReadFrequently: true });
  let net = null, loading = null;
  const api = { ready: false, failed: false, progress: 0, ms: 0, load, see, zone, sim, encode, decode, blend };

  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('blocked: ' + src)); document.head.append(s);
  });

  function load(onProgress = () => {}) {
    return loading ||= (async () => {
      try {
        const step = p => { api.progress = p; onProgress(p); };
        const libs = script(LIBS[0]).then(() => script(LIBS[1]));
        const res = await fetch('data/pose-model.json');
        if (!res.ok) throw new Error('model ' + res.status);
        const rd = res.body.getReader(), parts = []; let got = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; step(Math.min(.8, got / MODEL_BYTES * .8)); }
        const m = JSON.parse(await new Blob(parts).text());
        await libs; step(.88);
        const bin = Uint8Array.from(atob(m.weights), c => c.charCodeAt(0)).buffer;
        const source = { load: async () => ({ modelTopology: m.topology, weightSpecs: m.specs, weightData: bin, format: 'graph-model' }) };
        await tf.ready();
        net = await posenet.load({ architecture: 'MobileNetV1', outputStride: 16, multiplier: .5, quantBytes: 2, inputResolution: R, modelUrl: source });
        step(.94);
        bx.fillRect(0, 0, R, R);
        await net.estimateMultiplePoses(big, { maxDetections: 1 });   // compiles the shaders now, not on the first shot
        api.ready = true; step(1);
      } catch (e) { console.warn('People finder did not load', e); api.failed = true; onProgress(-1); }
      return api.ready;
    })();
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a || b;
  function segDist(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  }

  // Turns 17 joints into a head circle, a torso capsule and limb capsules. All units are 0..1 of the crop.
  function shape(pose) {
    const k = i => pose.keypoints[i].score > .3 ? { x: pose.keypoints[i].position.x / R, y: pose.keypoints[i].position.y / R } : null;
    const ls = k(5), rs = k(6), lh = k(11), rh = k(12);
    if (!(ls || rs) || (!(ls && rs) && !(lh || rh))) return null;
    const top = mid(ls, rs), sw = ls && rs ? dist(ls, rs) : 0;
    const bot = mid(lh, rh) || { x: top.x, y: top.y + sw * 1.4 };
    const unit = Math.max(sw, dist(top, bot) * .55);
    if (unit < .02) return null;
    const face = [0, 1, 2, 3, 4].map(k).filter(Boolean);
    const head = face.length ? { x: face.reduce((s, p) => s + p.x, 0) / face.length, y: face.reduce((s, p) => s + p.y, 0) / face.length }
      : { x: top.x + (top.x - bot.x) * .3, y: top.y + (top.y - bot.y) * .3 };
    const limbs = [[5, 7], [7, 9], [6, 8], [8, 10], [11, 13], [13, 15], [12, 14], [14, 16]].map(([a, b]) => [k(a), k(b)]).filter(([a, b]) => a && b);
    const pts = [head, top, bot, ...pose.keypoints.map((_, i) => k(i)).filter(Boolean)];
    const pad = unit * .35;
    return { score: pose.score, top, bot, unit, head, limbs,
      box: { x0: Math.min(...pts.map(p => p.x)) - pad, y0: Math.min(...pts.map(p => p.y)) - pad * 1.3, x1: Math.max(...pts.map(p => p.x)) + pad, y1: Math.max(...pts.map(p => p.y)) + pad * .6 } };
  }

  function zone(p, x, y, tol = .012) {
    const at = { x, y };
    if (dist(at, p.head) < p.unit * .42 + tol) return 'head';
    if (segDist(at, p.head, p.top) < p.unit * .24 + tol && dist(at, p.head) < dist(at, p.top)) return 'head';   // neck
    if (segDist(at, p.top, p.bot) < p.unit * .52 + tol) return 'body';
    if (p.limbs.some(([a, b]) => segDist(at, a, b) < p.unit * .2 + tol)) return 'limb';
    return null;
  }

  // An outfit is 12 hue bins and 4 grey bins read off the torso, plus an average colour for the swatch.
  function outfit(p, px) {
    const h = new Float32Array(16), dx = p.bot.x - p.top.x, dy = p.bot.y - p.top.y, l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l * p.unit * .27, ny = dx / l * p.unit * .27; let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < 12; i++) for (let j = -4; j <= 4; j++) {
      const t = .12 + i / 11 * .62, x = Math.round((p.top.x + dx * t + nx * j / 4) * S), y = Math.round((p.top.y + dy * t + ny * j / 4) * S);
      if (x < 0 || y < 0 || x >= S || y >= S) continue;
      const o = (y * S + x) * 4, R_ = px[o], G_ = px[o + 1], B_ = px[o + 2], mx = Math.max(R_, G_, B_), mn = Math.min(R_, G_, B_), c = mx - mn;
      const colour = Math.max(0, Math.min(1, (c / 255 - .08) / .16));
      if (c) {
        let H = mx === R_ ? ((G_ - B_) / c + 6) % 6 : mx === G_ ? (B_ - R_) / c + 2 : (R_ - G_) / c + 4; H = H * 2 % 12;
        const f = Math.floor(H), w = H - f; h[f] += colour * (1 - w); h[(f + 1) % 12] += colour * w;
      }
      const v = mx / 255 * 3, f = Math.min(2, Math.floor(v)), w = v - f; h[12 + f] += (1 - colour) * (1 - w); h[13 + f] += (1 - colour) * w;
      r += R_; g += G_; b += B_; n++;
    }
    if (n < 6) return null;
    const s = new Float32Array(19);
    for (let i = 0; i < 12; i++) s[i] = h[i] * .5 + h[(i + 1) % 12] * .25 + h[(i + 11) % 12] * .25;
    for (let i = 12; i < 16; i++) s[i] = h[i] * .7 + (h[i - 1 < 12 ? 12 : i - 1] + h[i + 1 > 15 ? 15 : i + 1]) * .15;
    let sum = 0; for (let i = 0; i < 16; i++) sum += s[i]; for (let i = 0; i < 16; i++) s[i] /= sum;
    s[16] = r / n / 255; s[17] = g / n / 255; s[18] = b / n / 255;
    return s;
  }
  function sim(a, b) { let t = 0; for (let i = 0; i < 16; i++) t += Math.sqrt(a[i] * b[i]); return t; }
  function blend(list) { const o = new Float32Array(19); for (const s of list) for (let i = 0; i < 19; i++) o[i] += s[i] / list.length; return o; }
  function encode(s) { return [...s].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''); }
  function decode(t) { return typeof t === 'string' && /^[0-9a-f]{38}$/.test(t) ? Float32Array.from(t.match(/../g), x => parseInt(x, 16) / 255) : null; }

  // k > 1 looks at a wider square around the same centre, for people too close to fit. Results always come back in units of the k = 1 square.
  async function see(video, c, k = 1) {
    const t = performance.now(), W = video.videoWidth || video.width, H = video.videoHeight || video.height, s = c.s * k, x = c.x - (s - c.s) / 2, y = c.y - (s - c.s) / 2;
    const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + s), y1 = Math.min(H, y + s), q = R / s;
    if (k > 1) { bx.fillStyle = '#808080'; bx.fillRect(0, 0, R, R); }
    bx.drawImage(video, x0, y0, x1 - x0, y1 - y0, (x0 - x) * q, (y0 - y) * q, (x1 - x0) * q, (y1 - y0) * q); sx.drawImage(big, 0, 0, S, S);
    const px = sx.getImageData(0, 0, S, S).data;
    const poses = await net.estimateMultiplePoses(big, { flipHorizontal: false, maxDetections: 6, scoreThreshold: .35, nmsRadius: 20 });
    const out = poses.filter(p => p.score > .2).map(shape).filter(Boolean);
    for (const p of out) { p.outfit = outfit(p, px); if (k !== 1) grow(p, k); }
    api.ms = api.ms ? api.ms * .8 + (performance.now() - t) * .2 : performance.now() - t;
    return out.sort((a, b) => b.unit - a.unit);
  }
  function grow(p, k) {
    const m = v => .5 + (v - .5) * k, f = a => a && { x: m(a.x), y: m(a.y) }; p.top = f(p.top); p.bot = f(p.bot); p.head = f(p.head); p.unit *= k; p.limbs = p.limbs.map(l => l.map(f));
    for (const e in p.box) p.box[e] = m(p.box[e]);
  }
  return api;
})();
