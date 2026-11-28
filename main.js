import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const W = 1080, H = 1920;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);
const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 2, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .55)); if(vP.y<0.) c = hor;
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);

// ---------- world: Borobudur ----------
const DECK = 0; // ground level (blob shadows follow each card's own ground height)
const waterU = { t: { value: 0 }, deep: { value: new THREE.Color('#2f6f8f') }, shal: { value: new THREE.Color('#5fa8bf') }, glint: { value: new THREE.Color('#e9f6ff') } }; // kept for applyLight()
const world = new THREE.Group(); scene.add(world);

// painted textures (andesite wall with relief panels, lattice stupa)
const reliefCanvas = () => {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = P.rng(77);
  g.fillStyle = '#8b929a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${60 + (r() * 40 | 0)},${66 + (r() * 40 | 0)},${74 + (r() * 40 | 0)},.22)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 6, 2 + r() * 4); }
  for (let k = 0; k < 2; k++) {
    const x0 = k * 256 + 18, w = 220, cx = x0 + w / 2;
    g.fillStyle = '#a7aeb6'; g.fillRect(x0, 22, w, 468); g.strokeStyle = '#38404a'; g.lineWidth = 10; g.strokeRect(x0, 22, w, 468);
    g.strokeStyle = '#4a525c'; g.lineWidth = 7; g.fillStyle = '#8c949d';
    g.beginPath(); g.arc(cx, 200, 82, Math.PI, 0); g.stroke();
    g.beginPath(); g.arc(cx, 205, 28, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(cx, 295, 54, 62, 0, 0, 7); g.fill(); g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * 84, 262, 16, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(cx + s * 84, 330, 18, 44, 0, 0, 7); g.fill(); g.stroke(); }
    for (let i = -3; i <= 3; i++) { g.beginPath(); g.ellipse(cx + i * 26, 425, 13, 26, 0, 0, 7); g.fill(); g.stroke(); }
    g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 20; i++) { const y = 56 + i * 20, xx = x0 + 22 + Math.sin(i * 0.9 + k) * 9; i ? g.lineTo(xx, y) : g.moveTo(xx, y); } g.stroke();
  }
  g.strokeStyle = '#2f353c'; g.lineWidth = 6; g.strokeRect(2, 2, 508, 508);
  return c;
};
const stupaCanvas = () => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#9aa1a9'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2c3239';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 64 + 32 + (y % 2) * 32, cy = y * 64 + 32; g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 16, cy); g.lineTo(cx, cy + 22); g.lineTo(cx - 16, cy); g.closePath(); g.fill(); }
  g.strokeStyle = '#6f777f'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 252);
  return c;
};
M.andes = texM(P.stone(21, 215, 5, 56, 128, 64), 1, 1);
M.relief = texM(reliefCanvas(), 1, 1);
M.stupaM = texM(stupaCanvas(), 3, 2);
M.palm = toon({ color: '#3f7f3a' }); M.palm2 = toon({ color: '#5a9a44' }); M.trunk2 = toon({ color: '#8a6a48' });
M.ground = M.grass.clone(); M.ground.map = M.grass.map.clone(); M.ground.map.repeat.set(160, 160); M.ground.map.needsUpdate = true;
M.site = M.dirt.clone(); M.site.map = M.dirt.map.clone(); M.site.map.repeat.set(16, 16); M.site.map.needsUpdate = true;

const ground = add(new THREE.PlaneGeometry(2400, 2400), M.ground, 0, 0, 0, world, { cast: false }); ground.rotation.x = -Math.PI / 2;
const patch = add(new THREE.PlaneGeometry(112, 112), M.site, 0, 0.03, 0, world, { cast: false }); patch.rotation.x = -Math.PI / 2;

