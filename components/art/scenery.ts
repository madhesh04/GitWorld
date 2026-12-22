import type { ZoneId } from '@/lib/game/curriculum';

/** Draws the overworld one logical pixel at a time. No DOM beyond the 2D context. */
type Ctx = CanvasRenderingContext2D;

const noise = (x: number, y: number, s = 0) => {
  let h = Math.imul(x + 7919 * s, 374761393) ^ Math.imul(y + 104729, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number) => t * t * (3 - 2 * t);
const smooth = (x: number, y: number, scale: number, s = 0) => {
  const gx = x / scale, gy = y / scale, x0 = Math.floor(gx), y0 = Math.floor(gy);
  const u = fade(gx - x0), v = fade(gy - y0);
  const a = noise(x0, y0, s), b = noise(x0 + 1, y0, s), c = noise(x0, y0 + 1, s), d = noise(x0 + 1, y0 + 1, s);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
};

interface Biome { ground: [string, string, string]; path: [string, string]; coast: string }
const BIOME: Record<ZoneId, Biome> = {
  init: { ground: ['#dfe9f2', '#cbd9e8', '#f4f9fc'], path: ['#b59b7c', '#8d7760'], coast: '#a9bccf' },
  stage: { ground: ['#7cc46a', '#6ab35c', '#93d47c'], path: ['#e2c58a', '#b99a62'], coast: '#e8d59a' },
  forge: { ground: ['#5b4048', '#4d353f', '#6b4b50'], path: ['#a98573', '#7d5f55'], coast: '#3f2b35' },
  branch: { ground: ['#3f8f5a', '#35804f', '#4c9f66'], path: ['#c9a876', '#9a7d53'], coast: '#c9b57d' },
  merge: { ground: ['#b8955f', '#a88552', '#c8a66f'], path: ['#e8d2a0', '#b7996a'], coast: '#e0c88f' },
  rebase: { ground: ['#6a5aa8', '#5d4e98', '#7a6aba'], path: ['#d9cdf5', '#a797d6'], coast: '#8f80c8' },
};
const ORDER: ZoneId[] = ['init', 'stage', 'forge', 'branch', 'merge', 'rebase'];

const px = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };

