// Shot plan for "Bagaimana Candi Borobudur Dibangun?" — timed to voice.mp3 (78.99 s, 30 fps, 2370 frames).
// Sentence times (s): 0-1.99 title | 2.76-11.92 | 12.60-18.67 | 19.34-24.16 | 24.74-29.83 | 30.44-36.11 | 36.75-39.61 |
// 40.20-49.66 (40.2 "sembilan tingkat" | 42.74 "enam persegi, tiga lingkaran" | 47.31 "stupa besar") | 50.38-55.86 | 56.52-64.35 | 64.99-73.51 | 74.09-78.78
import { camFromKeys, M, idle, blinkAt, walk, q, clamp, lerp, ramp } from './motion.js';
export const FPS = 30, TOTAL = 2370, DECK = 0;
export const SHOTS = [
  { id: 'hook', a: 0, b: 59, light: 'dawn', ext: 70, dof: 0 },
  { id: 'stones', a: 60, b: 357, light: 'golden', ext: 22, dof: 10 },
  { id: 'reveal', a: 358, b: 559, light: 'day', ext: 62, dof: 0 },
  { id: 'king', a: 560, b: 744, light: 'golden', ext: 14, dof: 9 },
  { id: 'carry', a: 745, b: 894, light: 'day', ext: 16, dof: 8 },
  { id: 'lock', a: 895, b: 1097, light: 'day', ext: 9, dof: 12 },
  { id: 'but', a: 1098, b: 1187, light: 'blue', ext: 22, dof: 8 },
  { id: 'tiers', a: 1188, b: 1489, light: 'blue', ext: 48, dof: 0 },
  { id: 'relief', a: 1490, b: 1674, light: 'golden', ext: 14, dof: 6 },
  { id: 'craft1', a: 1675, b: 1789, light: 'soft', ext: 14, dof: 8 },
  { id: 'craft2', a: 1790, b: 1859, light: 'soft', ext: 10, dof: 12 },
  { id: 'craft3', a: 1860, b: 1924, light: 'soft', ext: 10, dof: 12 },
  { id: 'pull', a: 1925, b: 2204, light: 'golden', ext: 70, dof: 0 },
  { id: 'rise', a: 2205, b: 2369, light: 'sunrise', ext: 60, dof: 3 },
];
export const shotAt = (f) => SHOTS.find((s) => f >= s.a && f <= s.b) || SHOTS[SHOTS.length - 1];
export const smooth = M.smooth;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---------- lights ----------
const mk = (o) => ({ waterDeep: '#2c6c8c', waterShal: '#5aaec4', glint: '#effaff', vig: 0.22, shadowExt: 30, ...o });
export const LIGHTS = {
  dawn: mk({ az: 100, el: 7, sky: '#c9b0cc', ground: '#6e6a62', hemi: 1.05, sun: '#ffd2a0', sunI: 2.2, fog: '#ecc8bc', fogNear: 35, fogFar: 330,
    skyTop: '#6f78b8', skyHor: '#ffd2a8', sunDisc: '#fff0c8', sunSize: 0.004, sat: 1.1, gain: '#fff0e6', vig: 0.3 }),
  day: mk({ az: 140, el: 46, sky: '#c4d6f2', ground: '#8a8262', hemi: 1.15, sun: '#fff1dc', sunI: 2.5, fog: '#cadcf0', fogNear: 90, fogFar: 900,
    skyTop: '#3f80d4', skyHor: '#c3daf2', sat: 1.1, vig: 0.2 }),
  golden: mk({ az: 8, el: 14, sky: '#9a90c8', ground: '#6a4c40', hemi: 1.0, sun: '#ffb46c', sunI: 2.9, fog: '#f0b88c', fogNear: 80, fogFar: 820,
    skyTop: '#6f6eb0', skyHor: '#ffc27e', sunDisc: '#fff0c8', sunSize: 0.0035, sat: 1.12, gain: '#fff2e2', vig: 0.26 }),
  blue: mk({ az: 205, el: 32, sky: '#8fa8d8', ground: '#4a5578', hemi: 1.05, sun: '#b8c8ff', sunI: 1.8, fog: '#7f90c0', fogNear: 70, fogFar: 760,
    skyTop: '#1f2f6a', skyHor: '#8ea0d6', sat: 1.0, gain: '#e8eeff', vig: 0.3 }),
  soft: mk({ az: 150, el: 38, sky: '#bcd0ea', ground: '#7a7660', hemi: 1.25, sun: '#fff6e8', sunI: 2.0, fog: '#cfdcec', fogNear: 90, fogFar: 900,
    skyTop: '#5088d0', skyHor: '#cfe0f2', sat: 1.06, vig: 0.22 }),
  sunrise: mk({ az: 250, el: 12, sky: '#b49ad0', ground: '#6a5048', hemi: 1.05, sun: '#ffb070', sunI: 3.1, fog: '#f6c49a', fogNear: 60, fogFar: 760,
    skyTop: '#5a62b0', skyHor: '#ffcf94', sunDisc: '#fff4d0', sunSize: 0.006, sat: 1.15, gain: '#fff0e0', vig: 0.3 }),
};
export const lightFor = (S, f) => ({ ...LIGHTS[S.light], shadowExt: S.ext });

