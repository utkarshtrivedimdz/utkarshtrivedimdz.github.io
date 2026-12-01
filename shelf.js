// The toy shelf: the cast of the Geofast trailer stand on a shelf, each next to one part of the work.
// Hover (or focus a label) and the toy reacts; click and its card opens. Without WebGL the page is plain.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const stage = document.querySelector('.stage');
const canvas = stage.querySelector('canvas');
const bubble = stage.querySelector('.bubble');
const chips = [...stage.querySelectorAll('.chips button')];
const sheet = document.getElementById('sheet');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// who: character file. h: toy height in shelf units. base/hover/click: motion clips. seat: sits on the shelf edge.
const STOPS = [
  { id: 'geofast', who: 'RK', name: 'The Rookie', h: 0.8, base: 'idle', hover: 'waving', click: 'standing_cheering', prop: 'phone',
    line: 'This is the game I fight in. Come and see.' },
  { id: 'trailer', who: 'VL', name: 'The Champion', h: 1.2, base: 'idle', hover: 'taunt', click: 'laughing', prop: 'tv',
    line: 'I am the villain of the trailer. Press play.' },
  { id: 'drowned-hymn', who: 'MX', name: 'The old ranger', h: 0.92, base: 'sit_idle', hover: 'sit_point', click: 'sit_laugh', seat: true, turn: 'mixamorigNeck', prop: 'book',
    line: 'He wrote a whole book. Not one tank in it. I checked.' },
  { id: 'experience', who: 'IN', name: 'The soldier', h: 0.96, base: 'idle', hover: 'thumbs_up', click: 'standing_cheering', prop: 'blocks',
    line: 'Before the games: years of data platforms. Here is the record.' },
  { id: 'about', who: 'PE', name: 'The Ally', h: 0.86, base: 'sit_idle', hover: 'sit_cheer', click: 'sit_cheer', seat: true, prop: 'frame',
    line: 'Who made us? Him. Ask me anything.' },
  { id: 'contact', who: 'JP', name: 'The scout', h: 0.9, base: 'idle', hover: 'waving', click: 'standing_cheering', prop: 'plane',
    line: 'Go on, say hello.' },
];
const BW = 1.95, BH = 1.36, D = 0.9, T = 0.17;   // bay width, bay height, shelf depth, board thickness

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  stage.classList.add('no-3d');
}
if (renderer) start();