function peak(c: Ctx, x: number, y: number, h: number) {
  for (let i = 0; i < h; i++) {
    const half = Math.floor(i * 0.72) + 1;
    const snow = i < h * 0.42 + (noise(i, x) - 0.5) * 3;
    px(c, x - half, y - h + i, half, 1, snow ? '#ffffff' : '#8d97b5');
    px(c, x, y - h + i, half, 1, snow ? '#c9d8ea' : '#66708f');
  }
}
function pine(c: Ctx, x: number, y: number, dark: string, light: string, snow = false) {
  px(c, x - 3, y, 7, 1, 'rgba(20,20,43,.25)');
  px(c, x, y - 2, 1, 2, '#6b4630');
  [[1, 1], [2, 3], [3, 3], [2, 1], [3, 3], [4, 3], [5, 3]].forEach(([w], i) => {
    const half = Math.min(3, Math.floor(w * 0.8));
    px(c, x - half, y - 9 + i, half + 1, 1, snow && i < 2 ? '#fff' : light);
    px(c, x + 1, y - 9 + i, half, 1, dark);
  });
}
function tree(c: Ctx, x: number, y: number) {
  px(c, x - 4, y, 9, 1, 'rgba(20,20,43,.25)');
  px(c, x - 1, y - 4, 2, 4, '#6b4630');
  px(c, x - 4, y - 10, 9, 6, '#2c7048'); px(c, x - 3, y - 12, 7, 9, '#37845a');
  px(c, x - 3, y - 11, 4, 4, '#54ad74'); px(c, x - 2, y - 12, 2, 1, '#7cc98f');
}
function house(c: Ctx, x: number, y: number, roof: string) {
  px(c, x - 5, y, 11, 1, 'rgba(20,20,43,.25)');
  px(c, x - 4, y - 6, 9, 6, '#f3e3c3'); px(c, x - 1, y - 4, 2, 4, '#7a5236'); px(c, x + 2, y - 5, 2, 2, '#f2b33d');
  for (let i = 0; i < 5; i++) px(c, x - 2 - i, y - 11 + i, 5 + i * 2, 1, i === 4 ? '#5b3040' : roof);
}
function tuft(c: Ctx, x: number, y: number, a: string) { px(c, x, y - 2, 1, 2, a); px(c, x + 2, y - 3, 1, 3, a); px(c, x + 4, y - 2, 1, 2, a); }
function flower(c: Ctx, x: number, y: number, a: string) { px(c, x, y - 1, 3, 1, a); px(c, x + 1, y - 2, 1, 3, a); px(c, x + 1, y - 1, 1, 1, '#fff3c4'); }
function windmill(c: Ctx, x: number, y: number) {
  px(c, x - 6, y, 13, 1, 'rgba(20,20,43,.25)');
  for (let i = 0; i < 14; i++) { const h = 3 + Math.floor(i / 5); px(c, x - h, y - 14 + i, h, 1, '#fbf0d8'); px(c, x, y - 14 + i, h, 1, '#d9c8a4'); }
  px(c, x - 3, y - 17, 6, 3, '#b5533c'); px(c, x - 1, y - 4, 2, 4, '#7a5236');
  for (let i = 1; i < 9; i++) { px(c, x + i, y - 15 - i, 2, 1, '#8a5a3b'); px(c, x - i, y - 15 + i, 2, 1, '#8a5a3b'); px(c, x - i, y - 15 - i, 2, 1, '#8a5a3b'); px(c, x + i, y - 15 + i, 2, 1, '#8a5a3b'); }
}
function volcano(c: Ctx, x: number, y: number) {
  for (let i = 0; i < 24; i++) {
    const half = 5 + Math.floor(i * 0.7);
    px(c, x - half, y - 24 + i, half, 1, '#40303c'); px(c, x, y - 24 + i, half, 1, '#2c2130');
  }
  px(c, x - 5, y - 25, 10, 2, '#ffb545'); px(c, x - 3, y - 26, 6, 1, '#fff0a8');
  for (let i = 0; i < 20; i++) { const s = Math.round(Math.sin(i / 3) * 1.6); px(c, x - 1 + s, y - 23 + i, i < 8 ? 2 : 3, 1, i % 3 ? '#f2672a' : '#ffb545'); }
}
function lava(c: Ctx, x: number, y: number, r: number) {
  for (let j = -r; j <= r; j++) {
    const half = Math.round(Math.sqrt(r * r - j * j) * 1.7);
    px(c, x - half - 1, y + j * 0.6, half * 2 + 2, 1, '#2c1f2a'); px(c, x - half, y + j * 0.6, half * 2, 1, noise(x, j) > 0.6 ? '#ffb545' : '#ee5f28');
  }
}
function anvil(c: Ctx, x: number, y: number) { px(c, x - 5, y - 7, 11, 3, '#a9afc9'); px(c, x - 7, y - 7, 3, 1, '#a9afc9'); px(c, x - 2, y - 4, 5, 2, '#7a80a0'); px(c, x - 4, y - 2, 9, 2, '#5f658a'); px(c, x - 5, y, 11, 1, 'rgba(20,20,43,.3)'); }
function rock(c: Ctx, x: number, y: number, a: string, b: string) { px(c, x - 3, y - 3, 6, 3, b); px(c, x - 2, y - 4, 4, 3, a); px(c, x - 3, y, 7, 1, 'rgba(20,20,43,.2)'); }
function ruin(c: Ctx, x: number, y: number) {
  px(c, x - 9, y, 19, 1, 'rgba(20,20,43,.25)');
  [[-9, 9], [-5, 12], [-1, 6], [3, 4], [7, 8]].forEach(([dx, h]) => { px(c, x + dx, y - h, 4, h, '#9c93a0'); px(c, x + dx, y - h, 4, 1, '#c9c1c8'); px(c, x + dx + 3, y - h, 1, h, '#736a7c'); });
}
function flag(c: Ctx, x: number, y: number, a: string, b: string) { px(c, x, y - 14, 1, 14, '#5b3a28'); px(c, x + 1, y - 14, 8, 6, a); px(c, x + 1, y - 9, 6, 2, b); px(c, x + 3, y - 12, 2, 2, '#fff3c4'); }
function tent(c: Ctx, x: number, y: number, a: string, b: string) { for (let i = 0; i < 8; i++) { px(c, x - i, y - 8 + i, i + 1, 1, a); px(c, x + 1, y - 8 + i, i, 1, b); } px(c, x - 1, y - 4, 3, 4, '#3a2a35'); }
function column(c: Ctx, x: number, y: number, h = 12) { px(c, x - 2, y - h, 5, h, '#efe9ff'); px(c, x + 1, y - h, 2, h, '#b9abdf'); px(c, x - 3, y - h - 1, 7, 2, '#fff'); px(c, x - 3, y - 1, 7, 2, '#cfc4ef'); }
function temple(c: Ctx, x: number, y: number) {
  for (let i = 0; i < 4; i++) px(c, x - 24 - i * 2, y - 4 + i, 48 + i * 4, 1, i % 2 ? '#b9abdf' : '#efe9ff');
  px(c, x - 21, y - 20, 42, 16, '#3a2f70');
  for (let i = 0; i < 6; i++) { px(c, x - 21 + i * 8, y - 20, 3, 16, '#efe9ff'); px(c, x - 19 + i * 8, y - 20, 1, 16, '#b9abdf'); }
  px(c, x - 3, y - 14, 6, 10, '#f2b33d'); px(c, x - 1, y - 12, 2, 8, '#fff3c4');
  for (let i = 0; i < 9; i++) px(c, x - 4 - i * 2.6, y - 29 + i, 8 + Math.round(i * 5.2), 1, i === 8 ? '#b9abdf' : '#f6f2ff');
  px(c, x - 1, y - 33, 2, 4, '#f2b33d');
}
function lantern(c: Ctx, x: number, y: number) { px(c, x, y - 7, 1, 7, '#4a3f7a'); px(c, x - 1, y - 9, 3, 3, '#f2b33d'); px(c, x, y - 8, 1, 1, '#fff3c4'); }

