/** Texturas próprias, periódicas e reproduzíveis; sem imagens externas ou dependências. */
import { mkdir, writeFile } from "node:fs/promises";
import { encodePng } from "./png.mjs";

const SIZE = 512;
const out = new URL("../../public/textures/world/", import.meta.url);
const mod = (x, n) => ((x % n) + n) % n;
const fract = (x) => x - Math.floor(x);
const clamp = (x) => Math.max(0, Math.min(1, x));
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function hash(x, y, seed) {
  let h = Math.imul(x + seed * 31, 374761393) ^ Math.imul(y + seed, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  const smooth = (f) => f * f * (3 - 2 * f);
  const fx = smooth(fract(x)), fy = smooth(fract(y));
  const at = (dx, dy) => hash(mod(ix + dx, cells), mod(iy + dy, cells), seed);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) +
    (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

function floorStone(u, v) {
  const x = u * 2, y = v * 2;
  const edge = Math.min(fract(x), 1 - fract(x), fract(y), 1 - fract(y));
  const bevel = clamp((edge - 0.008) / 0.035);
  const variation = hash(Math.floor(x), Math.floor(y), 17);
  const detail = noise(u, v, 32, 3) * 0.65 + noise(u, v, 128, 9) * 0.35;
  const stone = blend([92, 101, 93], [157, 161, 143], variation * 0.4 + detail * 0.6);
  return { color: blend([38, 43, 39], stone, bevel), height: 0.16 + bevel * (0.56 + detail * 0.16) };
}
function wallStone(u, v) {
  const row = Math.floor(v * 4);
  const x = u * 2 + (row % 2) * 0.5;
  const edgeX = Math.min(fract(x), 1 - fract(x));
  const edgeY = Math.min(fract(v * 4), 1 - fract(v * 4));
  const bevel = clamp(Math.min((edgeX - 0.012) / 0.05, (edgeY - 0.025) / 0.09));
  const variation = hash(mod(Math.floor(x), 2), row, 37);
  const detail = noise(u, v, 16, 5) * 0.7 + noise(u, v, 128, 11) * 0.3;
  const stone = blend([83, 89, 94], [151, 155, 155], variation * 0.4 + detail * 0.6);
  return { color: blend([36, 39, 42], stone, bevel), height: 0.12 + bevel * (0.58 + detail * 0.17) };
}
function wood(u, v) {
  const board = Math.floor(u * 4);
  const across = fract(u * 4);
  const edge = Math.min(across, 1 - across);
  const bevel = clamp((edge - 0.008) / 0.025);
  const warp = noise(u, v, 8, 13);
  const grain = 0.5 + 0.5 * Math.sin((u * 72 + warp * 1.6) * Math.PI * 2);
  const knotV = 0.25 + hash(board, 0, 19) * 0.5;
  const knotDistance = Math.hypot((across - 0.5) * 2.5, (mod(v - knotV + 0.5, 1) - 0.5) * 7);
  const knot = Math.exp(-knotDistance * knotDistance * 3);
  const rings = (0.5 + 0.5 * Math.sin(knotDistance * 28)) * knot;
  const shade = clamp(0.3 + grain * 0.3 + hash(board, 0, 23) * 0.22 - rings * 0.35);
  const color = blend([81, 46, 23], [179, 128, 67], shade);
  return { color: blend([35, 25, 18], color, bevel), height: 0.13 + bevel * (0.6 + grain * 0.12 - rings * 0.16) };
}

await mkdir(out, { recursive: true });
for (const [name, shader] of [["floor-stone", floorStone], ["wall-stone", wallStone], ["crate-wood", wood]]) {
  const color = new Uint8ClampedArray(SIZE * SIZE * 4);
  const height = new Uint8ClampedArray(color.length);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const sample = shader((x + 0.5) / SIZE, 1 - (y + 0.5) / SIZE);
    const i = (y * SIZE + x) * 4;
    color.set([...sample.color, 255], i);
    const h = Math.round(sample.height * 255);
    height.set([h, h, h, 255], i);
  }
  await writeFile(new URL(`${name}.png`, out), encodePng(SIZE, SIZE, color));
  await writeFile(new URL(`${name}-height.png`, out), encodePng(SIZE, SIZE, height));
  console.log(`textures/world/${name}.png + mapa de altura`);
}