// the temple: 6 square terraces + 3 round terraces + main stupa. Each level is a pivoted group that "grows" from its base.
const TW = [40, 35, 30, 25, 20, 15], LH = 2.0, SQ = 2.2, RR = [6.2, 4.8, 3.4], RH = 1.1, RS = 1.3;
const Y0 = (i) => (i < 6 ? i * SQ : 6 * SQ + (i - 6) * RS);
const levels = [];
const relMats = [M.relief, M.relief, M.andes, M.andes, M.relief, M.relief];
for (let i = 0; i < 6; i++) {
  const g = new THREE.Group(); g.position.y = Y0(i); world.add(g);
  add(tbox(TW[i], LH, TW[i], 2), relMats, 0, LH / 2, 0, g);
  add(tbox(TW[i] + 0.5, 0.2, TW[i] + 0.5, 2), M.andes, 0, LH + 0.1, 0, g);
  // little corner finials on the rim
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.ConeGeometry(0.32, 0.8, 4), M.andes, sx * (TW[i] / 2 + 0.05), LH + 0.6, sz * (TW[i] / 2 + 0.05), g).rotation.y = Math.PI / 4;
  levels.push({ g });
}
const stupaGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
const smallStupa = (parent, x, y, z) => {
  add(new THREE.CylinderGeometry(0.42, 0.5, 0.3, 10), M.andes, x, y + 0.15, z, parent);
  const d = add(stupaGeo, M.stupaM, x, y + 0.3, z, parent); d.scale.set(0.62, 0.7, 0.62);
  add(new THREE.ConeGeometry(0.1, 0.5, 6), M.andes, x, y + 0.3 + 0.7 * 0.62 + 0.15, z, parent);
};
[16, 12, 8].forEach((n, j) => {
  const g = new THREE.Group(); g.position.y = Y0(6 + j); world.add(g);
  add(new THREE.CylinderGeometry(RR[j], RR[j] + 0.1, RH, 40), M.andes, 0, RH / 2, 0, g);
  add(new THREE.CylinderGeometry(RR[j] + 0.25, RR[j] + 0.25, 0.2, 40), M.andes, 0, RH + 0.1, 0, g);
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; smallStupa(g, Math.cos(a) * (RR[j] - 0.9), RS, Math.sin(a) * (RR[j] - 0.9)); }
  levels.push({ g });
});
const mainStupa = new THREE.Group(); mainStupa.position.y = Y0(8) + RS; world.add(mainStupa);
add(new THREE.CylinderGeometry(2.3, 2.5, 0.5, 24), M.andes, 0, 0.25, 0, mainStupa);
{ const d = add(stupaGeo, M.stupaM, 0, 0.5, 0, mainStupa); d.scale.set(2.2, 2.6, 2.2); }
add(new THREE.CylinderGeometry(0.7, 1.0, 0.7, 12), M.andes, 0, 0.5 + 2.6 * 0.62 * 1.55 + 0.1, 0, mainStupa);
add(new THREE.ConeGeometry(0.6, 2.2, 10), M.andes, 0, 0.5 + 2.6 * 0.62 * 1.55 + 1.5, 0, mainStupa);
add(new THREE.SphereGeometry(0.22, 10, 8), M.bronze, 0, 0.5 + 2.6 * 0.62 * 1.55 + 2.75, 0, mainStupa);

// piles of cut stone blocks at the quarry (east of the site)
const blocks = [];
{ const r = P.rng(5), centers = [[28, 4], [34, -9], [23, -15], [36, 11], [27, 16]];
  for (let i = 0; i < 240; i++) {
    const [cx, cz] = centers[i % centers.length], w = 0.8 + r() * 0.7, h = 0.45 + r() * 0.25, d = 0.6 + r() * 0.5;
    const b = add(tbox(w, h, d, 1.2), M.andes, cx + (r() - 0.5) * 8, h / 2 + (r() < 0.3 ? 0.55 : 0), cz + (r() - 0.5) * 8, world);
    b.rotation.y = r() * Math.PI; b.visible = false; blocks.push(b);
  } }

// interlocking blocks for the close-up (tongue and groove)
const JP = [-14.3, 0.3, 22.8];
const joint = new THREE.Group(); joint.position.set(...JP); joint.scale.setScalar(0.6); world.add(joint); joint.visible = false;
const jointB = new THREE.Group(); joint.add(jointB);
add(tbox(1.4, 1.0, 1.0, 1), M.andes, 0, 0, 0, joint);
add(tbox(0.5, 0.4, 1.0, 1), M.andes, 0.95, 0, 0, joint);
add(tbox(1.4, 0.3, 1.0, 1), M.andes, 0, 0.35, 0, jointB); add(tbox(1.4, 0.3, 1.0, 1), M.andes, 0, -0.35, 0, jointB); add(tbox(0.9, 0.4, 1.0, 1), M.andes, 0.25, 0, 0, jointB);

// coconut palms, bushes
const palm = (x, z, h = 9) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  const t = add(new THREE.CylinderGeometry(0.16, 0.3, h, 7), M.trunk2, 0, h / 2, 0, g); t.rotation.z = 0.07;
  const top = new THREE.Group(); top.position.set(-h * 0.035, h, 0); g.add(top);
  for (let i = 0; i < 8; i++) { const lf = add(tbox(3.2, 0.07, 0.7, 1), i % 2 ? M.palm : M.palm2, 1.5, 0, 0, top, { cast: false }); const pv = new THREE.Group(); pv.rotation.y = i * Math.PI / 4; pv.rotation.z = -0.35; top.add(pv); pv.add(lf); }
  add(new THREE.SphereGeometry(0.3, 8, 6), M.trunk2, 0, -0.2, 0, top);
  return g;
};
const rt = P.rng(44);
for (let i = 0; i < 70; i++) { const a = rt() * Math.PI * 2, d = 58 + rt() * 110; palm(Math.cos(a) * d, Math.sin(a) * d, 7 + rt() * 5); }
for (let i = 0; i < 40; i++) { const a = rt() * Math.PI * 2, d = 56 + rt() * 70; add(new THREE.SphereGeometry(1 + rt() * 1.2, 10, 8), M.bush, Math.cos(a) * d, 0.4, Math.sin(a) * d, world).scale.y = 0.7; }
// rolling hills and volcanoes (far)
for (let i = 0; i < 18; i++) { const a = rt() * Math.PI * 2, d = 170 + rt() * 170; const h = add(new THREE.SphereGeometry(40 + rt() * 40, 20, 10), i % 2 ? M.hill : M.hillFar, Math.cos(a) * d, -14, Math.sin(a) * d, world, { cast: false }); h.scale.y = 0.5 + rt() * 0.3; }
for (let i = 0; i < 14; i++) { const a = rt() * Math.PI * 2, d = 520 + rt() * 200, hh = 140 + rt() * 150, r_ = 130 + rt() * 70; const g = new THREE.Group(); g.position.set(Math.cos(a) * d, -5, Math.sin(a) * d); world.add(g); add(new THREE.ConeGeometry(r_, hh, 8), M.mount, 0, hh / 2, 0, g, { cast: false }); }

