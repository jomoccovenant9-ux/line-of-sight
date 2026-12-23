// The 3D layer over the camera picture: the gun in your hands and the drones in the room.
// The camera picture also lights them, so metal picks up the colours of the real place you are in.
const World = (() => {
  const none = { ok: false, equip() {}, light() {}, frame() { return null; } };
  if (!self.THREE) return none;
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z); let r;
  try { r = new T.WebGLRenderer({ canvas: document.getElementById('gl'), alpha: true, antialias: true }); } catch { return none; }
  r.setClearColor(0, 0); r.autoClear = false; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
  const room = new T.Scene(), hand = new T.Scene(), eye = new T.PerspectiveCamera(50, 1, .1, 60), cam = new T.PerspectiveCamera(46, 1, .02, 30);
  const flash = new T.PointLight(0xff5a3c, 0, 3, 1.6); hand.add(flash);
  for (const s of [room, hand]) { const k = new T.DirectionalLight(0xffffff, 1.7), b = new T.DirectionalLight(0xffffff, .9); k.position.set(-1.5, 3, 2); b.position.set(2, 1, -2); s.add(k, b); }

  // ---- light from the camera ----
  const pm = new T.PMREMGenerator(r), ec = document.createElement('canvas'); ec.width = 256; ec.height = 128; const e = ec.getContext('2d'); let env = null;
  function light(video) {
    if (video) { e.drawImage(video, 0, 0, 128, 128); e.save(); e.translate(256, 0); e.scale(-1, 1); e.drawImage(video, 0, 0, 128, 128); e.restore(); }
    else { const g = e.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#e9e6df'); g.addColorStop(.5, '#8d8a84'); g.addColorStop(1, '#2d2c2b'); e.fillStyle = g; e.fillRect(0, 0, 256, 128); }
    if (video) { e.fillStyle = 'rgba(150,150,152,.5)'; e.fillRect(0, 0, 256, 128); }   // keep the metal's own colour, take only a hint of the room
    e.fillStyle = 'rgba(255,255,255,.95)'; e.fillRect(20, 12, 70, 9); e.fillRect(150, 18, 60, 7); e.fillRect(228, 40, 7, 40);   // strip lights, so edges always catch
    const t = new T.CanvasTexture(ec); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace;
    const n = pm.fromEquirectangular(t); room.environment = hand.environment = n.texture; env?.dispose(); env = n; t.dispose();
  }

  // ---- materials: worn metal and moulded polymer ----
  const nc = document.createElement('canvas'); nc.width = nc.height = 256; { const c = nc.getContext('2d'); c.fillStyle = '#9a9a9a'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { const v = 110 + Math.random() * 110 | 0; c.fillStyle = `rgba(${v},${v},${v},.35)`; c.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); } for (let i = 0; i < 46; i++) { c.strokeStyle = `rgba(235,235,235,${Math.random() * .4})`; c.beginPath(); const x = Math.random() * 256, y = Math.random() * 256; c.moveTo(x, y); c.lineTo(x + Math.random() * 40 - 20, y + Math.random() * 10 - 5); c.stroke(); } }
  const grit = new T.CanvasTexture(nc); grit.wrapS = grit.wrapT = T.RepeatWrapping; grit.repeat.set(3, 3);
  const std = (color, metalness, roughness, o = {}) => new T.MeshStandardMaterial({ color, metalness, roughness, roughnessMap: grit, bumpMap: grit, bumpScale: .0006, envMapIntensity: 1.5, ...o });
  const steel = std(0x74787f, .9, .5), bare = std(0xd4d7db, 1, .34), poly = std(0x2b2d30, .05, .9), dark = new T.MeshBasicMaterial({ color: 0x050505 }), glow = new T.MeshBasicMaterial({ color: 0xff3a24 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x9fc4ff, metalness: 0, roughness: .05, transparent: true, opacity: .22, envMapIntensity: 2 });

  // Parts are described by a side view: [forward, up] points, given a thickness and bevelled edges.
  let G = null;
  const add = (g, m, x = 0, y = 0, f = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, -f); G.add(o); return o; };
  function side(p, w, m, b = .007, x = 0) { const g = new T.ExtrudeGeometry(new T.Shape(p.map(([f, y]) => new T.Vector2(f, y))), { depth: w - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 3 }); g.translate(0, 0, -(w - 2 * b) / 2); g.rotateY(Math.PI / 2); return add(g, m, x); }
  const box = (w, h, l, m, x, y, f) => add(new T.BoxGeometry(w, h, l), m, x, y, f);
  const tube = (rad, l, m, f, y, x = 0, r2 = rad) => { const g = new T.CylinderGeometry(r2, rad, l, 28); g.rotateX(-Math.PI / 2); return add(g, m, x, y, f); };
  const hoop = (rad, th, m, f, y, x = 0) => add(new T.TorusGeometry(rad, th, 10, 30), m, x, y, f);
  const rail = (a, b, y, w = .05) => { box(w, .012, b - a, steel, 0, y, (a + b) / 2); for (let f = a + .012; f < b; f += .028) box(w + .006, .01, .014, steel, 0, y + .01, f); };
  const ribs = (a, b, y, h, w, n) => { for (let i = 0; i < n; i++) box(w, h, .006, dark, 0, y, a + (b - a) * i / (n - 1)); };
  const guard = (f, y, s = 1) => { const o = add(new T.TorusGeometry(.05 * s, .008, 8, 28), poly, 0, y, f); o.rotation.y = Math.PI / 2; o.scale.set(1.25, 1, 1); side([[f + .005, y + .045], [f + .02, y + .045], [f + .012, y - .025], [f, y - .02]], .014, steel, .003); };
  const grip = (f, y, l = .27, w = .066) => { side([[f - .055, y], [f + .06, y], [f + .02, y - l], [f - .1, y - l], [f - .108, y - l + .03]], w, poly, .014); for (let i = 0; i < 7; i++) box(w + .003, .006, .06, dark, 0, y - .05 - i * .026, f - .008 - i * .0055); };
  const mouth = (f, y, rad) => { tube(rad, .012, dark, f, y); G.userData.tip = V(0, y, -f - .01); };

  const build = {
    pip(tint) {   // sidearm
      side([[-.1, .052], [-.1, .135], [-.082, .152], [.36, .152], [.392, .128], [.392, .052]], .078, steel); side([[.05, .058], [.05, .128], [.3, .128], [.34, .1], [.34, .058]], .084, tint, .004);
      side([[-.085, .002], [-.098, .052], [.392, .052], [.392, .012], [.21, .002]], .07, poly); grip(-.02, .01, .28); guard(.1, -.032); ribs(-.085, -.02, .1, .07, .081, 7); ribs(.35, .378, .1, .06, .08, 3);
      tube(.025, .05, bare, .4, .104); mouth(.427, .104, .015); box(.014, .02, .02, steel, 0, .16, .36); for (const x of [-.018, .018]) box(.012, .02, .02, steel, x, .16, -.075); box(.005, .008, .005, glow, 0, .164, .349);
      box(.087, .014, .16, glow, 0, .072, .18); box(.05, .03, .16, steel, 0, -.004, .29); return [.156, .03, .4];
    },
    rattler(tint) {   // submachine gun
      side([[-.2, .03], [-.2, .14], [-.16, .165], [.3, .165], [.34, .14], [.34, .03]], .084, steel); side([[-.17, .05], [-.13, .13], [.08, .13], [.12, .05]], .09, tint, .004); side([[.3, .035], [.3, .155], [.56, .145], [.59, .11], [.56, .045]], .074, poly);
      for (let i = 0; i < 5; i++) for (const x of [-.038, .038]) { const o = tube(.012, .004, dark, 0, 0); o.rotation.y = Math.PI / 2; o.position.set(x, .1, -.35 - i * .043); }
      grip(-.08, .035); guard(.05, -.002); side([[.13, .04], [.22, .04], [.25, -.28], [.16, -.29]], .046, steel); ribs(.17, .22, -.13, .22, .049, 3); side([[.4, .05], [.48, .05], [.47, -.13], [.42, -.13]], .05, poly, .014);
      tube(.018, .16, bare, .65, .105); tube(.03, .09, steel, .69, .105); mouth(.737, .105, .013); rail(-.14, .54, .168); side([[-.2, .12], [-.42, .11], [-.44, -.06], [-.4, -.06], [-.36, .06], [-.2, .07]], .036, poly); box(.093, .012, .2, glow, 0, .148, -.02); return [.186, .06, .7];
    },
    knocker(tint) {   // shotgun
      side([[-.18, .0], [-.2, .13], [-.12, .162], [.26, .162], [.3, .13], [.3, -.005]], .088, steel); side([[-.08, .03], [-.08, .13], [.2, .13], [.23, .03]], .094, tint, .004);
      tube(.041, .56, steel, .56, .112); tube(.03, .5, steel, .54, .032); side([[.4, -.008], [.38, .06], [.4, .078], [.66, .078], [.68, .06], [.66, -.008]], .096, poly, .016); ribs(.42, .64, .035, .06, .099, 9); for (const f of [.36, .74]) hoop(.05, .011, steel, f, .1);
      tube(.05, .06, bare, .84, .112); mouth(.872, .112, .034); grip(-.1, .01); guard(.04, -.03); side([[-.18, .12], [-.52, .07], [-.54, -.12], [-.47, -.12], [-.2, .02]], .062, poly, .014); for (let i = 0; i < 5; i++) { const o = tube(.013, .075, tint, 0, 0); o.rotation.x = Math.PI / 2; o.position.set(-.056, .085, -(-.04 + i * .05)); } box(.02, .02, .02, glow, 0, .165, .8); rail(-.1, .24, .165); return [.183, .05, .83];
    },
    longshot(tint) {   // marksman rifle
      side([[-.2, .02], [-.22, .13], [-.14, .16], [.34, .16], [.38, .13], [.38, .02]], .078, steel); side([[.36, .03], [.36, .15], [.74, .14], [.77, .1], [.74, .04]], .07, tint, .01); for (let i = 0; i < 6; i++) box(.076, .03, .032, dark, 0, .095, .43 + i * .055);
      tube(.02, .5, bare, .98, .1); tube(.032, .13, steel, 1.24, .1); for (let i = 0; i < 3; i++) box(.07, .02, .014, dark, 0, .1, 1.2 + i * .035); mouth(1.31, .1, .014); grip(-.1, .03); guard(.03, -.006); side([[.1, .03], [.22, .03], [.23, -.14], [.12, -.15]], .05, poly);
      side([[-.2, .12], [-.6, .13], [-.62, -.09], [-.54, -.1], [-.42, .02], [-.2, .03]], .055, tint, .014); rail(-.14, .36, .163); box(.083, .01, .24, glow, 0, .06, .18); scope(.23, .06); return [.23, .06, 1.22];
    },
    bubbler(tint) {   // launcher
      tube(.082, .5, steel, .42, .1); tube(.093, .1, tint, .66, .1); mouth(.712, .1, .066); hoop(.082, .012, bare, .72, .1); side([[-.22, .02], [-.22, .15], [-.14, .175], [.2, .175], [.24, .02]], .1, steel); const d = tube(.12, .17, tint, .23, .06); d.rotation.z = .2; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; tube(.036, .176, dark, .23, .06 + Math.sin(a) * .074, Math.cos(a) * .074); }
      grip(-.12, .03); guard(.0, -.01); side([[.46, .03], [.55, .03], [.53, -.19], [.47, -.19]], .056, poly, .016); side([[-.22, .13], [-.5, .1], [-.52, -.09], [-.45, -.09], [-.22, .05]], .064, poly, .014); rail(-.18, .16, .178); box(.108, .014, .2, glow, 0, .15, -.06); return [.196, .0, .66];
    } };
  function scope(y, f) { tube(.027, .26, steel, f + .05, y); tube(.04, .1, steel, f + .2, y, 0, .044); tube(.036, .07, steel, f - .1, y); tube(.037, .003, glass, f + .252, y); tube(.031, .004, dark, f - .136, y); for (const k of [-.02, .11]) box(.034, .05, .03, steel, 0, y - .036, f + k); tube(.013, .03, bare, f + .05, y + .03).rotation.x = Math.PI / 2; }
  function reflex(y, f) { box(.05, .014, .09, steel, 0, y + .004, f); const o = hoop(.034, .006, steel, f + .02, y + .046); o.scale.y = 1.05; const g = add(new T.CircleGeometry(.032, 24), glass, 0, y + .046, f + .02); g.material = glass; box(.004, .004, .002, glow, 0, y + .046, f + .018); box(.03, .02, .04, steel, .012, y + .02, f - .02); }

  let key = '', gun = null;
  function equip(id, tintHex, mods) {
    const k = [id, mods.sight, mods.barrel, mods.cooler].join(); if (k === key) return; key = k;
    if (gun) { hand.remove(gun); gun.traverse(o => o.geometry?.dispose()); }
    G = gun = new T.Group(); const [sy, sf, end] = build[id](std(tintHex, .3, .6));
    if (mods.sight && id !== 'longshot') reflex(sy, sf); const t = G.userData.tip;
    if (mods.barrel === 1) { hoop(id === 'bubbler' ? .1 : id === 'knocker' ? .058 : .036, .012, bare, end - .03, t.y); hoop(id === 'bubbler' ? .1 : id === 'knocker' ? .058 : .036, .012, bare, end - .07, t.y); }
    if (mods.barrel === 2) { const w = id === 'bubbler' ? .09 : id === 'knocker' ? .052 : .032, f = -t.z; tube(w, .15, poly, f + .06, t.y); mouth(f + .137, t.y, w * .45); }
    if (mods.cooler) { const x = -.066, y = .08; box(.034, .07, .09, mods.cooler === 2 ? bare : poly, x, y, .02); const o = tube(.028, .006, mods.cooler === 2 ? new T.MeshBasicMaterial({ color: 0x9fdcff }) : dark, 0, 0); o.rotation.y = Math.PI / 2; o.position.set(x - .019, y, -.02); }
    const c = new T.Box3().setFromObject(G).getCenter(V()); G.userData.mid = c; hand.add(G);
  }

  // ---- drones ----
  const pool = new Map(), disc = new T.MeshBasicMaterial({ color: 0xdfe4ea, transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false });
  const skin = { buzzer: 0x9aa3ac, spitter: 0xa8443a, brick: 0x8c8766, boss: 0x4a4d53 };
  function drone(d) {
    const g = new T.Group(), old = G; G = g; const body = std(skin[d.kind], .75, .5), boss = d.kind === 'boss', heavy = d.kind === 'brick' || boss;
    const hull = add(new T.SphereGeometry(.42, 28, 18), body); hull.scale.set(1, heavy ? .72 : .56, 1.05); const belt = add(new T.TorusGeometry(.43, .035, 10, 40), steel); belt.rotation.x = Math.PI / 2;
    side([[-.3, .1], [-.2, .3], [.2, .3], [.38, .1]], .34, steel, .03); const n = boss ? 6 : 4;
    for (let i = 0; i < n; i++) { const a = (i + .5) / n * 6.283, x = Math.cos(a) * .82, z = Math.sin(a) * .82, arm = add(new T.CylinderGeometry(.035, .055, .6, 10), steel, x * .62, .06, z * .62); arm.rotation.set(0, -a, Math.PI / 2, 'YXZ'); add(new T.CylinderGeometry(.075, .085, .15, 16), bare, x, .1, z); const p = add(new T.CylinderGeometry(.36, .36, .006, 30), disc, x, .2, z), b = add(new T.BoxGeometry(.7, .008, .045), poly, x, .195, z); (g.userData.spin ||= []).push(b); hoopFlat(.38, x, .19, z); }
    add(new T.CylinderGeometry(.2, .22, .12, 28), steel, 0, -.02, -.4).rotation.x = Math.PI / 2; const lens = add(new T.SphereGeometry(.155, 22, 16), new T.MeshBasicMaterial({ color: 0xff2d18 }), 0, -.02, -.42); add(new T.SphereGeometry(.05, 12, 10), new T.MeshBasicMaterial({ color: 0xffd9cf }), 0, .01, -.555);
    if (d.t.shoots) for (const x of [-.27, .27]) { const o = add(new T.CylinderGeometry(.045, .05, .5, 14), steel, x, -.25, -.3); o.rotation.x = Math.PI / 2; add(new T.CylinderGeometry(.03, .03, .01, 12), dark, x, -.25, -.556).rotation.x = Math.PI / 2; }
    if (heavy) for (const x of [-1, 1]) side([[-.25, -.18], [-.3, .16], [.22, .2], [.34, -.05]], .06, body, .02, x * .44);
    G = old; g.userData.body = body; g.userData.lens = lens.material; room.add(g); pool.set(d, g); return g;
  }
  function hoopFlat(rad, x, y, z) { const o = add(new T.TorusGeometry(rad, .014, 6, 32), poly, x, y, z); o.rotation.x = Math.PI / 2; }

  let W = 0, H = 0, spin = 0; const lag = { x: 0, y: 0 };
  // s: {w,h,play,hero,lift,dt,t,kick,heat,locked,drones,view,zoom,turn}. Returns where the muzzle is on screen.
  function frame(s) {
    if (s.w !== W || s.h !== H) { W = s.w; H = s.h; r.setPixelRatio(Math.min(1.75, devicePixelRatio || 1)); r.setSize(W, H, false); }
    r.clear(); const u = Math.min(W, H);
    if (s.drones) {
      for (const [d, g] of pool) if (!s.drones.includes(d)) { room.remove(g); g.traverse(o => o.geometry?.dispose()); pool.delete(d); }
      const D = 5; eye.aspect = W / H; eye.fov = 2 * Math.atan(H / u / 2 / D) * 180 / Math.PI; eye.zoom = s.zoom; eye.position.z = D; eye.updateProjectionMatrix();
      for (const d of s.drones) { const g = pool.get(d) || drone(d), k = d.t.size * 1.25; g.position.set(d.x - s.view.x, s.view.y - d.y, 0); g.scale.setScalar(k); g.rotation.set(.16 + Math.sin(d.age * 2.1) * .06, (d.x - s.view.x) * -.5 + Math.sin(d.a) * .22, Math.sin(d.age * 1.7) * .1, 'YXZ'); for (const b of g.userData.spin) b.rotation.y = d.age * 47; g.userData.body.emissive.setScalar(d.flash * .8); g.userData.lens.color.set(d.t.shoots && d.next < .6 ? 0xffffff : 0xff2d18); }
      if (pool.size) r.render(room, eye);
    } else if (pool.size) { for (const [, g] of pool) room.remove(g); pool.clear(); }
    if (!gun || !(s.play || s.hero)) return null;
    glow.color.set(0xff3a24).lerp(new T.Color(0xfff1d0), (s.heat || 0) / 100); cam.aspect = W / H; cam.clearViewOffset(); gun.position.set(0, 0, 0); gun.rotation.set(0, 0, 0); gun.scale.setScalar(1);
    if (s.hero) {
      const m = gun.userData.mid, len = new T.Box3().setFromObject(gun).getSize(V()).z; spin += s.dt * .5; cam.fov = 30; const half = Math.tan(15 * Math.PI / 180), free = H - s.lift; cam.position.set(0, 0, Math.max(len * .56 / (half * W / H), .62 * H / (free - s.top) / 2 / half)); cam.setViewOffset(W, H, 0, (s.lift - s.top) / 2, W, H); cam.updateProjectionMatrix();
      const p = new T.Matrix4().makeRotationFromEuler(new T.Euler(.14, Math.PI / 2 + .35 + Math.sin(spin) * .32, 0, 'XYZ')); gun.setRotationFromMatrix(p); gun.position.copy(m.clone().negate().applyMatrix4(p)); flash.intensity = 0;
    } else {
      cam.fov = 46; cam.position.set(0, 0, 0); cam.updateProjectionMatrix(); lag.x += (Math.max(-.09, Math.min(.09, s.turn.x * 2.4)) - lag.x) * Math.min(1, s.dt * 9); lag.y += (Math.max(-.07, Math.min(.07, s.turn.y * 2.4)) - lag.y) * Math.min(1, s.dt * 9);
      const hh = Math.tan(23 * Math.PI / 180), hw = hh * W / H, z = -.62, k = s.kick, portrait = Math.min(1, W / H / .62);
      gun.scale.setScalar(.56 * (.7 + .3 * portrait)); gun.position.set(-z * hw * .5 + lag.x + Math.sin(s.t / 900) * .002, z * hh * .56 - lag.y * .8 + Math.sin(s.t / 640) * .003 + (s.locked ? -.02 : 0), z + k * .055);
      gun.rotation.set(.085 + k * .13 + (s.locked ? .12 : 0), .13 + .05 * portrait + lag.x * .8, -.05 + lag.x * .9, 'YXZ'); flash.intensity = k > .6 ? 3.2 * k : 0;
    }
    gun.updateMatrixWorld(); const tip = gun.localToWorld(gun.userData.tip.clone()); flash.position.copy(tip); r.clearDepth(); r.render(hand, cam); const p = tip.project(cam); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H };
  }
  light(null);
  return { ok: true, equip, light, frame };
})();