type Draw = (c: Ctx, x: number, y: number) => void;
/** Small things scattered over each biome, with how often they appear. */
const SCATTER: Record<ZoneId, [number, Draw][]> = {
  init: [[0.2, (c, x, y) => peak(c, x, y, 14 + Math.floor(noise(x, y) * 14))], [0.34, (c, x, y) => pine(c, x, y, '#2f6b66', '#4a8f86', true)], [0.4, (c, x, y) => rock(c, x, y, '#b4bfd4', '#8792ae')]],
  stage: [[0.2, (c, x, y) => tuft(c, x, y, '#4e9a48')], [0.32, (c, x, y) => flower(c, x, y, noise(x, y, 2) > 0.5 ? '#ff8066' : '#fdf6e3')], [0.4, tree], [0.44, (c, x, y) => rock(c, x, y, '#c3c9b8', '#939c8c')]],
  forge: [[0.16, (c, x, y) => lava(c, x, y, 3 + Math.floor(noise(x, y) * 3))], [0.42, (c, x, y) => rock(c, x, y, '#7c626a', '#3a2934')], [0.5, (c, x, y) => pine(c, x, y, '#241a26', '#3a2934')]],
  branch: [[0.42, (c, x, y) => pine(c, x, y, '#1f5a3c', '#2f7a50')], [0.72, tree], [0.8, (c, x, y) => tuft(c, x, y, '#2c7048')]],
  merge: [[0.1, (c, x, y) => flag(c, x, y, '#d94a4a', '#a83440')], [0.2, (c, x, y) => flag(c, x, y, '#5a7be6', '#3f59b5')], [0.28, ruin], [0.4, (c, x, y) => rock(c, x, y, '#d8c39a', '#8d7450')], [0.52, (c, x, y) => tuft(c, x, y, '#8a7040')]],
  rebase: [[0.14, (c, x, y) => column(c, x, y, 7 + Math.floor(noise(x, y) * 8))], [0.24, lantern], [0.36, (c, x, y) => tuft(c, x, y, '#9d8be0')], [0.44, (c, x, y) => rock(c, x, y, '#a99ad8', '#4a3d80')]],
};
/** Set pieces near each stop, offset from it. */
const LANDMARKS: Record<ZoneId, [number, number, Draw][]> = {
  init: [[-36, -14, (c, x, y) => peak(c, x, y, 34)], [-54, 0, (c, x, y) => peak(c, x, y, 26)], [34, 12, (c, x, y) => house(c, x, y, '#b5533c')], [48, 20, (c, x, y) => house(c, x, y, '#4f77b5')]],
  stage: [[-38, -8, windmill], [36, 14, (c, x, y) => house(c, x, y, '#d99b3a')]],
  forge: [[38, 2, volcano], [-34, 14, anvil]],
  branch: [[-32, -6, tree], [-42, 4, tree], [-26, 8, (c, x, y) => pine(c, x, y, '#1f5a3c', '#2f7a50')], [34, -4, tree], [44, 6, tree], [30, 12, (c, x, y) => pine(c, x, y, '#1f5a3c', '#2f7a50')]],
  merge: [[-40, 0, (c, x, y) => tent(c, x, y, '#d94a4a', '#a83440')], [-28, 10, (c, x, y) => flag(c, x, y, '#d94a4a', '#a83440')], [40, 0, (c, x, y) => tent(c, x, y, '#5a7be6', '#3f59b5')], [28, 10, (c, x, y) => flag(c, x, y, '#5a7be6', '#3f59b5')], [0, -34, ruin]],
  rebase: [[0, -26, temple], [-34, 8, column], [36, 8, column]],
};

