/**
 * Gera as texturas dos inimigos em public/textures/enemies/ (PNG 256×256).
 * Uso (na pasta dungeon-crawler):  node scripts/textures/generate-enemy-textures.mjs
 *
 * Todas são procedurais e determinísticas, com ruído periódico: a borda direita
 * continua na esquerda e a de cima na de baixo, então repetem sem emenda (RepeatWrapping).
 * Não dependem de bibliotecas externas nem de imagens de terceiros.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { encodePng } from "./png.mjs";

const SIZE = 256;
const OUT = new URL("../../public/textures/enemies/", import.meta.url);

// ---------- Ruído periódico ----------
function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smoothstep = (a, b, t) => smooth(clamp01((t - a) / (b - a)));

/** Ruído de valor com período inteiro `period` sobre u, v ∈ [0, 1). */
function valueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const corner = (dx, dy) => hash(mod(ix + dx, period), mod(iy + dy, period), seed);
  return lerp(lerp(corner(0, 0), corner(1, 0), fx), lerp(corner(0, 1), corner(1, 1), fx), fy);
}

function fbm(u, v, period, octaves, seed) {
  let sum = 0;
  let amplitude = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(u, v, period << o, seed + o * 31) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
  }
  return sum / total;
}

/** Worley periódico: distâncias ao 1º e 2º ponto mais próximo (em unidades de célula). */
function worley(u, v, cells, seed) {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = Infinity;
  let f2 = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + hash(mod(cx, cells), mod(cy, cells), seed);
      const py = cy + hash(mod(cx, cells), mod(cy, cells), seed + 7);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
  }
  return [f1, f2];
}

const mix = (a, b, t) => a.map((c, i) => lerp(c, b[i], t));

// ---------- Texturas ----------

/** Pele de zumbi: verde doentio manchado, hematomas arroxeados, veias e poros escuros. */
function zombieSkin(u, v) {
  const tone = fbm(u, v, 4, 5, 1);
  const bruise = smoothstep(0.62, 0.78, fbm(u, v, 3, 3, 7));
  const vein = Math.pow(1 - Math.abs(2 * fbm(u, v, 5, 4, 13) - 1), 14);
  const [spot] = worley(u, v, 30, 3);
  const pore = valueNoise(u, v, 64, 29) > 0.55 ? 1 - smoothstep(0.03, 0.09, spot) : 0;
  let color = mix([176, 196, 132], [118, 142, 92], smoothstep(0.3, 0.75, tone));
  color = mix(color, [128, 104, 122], bruise * 0.5);
  color = mix(color, [74, 58, 70], vein * 0.55);
  color = mix(color, [70, 82, 52], pore * 0.35);
  return color;
}

/** Tecido sujo: trama de fios (claro/escuro alternados) com manchas; tingido pelo material. */
function cloth(u, v) {
  const threads = 48;
  const over = (Math.floor(u * threads) + Math.floor(v * threads)) % 2 === 0;
  const across = over ? u : v;
  const thread = 0.5 + 0.5 * Math.cos(((across * threads) % 1) * Math.PI * 2);
  const fiber = valueNoise(u, v, 128, 41) * 0.12;
  const stain = smoothstep(0.5, 0.8, fbm(u, v, 4, 4, 21));
  const grime = smoothstep(0.6, 0.9, fbm(u, v, 8, 3, 57));
  const value = (0.86 + 0.1 * thread - fiber) * (1 - 0.32 * stain) * (1 - 0.2 * grime);
  return mix([value * 238, value * 232, value * 222], [92, 70, 52], stain * 0.25);
}

/** Gel do slime: células como membranas, bolhas claras e variação de densidade. */
function slimeGel(u, v) {
  const [f1, f2] = worley(u, v, 7, 5);
  const membrane = 1 - smoothstep(0.02, 0.14, f2 - f1);
  const density = fbm(u, v, 4, 4, 17);
  const [bubble] = worley(u, v, 16, 11);
  let color = mix([128, 236, 146], [62, 178, 92], smoothstep(0.35, 0.7, density));
  color = mix(color, [196, 255, 208], membrane * 0.7);
  const visible = valueNoise(u, v, 16, 23) > 0.6 ? 1 : 0;
  color = mix(color, [236, 255, 240], (1 - smoothstep(0.06, 0.12, bubble)) * 0.5 * visible);
  return color;
}

/**
 * Padrão de inspeção UV: xadrez 8×8 em que vermelho cresce com U e verde com V.
 * A origem (U=0, V=0) é marcada em branco e a borda U=1 em amarelo para mostrar a orientação.
 */
function uvChecker(u, v) {
  const cells = 8;
  const light = (Math.floor(u * cells) + Math.floor(v * cells)) % 2 === 0;
  const fu = (u * cells) % 1;
  const fv = (v * cells) % 1;
  if (fu < 0.04 || fv < 0.04) return [255, 255, 255];
  if (u < 1 / cells && v < 1 / cells) return [255, 255, 255];
  if (u > 1 - 1 / cells && v < 1 / cells) return [255, 220, 40];
  const k = light ? 1 : 0.55;
  return [u * 255 * k, v * 255 * k, 150 * k];
}

async function render(name, shader) {
  const pixels = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // A imagem é lida com flipY: a primeira linha do PNG corresponde a V = 1.
      const color = shader((x + 0.5) / SIZE, 1 - (y + 0.5) / SIZE);
      const i = (y * SIZE + x) * 4;
      pixels[i] = color[0];
      pixels[i + 1] = color[1];
      pixels[i + 2] = color[2];
      pixels[i + 3] = 255;
    }
  }
  await writeFile(new URL(name, OUT), encodePng(SIZE, SIZE, pixels));
  console.log(`textures/enemies/${name}`);
}

await mkdir(OUT, { recursive: true });
await render("zombie-skin.png", zombieSkin);
await render("zombie-cloth.png", cloth);
await render("slime-gel.png", slimeGel);
await render("uv-checker.png", uvChecker);