// ---------- cameras ----------
const CAMS = {
  hook: [
    { f: 0, pos: [0, 5, 125], look: [0, 11, 0], fov: 40 },
    { f: 59, pos: [4, 9.5, 118], look: [0, 12, 0], fov: 38.5 },
  ],
  stones: [
    { f: 60, pos: [24.5, 1.5, 11], look: [28.5, 1.0, 4.5], fov: 38 },
    { f: 130, pos: [26, 2.3, 21], look: [28, 1.4, 2], fov: 40 },
    { f: 210, pos: [36, 5.5, 42], look: [24, 2.2, 0], fov: 42 },
    { f: 300, pos: [58, 12, 66], look: [4, 5, 4], fov: 42 },
    { f: 357, pos: [60, 12.6, 68], look: [4, 5, 4], fov: 42 },
  ],
  reveal: [
    { f: 358, pos: [-20, 3, 98], look: [0, 9, 0], fov: 40 },
    { f: 450, pos: [-8, 10, 114], look: [0, 10, 0], fov: 42 },
    { f: 559, pos: [30, 16, 106], look: [0, 10, 0], fov: 40, roll: 2 },
  ],
  king: [
    { f: 560, pos: [-4.4, 4.5, 24.5], look: [-2.8, 3.5, 13], fov: 32 },
    { f: 650, pos: [-4.0, 4.3, 22.0], look: [-2.7, 3.5, 13], fov: 30 },
    { f: 744, pos: [-9, 5.2, 29], look: [-2, 3.3, 13], fov: 38 },
  ],
  carry: [
    { f: 745, pos: [7, 1.9, 33], look: [5, 1.7, 25.5], fov: 36 },
    { f: 894, pos: [-0.5, 2.1, 33], look: [-3, 1.8, 25.5], fov: 36 },
  ],
  lock: [
    { f: 895, pos: [-13.0, 1.0, 27.0], look: [-13.5, 0.45, 22.8], fov: 36 },
    { f: 990, pos: [-13.3, 0.9, 26.0], look: [-13.5, 0.5, 22.8], fov: 30 },
    { f: 1020, pos: [-13.3, 0.9, 25.6], look: [-13.5, 0.5, 22.8], fov: 29 },
    { f: 1097, pos: [-12.4, 1.6, 31.5], look: [-13.2, 0.9, 22.8], fov: 40 },
  ],
  but: [
    { f: 1098, pos: [-11.9, 1.7, 28.0], look: [-12.2, 1.6, 23.4], fov: 32 },
    { f: 1140, pos: [-11.4, 3.2, 30], look: [-10, 3.0, 20], fov: 38 },
    { f: 1187, pos: [-4, 10, 44], look: [0, 8, 12], fov: 44 },
  ],
  tiers: [
    { f: 1188, pos: [58, 5, 96], look: [0, 4, 0], fov: 44 },
    { f: 1282, pos: [50, 9, 88], look: [0, 7, 0], fov: 44 },
    { f: 1410, pos: [34, 20, 70], look: [0, 11, 0], fov: 42 },
    { f: 1489, pos: [20, 25, 44], look: [0, 18, 0], fov: 38, roll: 3 },
  ],
  relief: [
    { f: 1490, pos: [-1.3, 4.3, 29], look: [-1.3, 3.3, 17.5], fov: 34 },
    { f: 1674, pos: [1.3, 4.3, 29], look: [1.3, 3.3, 17.5], fov: 34 },
  ],
  craft1: [
    { f: 1675, pos: [-1.0, 3.9, 29], look: [-0.2, 3.5, 19], fov: 34 },
    { f: 1789, pos: [0.4, 3.9, 28.2], look: [-0.2, 3.5, 19], fov: 33 },
  ],
  craft2: [
    { f: 1790, pos: [1.0, 3.5, 24.4], look: [0.9, 4.0, 19], fov: 27 },
    { f: 1859, pos: [1.0, 3.5, 23.6], look: [0.9, 4.0, 19], fov: 25 },
  ],
  craft3: [
    { f: 1860, pos: [-1.5, 3.5, 24.4], look: [-1.5, 4.0, 19], fov: 27 },
    { f: 1924, pos: [-1.5, 3.5, 23.6], look: [-1.5, 4.0, 19], fov: 25 },
  ],
  pull: [
    { f: 1925, pos: [14, 6.5, 44], look: [0, 8, 0], fov: 42 },
    { f: 2060, pos: [36, 16, 84], look: [0, 10, 0], fov: 42, path: [[22, 10, 62]] },
    { f: 2204, pos: [72, 30, 150], look: [0, 12, 0], fov: 36 },
  ],
  rise: [
    { f: 2205, pos: [60, 9, 92], look: [0, 15, 0], fov: 36 },
    { f: 2300, pos: [38, 15, 66], look: [0, 19, 0], fov: 32, roll: 2 },
    { f: 2369, pos: [26, 19, 48], look: [0, 22, 0], fov: 29, roll: 4 },
  ],
};
const KICKS = [{ f: 1008, a: 0.05 }, { f: 1440, a: 0.03 }, { f: 2223, a: 0.05 }];
export const camAt = (f) => {
  const S = shotAt(f), c = camFromKeys(CAMS[S.id], f, { kicks: KICKS });
  const flash = (a, d, k) => (f >= a && f < a + d ? (1 - (f - a) / d) * k : 0);
  c.flash = Math.max(flash(358, 6, 0.85), flash(560, 6, 0.85), flash(1188, 5, 0.6), f >= 2346 ? Math.sin(clamp((f - 2346) / 22) * Math.PI) * 0.28 : 0);
  const near = ['stones', 'king', 'carry', 'lock', 'but', 'relief', 'craft1', 'craft2', 'craft3'].includes(S.id);
  if (S.id === 'lock') c.shadowAt = [-13.5, 0.5, 22.8];
  else if (near) c.shadowAt = c.look;
  else c.shadowAt = [0, 6, 0];
  return c;
};