// clouds: painted billboards far away (no fog, no ink)
const clouds = [];
{ const r = P.rng(90);
  for (let i = 0; i < 14; i++) {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const pen = new T.Pen(c.getContext('2d')); pen.ol = 0;
    pen.g.translate(300, 200); pen.g.scale(1.4, 1.2); pen.g.translate(-300, -200); T.fxCloud(pen, i + 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.667), new THREE.MeshBasicMaterial({ map: P.tex(c), transparent: true, fog: false, depthWrite: false }));
    const a = r() * Math.PI * 2, d = 650 + r() * 250; m.position.set(Math.cos(a) * d, 120 + r() * 160, Math.sin(a) * d); m.scale.setScalar(160 + r() * 140);
    m.userData.ndSkip = true; m.renderOrder = -1; scene.add(m); clouds.push(m);
  } }

// ---------- helmet prop (3D) ----------
const helmet = new THREE.Group(); scene.add(helmet); helmet.visible = false;
{
  const inGeo = new THREE.SphereGeometry(0.98, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const uv = inGeo.attributes.uv, pos = inGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 - pos.getX(i) / 2.1, 0.5 - pos.getZ(i) / 2.1);
  add(inGeo, M.helmIn, 0, 0, 0, helmet);
  add(new THREE.SphereGeometry(1.0, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.helmOut, 0, 0, 0, helmet);
  const band = add(new THREE.TorusGeometry(1.0, 0.07, 8, 48), toon({ color: '#a88a4a' }), 0, 0.02, 0, helmet); band.rotation.x = Math.PI / 2;
  const crest = add(new THREE.CylinderGeometry(1.3, 1.3, 0.22, 32, 1, false, 0, Math.PI), toon({ color: '#8d4b3f' }), 0, 0.95, 0, helmet);
  crest.rotation.z = Math.PI / 2; crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1, 0.6);
}

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
const blobTex = P.tex(P.radial('20,14,30', 0.6));
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.t, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: true });
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(140., 520., d)*.8);
  }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.012,.01,.014), e);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift;
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  void main(){
    float c0 = coc(vUv);
    if (cinf < .5 || c0 < .6) { gl_FragColor = linearToOutputTexel(vec4(texture2D(src, vUv).rgb, 1.)); return; }
    vec3 acc = vec3(0.); float wsum = 0.;
    for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
      vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
      float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
      acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
    gl_FragColor = linearToOutputTexel(vec4(acc/max(wsum,1e-3), 1.)); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
  waterU.deep.value.set(L.waterDeep); waterU.shal.value.set(L.waterShal); waterU.glint.value.set(L.glint);
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

function worldState(S, f) {
  levels.forEach((lv, i) => { const p = S.L[i]; lv.g.visible = p > 0.002; lv.g.scale.set(1, Math.max(0.001, p), 1); });
  const sp = S.stupa; mainStupa.visible = sp > 0.002; mainStupa.scale.setScalar(Math.max(0.001, sp));
  const n = Math.floor(S.pile * blocks.length); blocks.forEach((b, i) => { b.visible = i < n; });
  joint.visible = !!S.jointVis; jointB.position.x = 1.4 + (1 - S.join) * 1.6;
  waterU.t.value = f / 30;
}

function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.color.set(a.tint || '#ffffff'); c.mat.opacity = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? a.y) + 0.02, a.z); c.blob.scale.set(0.95 * s, 0.6 * s, 1); }
  });
}

const helmetState = (h) => {
  helmet.visible = !!h; if (!h) return;
  helmet.position.set(h.x, h.y, h.z); helmet.rotation.set(h.rx || 0, h.ry || 0, h.rz || 0); helmet.scale.setScalar(h.s || 0.17);
};

const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

window.renderFrame = (f) => {
  const S = shotAt(f), L = lightFor(S, f), C = camAt(f);
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); worldState(W_, f);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  helmetState(W_.helmet);
  sky.position.copy(camera.position);
  for (const c of clouds) c.quaternion.copy(camera.quaternion);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false);
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 2.5; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(null); renderer.render(dofScene, fsCam);
  return true;
};
window.TOTAL = TOTAL;
window.ready = true;
