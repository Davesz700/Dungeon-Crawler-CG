import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry,
  SRGBColorSpace, Texture, NoColorSpace,
} from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { EnemyTextureLibrary } from "../src/entities/models/EnemyTextures.ts";
import { applyWorldUVs } from "../src/entities/models/uvMapping.ts";
import { Slime } from "../src/entities/Slime.ts";
import { Zombie } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

/** Carregador falso: registra URLs e devolve Texture sem imagem (Node não tem DOM). */
function fakeLoader() {
  const urls = [];
  const disposed = [];
  const load = (url) => {
    urls.push(url);
    const texture = new Texture();
    texture.addEventListener("dispose", () => disposed.push(url));
    return texture;
  };
  return { load, urls, disposed };
}

function texturedMeshes(root) {
  const meshes = [];
  root.traverse((object) => {
    if (object instanceof Mesh && object.material.map) meshes.push(object);
  });
  return meshes;
}

test("as imagens de textura existem e são PNG", async () => {
  for (const name of ["zombie-skin", "zombie-cloth", "slime-gel", "uv-checker"]) {
    const bytes = await readFile(new URL(`../public/textures/enemies/${name}.png`, import.meta.url));
    assert.deepEqual([...bytes.subarray(1, 4)], [0x50, 0x4e, 0x47], name);
    assert.equal(bytes.readUInt32BE(16), 256, `${name}: largura`);
  }
});

test("UV em escala de mundo: mesma densidade de texels em faces de proporções diferentes", () => {
  const box = applyWorldUVs(new BoxGeometry(0.1, 0.4, 0.2), 2);
  const uv = box.getAttribute("uv");
  const normal = box.getAttribute("normal");
  const extent = (axis) => {
    const values = [];
    for (let i = 0; i < uv.count; i++) if (Math.abs(normal.getZ(i)) === 1) values.push(axis === "u" ? uv.getX(i) : uv.getY(i));
    return Math.max(...values) - Math.min(...values);
  };
  // Face +Z/−Z: largura 0,1 e altura 0,4 → 0,2 e 0,8 repetições (proporção preservada).
  assert.ok(Math.abs(extent("u") - 0.2) < 1e-6);
  assert.ok(Math.abs(extent("v") - 0.8) < 1e-6);

  const cylinder = applyWorldUVs(new CylinderGeometry(0.1, 0.1, 0.5, 10), 2);
  const cuv = cylinder.getAttribute("uv");
  // Lateral: U cobre a circunferência (2π·0,1·2) e V a altura (0,5·2).
  const sideCount = 11 * 2;
  let maxU = 0;
  let maxV = 0;
  for (let i = 0; i < sideCount; i++) { maxU = Math.max(maxU, cuv.getX(i)); maxV = Math.max(maxV, cuv.getY(i)); }
  assert.ok(Math.abs(maxU - 2 * Math.PI * 0.1 * 2) < 1e-6);
  assert.ok(Math.abs(maxV - 1) < 1e-6);

  const sphere = applyWorldUVs(new SphereGeometry(0.5, 8, 6), 1);
  let sphereU = 0;
  const suv = sphere.getAttribute("uv");
  // Só o equador: nos polos o Three.js desloca U em meio segmento.
  const spos = sphere.getAttribute("position");
  for (let i = 0; i < suv.count; i++) if (Math.abs(spos.getY(i)) < 1e-6) sphereU = Math.max(sphereU, suv.getX(i));
  assert.ok(Math.abs(sphereU - Math.PI) < 1e-6, "equador = 2π·r");
});

test("biblioteca carrega cada imagem uma vez, configura repetição/espaço de cor e libera no dispose", () => {
  const loader = fakeLoader();
  const library = new EnemyTextureLibrary({ load: loader.load });
  const skin = library.color("zombieSkin");
  assert.equal(library.color("zombieSkin"), skin);
  assert.equal(skin.colorSpace, SRGBColorSpace);
  assert.equal(skin.wrapS, RepeatWrapping);
  assert.equal(skin.wrapT, RepeatWrapping);
  assert.equal(library.bump("zombieSkin").colorSpace, NoColorSpace);
  assert.ok(loader.urls.every((url) => url.endsWith("textures/enemies/zombie-skin.png")));
  library.dispose();
  assert.equal(loader.disposed.length, 2);
  assert.equal(library.loadedCount, 0);
});

test("sem DOM ou carregador, os modelos mantêm cores sólidas", () => {
  const library = new EnemyTextureLibrary({ load: null });
  const zombie = new Zombie("z", library);
  assert.equal(texturedMeshes(zombie.object3D).length, 0);
  zombie.dispose();
});

test("zumbi e slime recebem três texturas diferentes, compartilhadas entre instâncias", () => {
  const loader = fakeLoader();
  const library = new EnemyTextureLibrary({ load: loader.load });
  const zombies = [new Zombie("z1", library), new Zombie("z2", library)];
  const slime = new Slime("s1", library);
  const maps = new Set();
  for (const enemy of [...zombies, slime]) {
    for (const mesh of texturedMeshes(enemy.object3D)) maps.add(mesh.material.map.name);
  }
  assert.deepEqual([...maps].sort(), ["slime-gel.png", "zombie-cloth.png", "zombie-skin.png"]);
  const [a, b] = zombies.map((z) => texturedMeshes(z.object3D)[0].material);
  assert.notEqual(a, b, "materiais por instância (flash de dano)");
  assert.equal(a.map, b.map, "mesma textura na GPU");
  // Descartar inimigos não libera texturas compartilhadas.
  for (const enemy of [...zombies, slime]) enemy.dispose();
  assert.equal(loader.disposed.length, 0);
  library.dispose();
  assert.ok(loader.disposed.length >= 3);
});

test("modo de inspeção UV usa somente o padrão xadrez, sem relevo", () => {
  const loader = fakeLoader();
  const library = new EnemyTextureLibrary({ load: loader.load, uvChecker: true });
  const zombie = new Zombie("z", library);
  const meshes = texturedMeshes(zombie.object3D);
  assert.ok(meshes.length > 10);
  assert.ok(meshes.every((mesh) => mesh.material.map.name === "uv-checker.png" && !mesh.material.bumpMap));
  zombie.dispose();
  library.dispose();
});

test("EntitiesManager reaproveita texturas entre andares e as libera no dispose", () => {
  const loader = fakeLoader();
  const library = new EnemyTextureLibrary({ load: loader.load });
  const world = new FixedWorld();
  world.initialize();
  const manager = new EntitiesManager(new Group(), new EventBus(), { counts: { zombies: 1, slimes: 1 }, textures: library });
  manager.spawn(world.getMap(), 1);
  const loads = loader.urls.length;
  world.generate();
  manager.spawn(world.getMap(), 2);
  assert.equal(loader.urls.length, loads, "nenhum recarregamento na troca de andar");
  manager.dispose();
  assert.equal(loader.disposed.length, 0, "biblioteca injetada pertence a quem a criou");
  library.dispose();
  world.dispose();
});

test("materiais texturizados continuam com materiais PBR que reagem à luz", () => {
  const library = new EnemyTextureLibrary({ load: fakeLoader().load });
  const zombie = new Zombie("z", library);
  for (const mesh of texturedMeshes(zombie.object3D)) assert.ok(mesh.material instanceof MeshStandardMaterial);
  zombie.dispose();
  library.dispose();
});