// ---------- lens ----------
export const dofAt = (f) => {
  const S = shotAt(f), C = camAt(f);
  let cinf = S.dof;
  if (S.id === 'stones') cinf = lerp(12, 0, smooth(ramp(f, 130, 260)));
  if (S.id === 'rise') cinf = lerp(5, 0, smooth(ramp(f, 2205, 2260)));
  return { focus: dist(C.pos, C.look), cinf, near: 1 };
};

// ---------- world state ----------
const up = (f, a, d = 16) => smooth((f - a) / d);
const levelsAt = (f) => {
  const L = new Array(9).fill(0);
  if (f < 60 || (f >= 358 && f < 560) || f >= 1490) return L.fill(1);
  if (f < 358) return L;
  if (f < 745) { L[0] = 1; return L; }
  if (f < 895) { L[0] = 1; L[1] = up(f, 760, 70); return L; }
  if (f < 1188) { L[0] = L[1] = 1; L[2] = up(f, 900, 70); L[3] = up(f, 1010, 70); return L; }
  L[0] = up(f, 1192, 22);
  for (let i = 1; i <= 5; i++) L[i] = up(f, 1283 + (i - 1) * 13, 16);
  for (let j = 0; j < 3; j++) L[6 + j] = up(f, 1356 + j * 16, 16);
  return L;
};
export const worldAt = (f) => {
  const stupa = f < 60 ? 1 : f < 358 ? 0 : f < 560 ? 1 : f < 1432 ? 0 : f < 1490 ? M.back((f - 1432) / 28) : 1;
  let pile = 0;
  if (f >= 60 && f < 358) pile = 0.12 + 0.88 * ramp(f, 60, 330);
  else if (f >= 358 && f < 560) pile = 0.35;
  else if (f >= 560 && f < 1188) pile = 1;
  else if (f >= 1188 && f < 1490) pile = 0.5;
  else if (f >= 1490) pile = 0.15;
  return { L: levelsAt(f), stupa, pile, jointVis: f >= 895 && f < 1188, join: M.easeOut(ramp(f, 935, 1008)), helmet: null };
};

