/**
 * Exporta o desenho das coordenadas UV das primitivas dos inimigos (para o relatório).
 * Uso (na pasta dungeon-crawler):  node scripts/textures/export-uv-layouts.mjs [pasta de saída]
 * Padrão: ../docs/entrega-04/uv/ (pasta local, ignorada pelo Git).
 *
 * Cada imagem mostra, lado a lado, as UVs padrão do Three.js (normalizadas em [0, 1]
 * por face) e as UVs em escala de mundo aplicadas por applyWorldUVs. Linhas verdes são
 * as arestas dos triângulos; linhas cinza marcam cada repetição inteira da textura.
 * Grupos de faces aparecem lado a lado na mesma escala: à esquerda, todas as faces têm o
 * mesmo tamanho (textura esticada); à direita, o tamanho segue as dimensões reais.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BoxGeometry, CylinderGeometry, PlaneGeometry, SphereGeometry } from "three";
import { applyWorldUVs } from "../../src/entities/models/uvMapping.ts";
import { applyPlanarWorldUVs } from "../../src/world/worldUVs.ts";
import { encodePng } from "./png.mjs";

const PANEL = 360;
const MARGIN = 20;
const out = resolve(process.argv[2] ?? fileURLToPath(new URL("../../../docs/entrega-04/uv/", import.meta.url)));

/** Peças reais dos modelos, com as repetições por unidade usadas em cada material. */
const PIECES = [
  { name: "zumbi-torso-box", repeats: 2, make: () => new BoxGeometry(0.48, 0.5, 0.27) },
  { name: "zumbi-coxa-box", repeats: 3, make: () => new BoxGeometry(0.22, 0.45, 0.24) },
  { name: "zumbi-braco-cylinder", repeats: 2, make: () => new CylinderGeometry(0.065, 0.06, 0.32, 10) },
  { name: "slime-corpo-sphere", repeats: 1.5, make: () => new SphereGeometry(0.45, 32, 24) },
  { name: "cenario-piso-plane", repeats: 0.5, make: () => new PlaneGeometry(20, 20), world: true },
  { name: "cenario-parede-box", repeats: 0.5, make: () => new BoxGeometry(2, 2.5, 2), world: true },
  { name: "cenario-caixote-box", repeats: 1, make: () => new BoxGeometry(1.6, 0.9, 1.6), world: true },
];

function canvas(width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const plot = (x, y, [r, g, b]) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b;
  };
  const line = (x0, y0, x1, y1, color) => {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let s = 0; s <= steps; s++) plot(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, color);
  };
  return { pixels, line };
}

/**
 * Desenha as UVs num painel. Cada grupo de faces (6 na caixa; lateral e tampas no cilindro)
 * fica lado a lado, todos na mesma escala, para comparar o tamanho real de cada face.
 */
function drawPanel(draw, offsetX, geometry) {
  const uv = geometry.getAttribute("uv");
  const index = geometry.getIndex();
  const vertex = (k) => (index ? index.getX(k) : k);
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: index ? index.count : uv.count }];
  const GAP = 0.15;
  let cursor = 0;
  const layout = groups.map((group) => {
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (let k = group.start; k < group.start + group.count; k++) {
      const i = vertex(k);
      minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i));
      minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i));
    }
    const box = { group, minU, minV, maxU, maxV, x: cursor };
    cursor += maxU - minU + GAP;
    return box;
  });
  const totalU = cursor - GAP;
  const totalV = Math.max(...layout.map((b) => b.maxV - b.minV));
  const scale = (PANEL - 2 * MARGIN) / Math.max(totalU, totalV);
  for (const box of layout) {
    const px = (u) => offsetX + MARGIN + (box.x + u - box.minU) * scale;
    const py = (v) => PANEL - MARGIN - (v - box.minV) * scale; // V cresce para cima
    // Grade nas repetições inteiras da textura (onde a imagem recomeça).
    for (let u = Math.ceil(box.minU); u <= box.maxU; u++) draw.line(px(u), py(box.minV), px(u), py(box.maxV), [190, 190, 190]);
    for (let v = Math.ceil(box.minV); v <= box.maxV; v++) draw.line(px(box.minU), py(v), px(box.maxU), py(v), [190, 190, 190]);
    for (let t = box.group.start; t < box.group.start + box.group.count; t += 3) {
      const [a, b, c] = [vertex(t), vertex(t + 1), vertex(t + 2)];
      for (const [i, j] of [[a, b], [b, c], [c, a]]) {
        draw.line(px(uv.getX(i)), py(uv.getY(i)), px(uv.getX(j)), py(uv.getY(j)), [30, 140, 70]);
      }
    }
  }
}

await mkdir(out, { recursive: true });
const coordinates = {};
for (const piece of PIECES) {
  const width = PANEL * 2;
  const draw = canvas(width, PANEL);
  drawPanel(draw, 0, piece.make());
  const mapped = (piece.world ? applyPlanarWorldUVs : applyWorldUVs)(piece.make(), piece.repeats);
  drawPanel(draw, PANEL, mapped);
  const position = mapped.getAttribute("position");
  const uv = mapped.getAttribute("uv");
  coordinates[piece.name] = {
    repeatsPerUnit: piece.repeats,
    vertices: Array.from({ length: uv.count }, (_, i) => ({
      position: [position.getX(i), position.getY(i), position.getZ(i)],
      uv: [uv.getX(i), uv.getY(i)],
    })),
  };
  for (let y = 0; y < PANEL; y++) draw.line(PANEL, y, PANEL, y, [0, 0, 0]);
  await writeFile(resolve(out, `${piece.name}.png`), encodePng(width, PANEL, draw.pixels));
  console.log(`${piece.name}.png`);
}
await writeFile(resolve(out, "coordenadas-uv.json"), JSON.stringify(coordinates, null, 2));
