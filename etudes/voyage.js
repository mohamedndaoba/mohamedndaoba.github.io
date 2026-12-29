// Voyage 3D : Sénégal > Dakar > ESP. 1 unité = 1 km, origine placée sur l'ESP.
import * as T from './three.module.min.js';
const J = document.querySelector('.journey'), stage = J.querySelector('.stage'), canvas = stage.querySelector('canvas');
const steps = [...J.querySelectorAll('.step')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BG = 0x0f2a33;
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
  start(await (await fetch('carte.json')).json());
} catch (e) { J.classList.add('flat'); console.warn('Carte 3D indisponible', e); }

function start(d) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(); scene.background = new T.Color(BG);
  const cam = new T.PerspectiveCamera(38, 1, .01, 3000);
  scene.add(new T.HemisphereLight(0xf4f1e6, 0x24414a, 2.1));
  const sun = new T.DirectionalLight(0xfff0d6, 2.4); sun.position.set(-.6, 1, .5); scene.add(sun);

  const shape = p => { const s = new T.Shape(); p.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; };
  const mat = c => new T.MeshLambertMaterial({ color: c, transparent: true });
  // h : épaisseur, top : altitude du dessus
  const solid = (p, h, top, m) => {
    const g = new T.ExtrudeGeometry(shape(p), { depth: h, bevelEnabled: false });
    g.rotateX(-Math.PI / 2); g.translate(0, top - h, 0); return new T.Mesh(g, m);
  };
  const line = (p, y, m) => new T.Line(new T.BufferGeometry().setFromPoints(p.map(([a, b]) => new T.Vector3(a, y, -b))), m);

  // 1. Le pays, région par région
  const pays = new T.Group(), mR = [mat(0xe6dcc3), mat(0xb9ad90)], mD = [mat(0xe3a55c), mat(0xa8641a)];
  const mB = new T.LineBasicMaterial({ color: 0x9c9072, transparent: true });
  for (const r of d.regions) for (const p of r.p) {
    const dk = r.n === 'Dakar';
    pays.add(solid(p, dk ? 20 : 12, dk ? 6 : 0, dk ? mD : mR));
    pays.add(line(p, dk ? 6.2 : .3, mB));
  }
  scene.add(pays);
  // 2. La presqu'île de Dakar
  const ville = new T.Group(), mV = [mat(0xe6dcc3), mat(0xb9ad90)];
  for (const p of [d.coast, ...d.islands]) ville.add(solid(p, .5, -.002, mV));
  scene.add(ville);
  // 3. Le campus
  const campus = new T.Group(), mN = mat(0xcfc6ae), mE = mat(0xe3a55c), mS = mat(0x7fa08b);
  campus.add(solid(d.esp, .001, 0, mS));
  for (const b of d.buildings) campus.add(solid(b.p, b.h, b.h, b.e ? mE : mN));
  const mRoad = new T.LineBasicMaterial({ color: 0xa3987c, transparent: true });
  for (const r of d.roads) campus.add(line(r, .0006, mRoad));
  scene.add(campus);

  const fade = (ms, o) => ms.flat().forEach(m => { m.opacity = o; m.depthWrite = o > .5; });
  const ramp = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // Repères de texte, visibles selon l'altitude de la caméra
  const tags = [
    ['Dakar', [0, 8, 0], 200, 9000], ['Kébémer, mon lycée', [d.kebemer[0], 1, -d.kebemer[1]], 200, 9000],
    ['ESP', [0, .3, 0], 6, 160], ["Direction de l'ESP", d.dir && [d.dir[0], .02, -d.dir[1]], 0, 1.4]
  ].filter(t => t[1]).map(([t, p, a, b]) => {
    const e = document.createElement('span'); e.className = 'tag3d'; e.textContent = t; stage.append(e);
    return { e, v: new T.Vector3(...p), a, b };
  });

  // Vues : distance, inclinaison, rotation et point visé, pour chaque étape
  let W, H, wide, V;
  const ctry = new T.Vector3(330, 0, 10);
  function size() {
    W = stage.clientWidth; H = stage.clientHeight; wide = W > 820;
    renderer.setSize(W, H, false); cam.aspect = W / H;
    // le texte est à gauche (ordinateur) ou en bas (téléphone) : on décale la carte
    if (wide) cam.setViewOffset(W, H, -W * .2, 0, W, H); else cam.setViewOffset(W, H, 0, H * .22, W, H);
    const k = wide ? 1 : Math.max(1, 1.15 * H / W * .62);
    V = [{ d: 1180 * (wide ? 1 : k * 1.3), tilt: 36, az: 0 }, { d: 44 * k, tilt: 42, az: -14 }, { d: .78 * k, tilt: 52, az: 32 }];
    dirty = true;
  }
  let dirty = true, cur = -1;
  function goal() {
    const y = -J.getBoundingClientRect().top;
    for (let i = 0; i < steps.length; i++) {
      const a = steps[i].offsetTop, b = a + steps[i].offsetHeight - H;
      if (y <= b || i === steps.length - 1) {
        if (y >= a || !i) return i;
        const p = steps[i - 1].offsetTop + steps[i - 1].offsetHeight - H;
        const t = (y - p) / (a - p); return i - 1 + (calm ? Math.round(t) : t * t * (3 - 2 * t));
      }
    }
  }
  const look = new T.Vector3(), v = new T.Vector3();
  function draw(p) {
    const i = Math.min(V.length - 2, Math.floor(p)), t = p - i, A = V[i], B = V[i + 1];
    const D = Math.exp(Math.log(A.d) + (Math.log(B.d) - Math.log(A.d)) * t);
    const tilt = (A.tilt + (B.tilt - A.tilt) * t) * Math.PI / 180, az = (A.az + (B.az - A.az) * t) * Math.PI / 180;
    look.copy(ctry).multiplyScalar(Math.max(0, (D - V[1].d) / (V[0].d - V[1].d)));
    cam.position.set(look.x + D * Math.sin(tilt) * Math.sin(az), D * Math.cos(tilt), look.z + D * Math.sin(tilt) * Math.cos(az));
    cam.near = D / 50; cam.far = D * 8; cam.lookAt(look); cam.updateProjectionMatrix();
    const c = ramp(D, 70, 190), z = 1 - ramp(D, 2.5, 9);
    pays.visible = c > 0; pays.scale.y = Math.min(1, D / V[0].d); ville.scale.y = Math.min(1, D / V[1].d); fade([mR, mD, mB], c);
    ville.visible = D < 260; fade([mV], 1 - ramp(D, 150, 260));
    campus.visible = z > 0; fade([mN, mE, mS, mRoad], z);
    scene.updateMatrixWorld(); cam.updateMatrixWorld();
    for (const g of tags) {
      v.copy(g.v).project(cam); const on = D > g.a && D < g.b && Math.abs(v.x) < .98 && Math.abs(v.y) < .98;
      g.e.style.opacity = on ? 1 : 0;
      const m = g.e.offsetWidth / 2 + 6, x = Math.min(W - m, Math.max(m, (v.x + 1) / 2 * W));
      g.e.style.transform = `translate(${x}px,${(1 - v.y) / 2 * H}px) translate(-50%,-100%)`;
    }
    renderer.render(scene, cam);
  }
  function loop() {
    const r = J.getBoundingClientRect();
    if (r.bottom > 0) {
      const g = goal(), n = cur < 0 || calm || Math.abs(g - cur) < .0005 ? g : cur + (g - cur) * .14;
      if (n !== cur || dirty) { cur = n; dirty = false; draw(cur); }
    }
    requestAnimationFrame(loop);
  }
  new ResizeObserver(size).observe(stage); size(); J.classList.add('ready'); loop();
}