// ---------- actors (2D cards) ----------
const TINT = { dawn: '#ffe6dc', day: '#ffffff', golden: '#ffe2c8', blue: '#d8e2ff', soft: '#ffffff', sunrise: '#ffd9b0' };
const person = (T, tint, who, seed, f, pos, o = {}, extra = {}) => {
  const id = idle(f, seed);
  const opts = { seed, blink: blinkAt(f, seed), bob: q(id.bob, 3), tilt: q(id.tilt, 1), headTilt: q(id.headTilt, 1), ...o };
  return { key: who + JSON.stringify(opts), draw: (p) => T.romanFront(p, who, opts), x: pos[0], y: pos[1], z: pos[2], tint, ...extra };
};
const porter = (T, tint, f, seed, pos, o = {}) => {
  const ph = (walk(f, 0, 1.1, 0.8).phase + seed * 0.21) % 1;
  const bobv = 0.012 * Math.abs(Math.sin(ph * Math.PI * 2));
  return [
    person(T, tint, 'porter', seed, f, pos, { L: 'belly', R: 'belly', step: q(ph, 2), facing: -1, expr: 'neutral', bob: q(bobv, 3), ...o }, { order: 2 }),
    { key: 'block', draw: (p) => T.blockCard(p), x: pos[0], y: pos[1] + bobv + 0.02, z: pos[2] + 0.05, tint, order: 3, blob: false },
  ];
};

export const actorsAt = (f, T) => {
  const S = shotAt(f), out = [], tint = TINT[S.light];
  const P_ = (who, seed, pos, o, extra) => out.push(person(T, tint, who, seed, f, pos, o, extra));
  switch (S.id) {
    case 'stones': {
      const t = f - 60;
      for (let k = 0; k < 3; k++) out.push(...porter(T, tint, f, 11 + k, [33 - t * 0.037 - k * 4.2, 0, -2.5 + k * 3.8]));
      if (f > 200) for (let k = 0; k < 3; k++) out.push(...porter(T, tint, f, 21 + k, [38 - (f - 200) * 0.037 - k * 4, 0, 9 + k * 2]));
      break;
    }
    case 'reveal': {
      const t = f - 358;
      for (let k = 0; k < 4; k++) out.push(...porter(T, tint, f, 31 + k, [12 - t * 0.037 - k * 3.6, 0, 31 + (k % 2) * 1.5]));
      P_('civA', 41, [-9, 0, 36], { facing: 1, L: 'point' }); P_('civB', 42, [-7.4, 0, 36.3], { facing: 1, expr: 'smile' });
      break;
    }
    case 'king': {
      const nod = f > 640 ? q(Math.sin((f - 640) * 0.3) * 0.012, 3) : 0;
      P_('raja', 51, [-3.5, 2.2, 13], { L: 'hip', R: f < 700 ? 'point' : 'hang', expr: 'stern', look: 0.5, facing: 1 });
      P_('sage', 52, [-1.9, 2.2, 13.4], { L: 'cross', R: 'cross', expr: f > 620 ? 'smile' : 'neutral', look: -0.4, facing: -1, bob: nod });
      break;
    }
    case 'carry': {
      const t = f - 745;
      for (let k = 0; k < 3; k++) out.push(...porter(T, tint, f, 61 + k, [18 - t * 0.037 - k * 3.6, 0, 25.5]));
      const hit = f % 18 < 5;
      P_('mason', 71, [-6.5, 0, 24], { L: hit ? 'up' : 'hip', R: 'hip', expr: 'grin', look: 0.3, facing: 1, tilt: hit ? 3 : 0 });
      P_('mason', 72, [-9.7, 0, 24.6], { L: 'hip', R: hit ? 'hang' : 'up', expr: 'smile', look: 0.2, facing: 1 });
      break;
    }
    case 'lock': case 'but': {
      const ok = f > 1012;
      P_('mason', 81, [-12.2, 0, 23.4], { L: ok ? 'thumb' : 'hip', R: 'hip', expr: S.id === 'but' ? (f > 1120 ? 'smile' : 'neutral') : ok ? 'grin' : 'neutral', look: S.id === 'but' ? -0.5 : -0.4, facing: -1 });
      break;
    }
    case 'relief': {
      const hit = f % 16 < 5, y = 2.2;
      P_('mason', 91, [-0.7, y, 19.0], { L: hit ? 'up' : 'hip', R: 'hip', expr: 'grin', look: 0.6, facing: 1 });
      P_('mason', 92, [0.6, y, 19.3], { L: 'hip', R: hit ? 'hang' : 'up', expr: 'smile', look: -0.6, facing: -1 });
      break;
    }
    case 'craft1': case 'craft2': case 'craft3': {
      const y = 2.2, wipe = S.id === 'craft2';
      P_('sage', 101, [-1.5, y, 19.0], { L: 'point', R: 'hip', expr: S.id === 'craft3' ? 'grin' : 'smile', look: 0.4, facing: 1 });
      P_('porter', 102, [0.9, y, 19.2], { L: wipe ? 'cheek' : 'hip', R: 'hip', expr: wipe ? 'shock' : 'neutral', look: -0.4, facing: -1, headTilt: wipe ? 4 : 0 });
      break;
    }
    case 'pull': {
      P_('civA', 111, [-8, 2.2, 19.4], { facing: 1, L: 'point', expr: 'smile' });
      P_('civB', 112, [-6.2, 2.2, 19.6], { facing: 1, expr: 'grin' });
      P_('civC', 113, [3.5, 2.2, 19.2], { facing: -1, L: 'wave', expr: 'smile', wv: f * 0.2 });
      P_('civA', 114, [-5, 0, 30], { facing: 1 }); P_('civB', 115, [-3.4, 0, 30.4], { facing: 1, L: 'point' });
      break;
    }
  }
  return out;
};