export interface MapGeometry { w: number; h: number; band: number; stops: { x: number; y: number }[]; roadX: (y: number) => number }

/** Stops are the six zones, then the summit. */
export function mapGeometry(w: number, band = 118): MapGeometry {
  const h = band * ORDER.length + 74;
  const sway = Math.min(w * 0.17, 70);
  const roadX = (y: number) => w / 2 + Math.sin((y / band) * Math.PI - 0.9) * sway;
  const stops = [...ORDER.map((_, i) => band * (i + 0.56)), h - 26].map(y => ({ x: roadX(y), y }));
  return { w, h, band, stops, roadX };
}

/** Paints the island. Regions from `lit` onwards are still covered in fog. */
export function drawMap(c: Ctx, g: MapGeometry, lit: number) {
  const { w, h, band, roadX } = g;
  const img = c.createImageData(w, h);
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const colors = new Map<string, number[]>();
  const col = (hex: string) => colors.get(hex) ?? colors.set(hex, rgb(hex)).get(hex)!;
  const zoneAt = (x: number, y: number) => ORDER[Math.max(0, Math.min(5, Math.floor((y + (smooth(x, y, 13, 3) - 0.5) * 26) / band)))];
  // Narrow screens keep almost all of their width as land.
  const margin = w < 180 ? 3 : w * 0.1;
  const shore = (x: number, y: number) => {
    const side = Math.min(x, w - 1 - x) - margin - (smooth(0, y + (x > w / 2 ? 900 : 0), 34, 5) - 0.35) * (w < 180 ? 9 : w * 0.16) - (smooth(x, y, 9, 6) - 0.5) * 8;
    const ends = Math.min(y - 5, h - 3 - y) - (smooth(x, 0, 21, 8) - 0.4) * 10;
    return Math.min(side, ends * 1.4);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = shore(x, y);
    let hex: string;
    if (s < 0) {
      const ripple = (y + Math.floor(smooth(x, y, 17, 9) * 9)) % 9 === 0 && noise(x >> 2, y, 4) > 0.55;
      hex = s > -2 ? '#bfe6f2' : s > -7 ? '#4d9fd0' : ripple ? '#5aa9d8' : s > -18 ? '#3c86bd' : '#326fa6';
    } else {
      const b = BIOME[zoneAt(x, y)];
      const n = smooth(x, y, 11, 1) * 0.75 + noise(x, y, 2) * 0.25;
      hex = s < 3 ? b.coast : b.ground[n < 0.38 ? 1 : n > 0.66 ? 2 : 0];
      const d = Math.abs(x - roadX(y) - (smooth(x, y, 6, 7) - 0.5) * 2);
      if (y > g.stops[0].y - 4 && y < h - 20) { if (d < 3.4) hex = b.path[0]; else if (d < 4.6) hex = b.path[1]; }
    }
    const [r, gg, bl] = col(hex), i = (y * w + x) * 4;
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = bl; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);

  const things: { x: number; y: number; draw: Draw }[] = [];
  const clearOf = (x: number, y: number, gap: number) => g.stops.every(s => Math.abs(s.x - x) > gap + 12 || Math.abs(s.y - y) > 22);
  g.stops.slice(0, 6).forEach((s, i) => LANDMARKS[ORDER[i]].forEach(([dx, dy, draw]) => {
    const x = Math.round(s.x + dx * (w < 180 ? 0.82 : 1.15)), y = Math.round(s.y + dy);
    if (x > 10 && x < w - 10) things.push({ x, y, draw });
  }));
  for (let gy = 8; gy < h - 6; gy += 11) for (let gx = 4; gx < w; gx += 12) {
    const x = Math.round(gx + noise(gx, gy, 11) * 8), y = Math.round(gy + noise(gx, gy, 12) * 7);
    if (shore(x, y) < 9 || Math.abs(x - roadX(y)) < 13 || !clearOf(x, y, 16)) continue;
    if (things.some(t => Math.abs(t.x - x) < 16 && t.y - y < 30 && t.y - y > -8)) continue;
    const roll = noise(gx, gy, 13);
    const pick = SCATTER[zoneAt(x, y)].find(([p]) => roll < p);
    if (pick) things.push({ x, y, draw: pick[1] });
  }
  things.sort((a, b) => a.y - b.y).forEach(t => t.draw(c, t.x, t.y));

  // Lanterns of light along the road already travelled.
  for (let y = g.stops[0].y; y < g.stops[Math.min(lit - 1, 5)].y; y += 7) px(c, roadX(y) - 1, y, 2, 2, '#fff3c4');

  if (lit < 6) {
    const edge = lit * band;
    const d = c.getImageData(0, 0, w, h);
    for (let y = Math.max(0, edge - 24); y < h; y++) for (let x = 0; x < w; x++) {
      const depth = (y - edge + 12 + (smooth(x, y, 15, 21) - 0.5) * 26) / 16;
      const k = Math.min(1, Math.max(0, depth));
      if (k <= ((x + y * 2) % 4) / 4) continue;
      const i = (y * w + x) * 4;
      const grey = d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
      d.data[i] = 22 + grey * 0.22; d.data[i + 1] = 24 + grey * 0.23; d.data[i + 2] = 56 + grey * 0.34;
    }
    c.putImageData(d, 0, 0);
  }
}