function start() {
  document.documentElement.classList.add('has-3d');
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let shelfBusy = false, shelfCb = null;       // are the shelf's own pictures still downloading?
  THREE.DefaultLoadingManager.onStart = () => { shelfBusy = true; };
  THREE.DefaultLoadingManager.onLoad = () => { shelfBusy = false; shelfCb?.(); };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16203a);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
  const tl = new THREE.TextureLoader();
  const tex = (src, rx = 1, ry = 1) => {
    const t = tl.load(src); t.colorSpace = THREE.SRGBColorSpace;
    if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
    t.anisotropy = 4; return t;
  };

  // ---- light: a warm lamp from the upper left, cool fill from the right
  scene.add(new THREE.HemisphereLight(0xfff3e0, 0x6a5a70, 1.7));
  const key = new THREE.DirectionalLight(0xffe6c0, 2.3);
  key.position.set(-1.4, 2.4, 12); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4.5, bottom: -4.5, near: 1, far: 30 });
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fc0ff, 0.55); fill.position.set(5, 1, 6); scene.add(fill);

  // ---- materials
  const wood = (rx, ry) => new THREE.MeshStandardMaterial({ map: tex('img/tex-wood.jpg', rx, ry), roughness: 0.72 });
  const paint = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const paper = (bg, a, b) => {          // star wallpaper, drawn here
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 1.5 + rnd() * 3.5;
      g.fillStyle = i % 5 ? a : b;
      if (i % 7 === 0) {          // a four-point star
        g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.9 : r * 3; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill();
      } else { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const wallTex = paper('#1b2747', 'rgba(255,240,205,.28)', 'rgba(255,196,120,.4)'), backTex = paper('#f1d9a8', 'rgba(255,255,255,.75)', 'rgba(255,122,89,.55)');
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 36), new THREE.MeshBasicMaterial({ map: wallTex })); wallTex.repeat.set(30, 18); wall.position.z = -D / 2 - 0.05; scene.add(wall);

  // ---- the shelf unit, rebuilt when the column count changes
  const unit = new THREE.Group(); scene.add(unit);
  const bays = STOPS.map((s, i) => { const g = new THREE.Group(); g.userData.stop = s; scene.add(g); s.bay = g; s.i = i; return g; });
  let cols = 0, rows = 0;
  const box = (w, h, d, mat, x, y, z, parent = unit) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };
  function label(text) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d');
    g.fillStyle = '#fff6e2'; g.beginPath(); g.roundRect(4, 4, 504, 104, 26); g.fill();
    g.strokeStyle = '#e2b25a'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#2b2440'; g.font = '600 58px Fredoka, "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 256, 60);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function buildUnit(c) {
    cols = c; rows = Math.ceil(STOPS.length / cols);
    for (const o of [...unit.children]) { unit.remove(o); o.geometry?.dispose(); }
    const W = cols * BW, H = rows * BH, y0 = -H / 2;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H + T), new THREE.MeshStandardMaterial({ map: backTex.clone(), roughness: 0.95 }));
    back.material.map.repeat.set(W / 1.6, (H + T) / 1.6); back.position.set(0, T / 2, -D / 2); back.receiveShadow = true; unit.add(back);
    for (let r = 0; r <= rows; r++) box(W + T * 2, T, D + 0.06, wood(cols * 0.8, 0.12), 0, y0 + r * BH - T / 2 + (r === rows ? T : 0), 0.03);
    for (const sx of [-1, 1]) box(T, H + T * 2, D, wood(0.12, rows * 0.7), sx * (W / 2 + T / 2), 0, 0).material.map.rotation = Math.PI / 2;
    // fairy lights along the top
    const cols5 = [0xffd166, 0xff7a59, 0x7bdcb5, 0x9fc0ff, 0xffa8d8];
    const n = Math.round(W / 0.36);
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = (u - 0.5) * (W - 0.2), sag = Math.sin(u * Math.PI * cols) ** 2 * 0.09;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: cols5[i % 5], emissiveIntensity: 2 }));
      b.position.set(x, y0 + H - 0.06 - sag, D / 2 - 0.05); b.userData.twinkle = i; unit.add(b);
    }
    STOPS.forEach((s, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      s.bay.position.set((col - (cols - 1) / 2) * BW, y0 + (rows - 1 - row) * BH, 0);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.162), new THREE.MeshBasicMaterial({ map: label(s.label), toneMapped: false }));
      tag.position.set(s.bay.position.x + (s.seat ? -0.42 : 0), s.bay.position.y - T / 2, D / 2 + 0.065); unit.add(tag); s.tag = tag;
    });
    key.target.position.set(0, 0, 0); scene.add(key.target);
    Object.assign(key.shadow.camera, { left: -W / 2 - 1, right: W / 2 + 1, top: H / 2 + 1, bottom: -H / 2 - 1 }); key.shadow.camera.updateProjectionMatrix();
    for (const s of STOPS) if (s.ch) seatOrStand(s);
  }

  // ---- props: one small toy thing per stop
  const pic = (src, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(src), toneMapped: false }));
  const PROPS = {
    phone(g) {
      const p = new THREE.Group(); box(0.36, 0.74, 0.045, paint(0x1c1b22, 0.35), 0, 0, 0, p);
      const s = pic('img/geofast-01_battle.jpg', 0.32, 0.69); s.position.z = 0.024; p.add(s);
      p.position.set(0.48, 0.4, 0.0); p.rotation.set(-0.16, -0.32, 0); g.add(p);
      box(0.3, 0.05, 0.2, paint(0xff7a59), 0.5, 0.025, -0.06, g); return p;
    },
    tv(g) {
      const p = new THREE.Group(); box(0.78, 0.56, 0.3, paint(0xffb347, 0.5), 0, 0, 0, p);
      box(0.6, 0.4, 0.02, paint(0x15131c, 0.3), -0.04, 0, 0.15, p);
      const s = pic('img/geofast-teaser-poster.jpg', 0.56, 0.36); s.position.set(-0.04, 0, 0.162); p.add(s);
      for (const sx of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34), paint(0xdddddd, 0.3, 0.8)); a.position.set(sx * 0.12, 0.42, 0); a.rotation.z = -sx * 0.5; p.add(a);
        box(0.07, 0.07, 0.07, paint(0x2b2440), sx * 0.26, -0.31, 0.06, p);
      }
      for (let k = 0; k < 2; k++) { const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 16), paint(0xfff6e2)); kn.rotation.x = Math.PI / 2; kn.position.set(0.32, 0.1 - k * 0.14, 0.16); p.add(kn); }
      p.position.set(-0.52, 0.62, -0.08); p.rotation.y = 0.3; g.add(p);
      box(0.5, 0.28, 0.34, wood(0.3, 0.3), -0.52, 0.14, -0.08, g); return p;
    },
    book(g) {
      const p = new THREE.Group(); box(0.6, 0.92, 0.12, paint(0x141a36, 0.6), 0, 0, 0, p);
      box(0.56, 0.88, 0.1, paint(0xf3e7c9, 0.9), 0.025, 0, 0, p);
      const c = pic('img/book-cover.jpg', 0.585, 0.915); c.position.z = 0.0615; p.add(c);
      p.position.set(-0.42, 0.47, -0.1); p.rotation.set(-0.08, 0.28, 0); g.add(p); return p;
    },
    blocks(g) {
      const p = new THREE.Group(); const cs = [0xff7a59, 0xffd166, 0x7bdcb5, 0x9fc0ff];
      const face = (ch, col) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#' + col.toString(16).padStart(6, '0'); x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 10; x.strokeRect(5, 5, 118, 118); x.fillStyle = '#2b2440'; x.font = '700 84px Fredoka, "Trebuchet MS", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
      const at = [[-0.15, 0.42, 0, 0.12], [0.14, 0.42, 0.01, -0.1], [-0.16, 0.14, 0, -0.06], [0.15, 0.14, 0.02, 0.14]];
      'DATA'.split('').forEach((ch, k) => { const m = box(0.28, 0.28, 0.28, new THREE.MeshStandardMaterial({ map: face(ch, cs[k]), roughness: 0.6 }), at[k][0], at[k][1], at[k][2], p); m.rotation.y = at[k][3]; });
      p.position.set(0.48, 0, -0.12); g.add(p); return p;
    },
    frame(g) {
      const p = new THREE.Group(); box(0.62, 0.62, 0.05, paint(0xffd166, 0.45), 0, 0, 0, p);
      const s = pic('img/headshot.jpg', 0.52, 0.52); s.position.z = 0.027; p.add(s);
      p.position.set(-0.45, 0.36, -0.12); p.rotation.set(-0.2, 0.3, 0); g.add(p); return p;
    },
    plane(g) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.42, -0.26, 0.05, -0.2, 0, 0, -0.16, 0, 0, 0.42, 0, 0, -0.16, 0.26, 0.05, -0.2, 0, 0, 0.42, 0, 0, -0.16, 0, -0.1, -0.2], 3));
      geo.computeVertexNormals();
      const p = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xff7a59, roughness: 0.8, side: THREE.DoubleSide, flatShading: true }));
      p.castShadow = true; p.scale.setScalar(0.8); p.position.set(0.5, 0.72, 0.05); p.rotation.set(0.25, -1.0, 0.1); p.userData.fly = true; g.add(p); return p;
    },
  };

  // ---- characters
  const loader = new GLTFLoader(); const draco = new DRACOLoader(); draco.setDecoderPath('vendor/three/draco/'); loader.setDRACOLoader(draco);
  const v3 = new THREE.Vector3();
  function seatOrStand(s) {
    const ch = s.ch, side = (s.prop === 'tv' || s.prop === 'book' || s.prop === 'frame') ? 0.42 : -0.4;
    ch.root.position.set(side, 0, s.seat ? 0 : 0.08);
    ch.root.rotation.y = -side * 0.35;
    if (s.seat) {                  // slide forward and up until the hips rest on the shelf's front edge
      ch.mixer.setTime(0); s.bay.updateMatrixWorld(true);
      ch.hips.getWorldPosition(v3); s.bay.worldToLocal(v3);
      ch.root.position.y += 0.14 * s.h - v3.y;
      ch.root.position.z += D / 2 - 0.1 - v3.z;
    }
    ch.home = ch.root.position.clone();
  }
  function play(ch, name, once = false, fade = 0.28) {
    const next = ch.actions[name] || ch.actions[ch.stop.base];
    if (!next || (ch.current === next && !once)) return;
    next.reset(); next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = true;
    next.fadeIn(fade).play(); if (ch.current && ch.current !== next) ch.current.fadeOut(fade); ch.current = next; ch.once = once;
  }
  function loadChar(s) {
    return new Promise(res => loader.load(`models/${s.who}.glb`, g => {
      const root = g.scene; const b = new THREE.Box3().setFromObject(root); const k = s.h / (b.max.y - b.min.y);
      const holder = new THREE.Group(); root.scale.setScalar(k); root.position.y = -b.min.y * k; holder.add(root);
      root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material.metalness > 0.05) { o.material.metalness = 0.05; o.material.roughness = Math.max(o.material.roughness, 0.5); } if (s.who === 'VL' && o.material.map) o.material.color.setScalar(1.9); } });
      const mixer = new THREE.AnimationMixer(root); const actions = {};
      for (const a of g.animations) actions[a.name] = mixer.clipAction(a);
      const eyes = []; root.traverse(o => { if (/^(white|iris|irisrim|pupil|glint2?|lid|lidlow|lash|glow|core|low)[LR]$/.test(o.name)) eyes.push([o, o.scale.y]); });
      const ch = { stop: s, root: holder, mixer, actions, eyes, blink: 2 + Math.random() * 4, head: root.getObjectByName('mixamorigHead'), turn: root.getObjectByName(s.turn || 'mixamorigHead'), hips: root.getObjectByName('mixamorigHips'), yaw: 0, pitch: 0, born: clock.elapsedTime };
      mixer.addEventListener('finished', () => { ch.once = false; play(ch, hovered === s ? s.hover : s.base); });
      s.ch = ch; s.bay.add(holder); play(ch, s.base, false, 0); seatOrStand(s);
      loaded++; stage.style.setProperty('--loaded', loaded / STOPS.length); if (loaded === STOPS.length) stage.classList.add('ready');
      res();
    }, undefined, () => res()));
  }

  // ---- camera fit: the unit fills the stage, leaving room for the title above and labels below
  const view = { x: 0, y: 0, dist: 10 };
  function fit() {
    const w = stage.clientWidth, screen = w / window.innerHeight;
    const want = screen >= 1.25 ? 3 : screen < 0.72 && w < 560 ? 1 : 2; if (want !== cols) buildUnit(want);
    const W = cols * BW + T * 2 + 0.3, H = rows * BH + T * 2;
    const hello = stage.querySelector('.hello');
    // on a phone the unit is one toy wide and as tall as it needs: the stage grows and the page scrolls down it
    stage.style.height = cols === 1 ? Math.round(hello.offsetTop + hello.offsetHeight + 14 + w / W * H + 64) + 'px' : '';
    const h = stage.clientHeight, asp = w / h;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
    const top = Math.min(cols === 1 ? 0.9 : 0.42, (hello.offsetTop + hello.offsetHeight + 14) / h), bot = Math.min(0.14, 64 / h);   // share of the stage kept clear above and below
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const needH = Math.max(H / (1 - top - bot), W / asp);
    view.dist = needH / 2 / tan + D / 2; view.y = (top - bot) / 2 * needH; view.x = 0;
    cam.aspect = asp; cam.updateProjectionMatrix();
  }

  // ---- pointer: which bay is under it, and where the toys should look
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(0, 0.2), lookAt = new THREE.Vector3(0, 0.5, 6);
  const hits = STOPS.map(s => { const m = new THREE.Mesh(new THREE.BoxGeometry(BW * 0.96, BH - T, D), new THREE.MeshBasicMaterial({ visible: false })); m.position.y = (BH - T) / 2; m.userData.stop = s; s.bay.add(m); return m; });
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(D / 2 + 1.6));
  let hovered = null, hasPtr = false;
  function setHover(s, from) {
    if (hovered === s) return;
    if (hovered?.ch && !hovered.ch.once) play(hovered.ch, hovered.base);
    hovered = s; canvas.style.cursor = s ? 'pointer' : '';
    chips.forEach(c => c.classList.toggle('on', !!s && c.dataset.stop === s.id));
    if (s) { bubble.querySelector('b').textContent = s.name; bubble.querySelector('span').textContent = s.line; if (s.ch) play(s.ch, s.hover); s.pop = clock.elapsedTime; }
    bubble.classList.toggle('show', !!s);
  }
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam); ray.ray.intersectPlane(plane, lookAt);
    return ray.intersectObjects(hits)[0]?.object.userData.stop || null;
  }
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; hasPtr = true; setHover(pick(e)); });
  canvas.addEventListener('pointerleave', () => { hasPtr = false; setHover(null); });
  canvas.addEventListener('click', e => { const s = pick(e); if (s) { setHover(s); open(s); } });
  chips.forEach(c => {
    const s = STOPS.find(x => x.id === c.dataset.stop);
    c.addEventListener('focus', () => setHover(s)); c.addEventListener('pointerenter', () => setHover(s));
    c.addEventListener('blur', () => setHover(null)); c.addEventListener('pointerleave', () => setHover(null));
    c.addEventListener('click', () => open(s));
  });

  // ---- the card that opens
  function open(s) {
    if (s.ch) play(s.ch, s.click, true);
    const src = document.getElementById(s.id).cloneNode(true);
    src.removeAttribute('id'); src.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    sheet.dataset.stop = s.id;
    sheet.querySelector('.who').textContent = s.name + ' shows you';
    sheet.querySelector('.sheet-body').replaceChildren(src);
    setTimeout(() => { if (!sheet.open) sheet.showModal(); sheet.querySelector('.close').focus({ preventScroll: true }); sheet.scrollTop = 0; requestAnimationFrame(() => { sheet.scrollTop = 0; }); }, calm ? 0 : 420);
  }
  sheet.addEventListener('close', () => { sheet.querySelector('.sheet-body').replaceChildren(); setHover(null); });
  sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  sheet.querySelector('.close').addEventListener('click', () => sheet.close());

  // ---- frame loop
  const clock = new THREE.Clock(); let loaded = 0, visible = true, nextAntic = 5;
  const q = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), hp = new THREE.Vector3(), camAt = new THREE.Vector3();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    // camera: a small sway with the pointer, so the shelf has depth
    const sx = calm ? 0 : ptr.x * 0.45, sy = calm ? 0 : ptr.y * 0.22;
    camAt.set(view.x + sx, view.y + sy, view.dist); cam.position.lerp(camAt, cam.userData.set ? 0.06 : 1); cam.userData.set = true;
    cam.lookAt(view.x, view.y, 0);
    if (!hasPtr) lookAt.set(Math.sin(t * 0.4) * 2.5, view.y + Math.sin(t * 0.27) * 0.8, D / 2 + 2.5);
    if (!calm && !hovered && !sheet.open && t > nextAntic) {     // now and then one toy does something by itself
      nextAntic = t + 5 + Math.random() * 5; const s = STOPS[Math.floor(Math.random() * STOPS.length)];
      if (s.ch && !s.ch.once) play(s.ch, s.hover, true);
    }
    for (const s of STOPS) {
      const ch = s.ch; if (!ch) continue;
      ch.mixer.update(dt);
      const age = t - ch.born, drop = calm ? 1 : Math.min(1, age / 0.7);       // new toys drop in with a bounce
      const e = 1 - Math.pow(1 - drop, 3) * Math.cos(drop * 9);
      ch.root.scale.setScalar(0.4 + 0.6 * Math.min(1, drop * 2)); ch.root.position.y = ch.home.y + (1 - e) * 0.5; ch.root.visible = true;
      if (ch.head) {                      // heads follow the pointer
        ch.head.getWorldPosition(hp); const dx = lookAt.x - hp.x, dy = hasPtr || cols > 1 ? lookAt.y - hp.y : Math.sin(t * 0.27 + ch.stop.i) * 0.5, dz = lookAt.z - hp.z;
        const yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) - ch.root.rotation.y, -0.7, 0.7), pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.35, 0.4);
        const k = 1 - Math.pow(0.002, dt); ch.yaw += (yaw - ch.yaw) * k; ch.pitch += (pitch - ch.pitch) * k;
        eul.set(-ch.pitch * 0.8, ch.yaw * 0.8, 0); (ch.turn || ch.head).quaternion.multiply(q.setFromEuler(eul));
      }
      if (!calm && ch.eyes.length) {      // a blink: the eye parts squash flat for a moment
        if (t > ch.blink + 0.16) ch.blink = t + 1.5 + Math.random() * 4.5;
        const u = (t - ch.blink) / 0.16, f = u > 0 && u < 1 ? 1 - 0.94 * Math.sin(u * Math.PI) : 1;
        for (const [o, y] of ch.eyes) o.scale.y = y * f;
      }
      if (s.propObj) {
        const since = t - (s.pop ?? -9), wob = hovered === s && !calm ? Math.sin(since * 9) * Math.exp(-since * 2.2) * 0.12 : 0;
        s.propObj.scale.setScalar((s.propObj.userData.fly ? 0.8 : 1) * (1 + wob + (hovered === s ? 0.05 : 0)));
        if (s.propObj.userData.fly && !calm) { s.propObj.position.y = 0.72 + Math.sin(t * 1.6) * 0.05; s.propObj.rotation.z = 0.1 + Math.sin(t * 1.1) * 0.12; }
      }
    }
    if (!calm) unit.children.forEach(o => { if (o.userData.twinkle !== undefined) o.material.emissiveIntensity = 1.6 + Math.sin(t * 2 + o.userData.twinkle * 1.7) * 0.9; });
    if (hovered?.ch) {                    // the speech bubble sits above the speaker's head
      (hovered.ch.head || hovered.ch.root).getWorldPosition(hp); hp.y += hovered.h * 0.3; hp.project(cam);
      const w = stage.clientWidth, h = stage.clientHeight, bw = bubble.offsetWidth / 2 + 10;
      bubble.style.left = Math.max(bw, Math.min(w - bw, (hp.x * 0.5 + 0.5) * w)) + 'px';
      bubble.style.top = Math.max(bubble.offsetHeight + 8, (-hp.y * 0.5 + 0.5) * h) + 'px';
    }
    renderer.render(scene, cam);
  }

  STOPS.forEach(s => { s.label = chips.find(c => c.dataset.stop === s.id).textContent.trim(); });
  const go = () => {
    fit(); STOPS.forEach(s => { s.propObj = PROPS[s.prop](s.bay); });
    new ResizeObserver(fit).observe(stage);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(stage);
    frame();
    // the toys come last: after the page itself (fonts, pictures, styles) and the shelf's own pictures have loaded
    const pageDone = new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true }));
    const shelfDone = new Promise(r => { if (!shelfBusy) r(); else { shelfCb = r; setTimeout(r, 8000); } });
    Promise.all([pageDone, shelfDone]).then(() => new Promise(r => (window.requestIdleCallback || setTimeout)(r, { timeout: 1500 })))
      .then(() => STOPS.reduce((p, s) => p.then(() => loadChar(s)), Promise.resolve()));      // one after another, in shelf order
  };
  (document.fonts?.load ? document.fonts.load('600 58px Fredoka').catch(() => {}) : Promise.resolve()).then(go);
  window.__shelf = { STOPS, open, setHover, cam, view, clock };
}