// ---------- 2D effects ----------
const FX = (key, draw, pos, s, extra = {}) => ({ key, draw, x: pos[0], y: pos[1], z: pos[2], s, blob: false, shadow: false, order: 5, ...extra });
const puff = (t, pos, s) => FX('puff' + t, (p) => { p.g.translate(150, 700); p.g.scale(1.1, 1.1); T_.fxPuff(p, t); }, pos, s);
let T_ = null;
export const fxAt = (f, T) => {
  T_ = T; const S = shotAt(f), out = [];
  if (S.id === 'stones' && f % 40 < 14) { const t = q((f % 40) / 14); out.push(puff(t, [27.5, 0.2, 5.8], 0.6)); }
  if (S.id === 'carry') { const t = q((f % 18) / 18); out.push(puff(t, [-6.2, 1.3, 25.0], 0.35)); }
  if (S.id === 'relief') { const t = q((f % 16) / 16); out.push(puff(t, [-0.05, 3.6, 18.1], 0.28)); out.push(puff(q(((f + 8) % 16) / 16), [1.1, 3.6, 18.2], 0.28)); }
  if (S.id === 'lock' && f >= 1008 && f < 1036) { const k = q((f - 1008) / 28, 2); out.push(FX('dj' + k, (p) => T.fxDust(p, k, '#d8d4cc'), [-13.1, 0.15, 23.3], 0.8)); }
  if (S.id === 'tiers') {
    for (let i = 1; i <= 5; i++) { const a = 1283 + (i - 1) * 13 + 6, k = q(ramp(f, a, a + 22), 2); if (k > 0 && k < 1) { const w = [40, 35, 30, 25, 20, 15][i] / 2 + 1; for (const sx of [-1, 1]) out.push(FX('dt' + k + sx, (p) => T.fxDust(p, k, '#cfcac0'), [sx * w, i * 2.2 + 0.2, w], 2.4)); } }
  }
  if (S.id === 'rise' && f >= 2223 && f < 2260) { const k = q((f - 2223) / 37, 2); out.push(FX('ds' + k, (p) => T.fxDust(p, k, '#ffe6c0'), [0, 19.2, 3], 4.5, { tint: '#ffe2b0' })); }
  return out;
};