/** A strip of one biome, for page headers. */
export function drawStrip(c: Ctx, zone: ZoneId, w: number, h: number) {
  const b = BIOME[zone];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = smooth(x, y, 11, 1) * 0.75 + noise(x, y, 2) * 0.25;
    px(c, x, y, 1, 1, b.ground[n < 0.38 ? 1 : n > 0.66 ? 2 : 0]);
    const d = Math.abs(y - (h - 13 + Math.sin(x / 26) * 3));
    if (d < 4.6) px(c, x, y, 1, 1, b.path[d < 3.4 ? 0 : 1]);
  }
  const things: { x: number; y: number; draw: Draw }[] = [];
  const cx = Math.round(w * (w < 180 ? 0.72 : 0.76));
  LANDMARKS[zone].forEach(([dx, dy, draw]) => things.push({ x: cx + dx, y: Math.min(h - 22, Math.round(h * 0.62) + Math.round(dy * 0.4)), draw }));
  for (let gy = 10; gy < h; gy += 10) for (let gx = 4; gx < w; gx += 12) {
    const x = Math.round(gx + noise(gx, gy, 11) * 8), y = Math.round(gy + noise(gx, gy, 12) * 5);
    if ((y > h - 23 && y < h - 2) || things.some(t => Math.abs(t.x - x) < 17 && Math.abs(t.y - y) < 26)) continue;
    const roll = noise(gx, gy, 14);
    const pick = SCATTER[zone].find(([p]) => roll < p);
    if (pick) things.push({ x, y, draw: pick[1] });
  }
  things.sort((a, z) => a.y - z.y).forEach(t => t.draw(c, t.x, t.y));
}
