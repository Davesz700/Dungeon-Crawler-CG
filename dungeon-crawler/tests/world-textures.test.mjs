import assert from "node:assert/strict";
import test from "node:test";
import { BoxGeometry, NoColorSpace, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Texture } from "three";
import { DungeonWorld } from "../src/world/DungeonWorld.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";
import { WorldTextureLibrary } from "../src/world/WorldTextures.ts";
import { applyPlanarWorldUVs } from "../src/world/worldUVs.ts";

const FAST_CONFIG = { populationSize: 8, generations: 4, stagnationLimit: 2 };

test("UVs de piso/caixote preservam densidade por unidade em superfícies retangulares", () => {
  for (const geometry of [new PlaneGeometry(20, 20), new BoxGeometry(1.6, 0.9, 1.6)]) {
    applyPlanarWorldUVs(geometry, 0.5);
    const p = geometry.getAttribute("position"), uv = geometry.getAttribute("uv");
    const indices = geometry.getIndex();
    for (let i = 0; i < indices.count; i += 3) {
      const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const length = Math.hypot(p.getX(from) - p.getX(to), p.getY(from) - p.getY(to), p.getZ(from) - p.getZ(to));
        const uvLength = Math.hypot(uv.getX(from) - uv.getX(to), uv.getY(from) - uv.getY(to));
        assert.ok(Math.abs(uvLength - length * 0.5) < 1e-6);
      }
    }
    geometry.dispose();
  }
});

test("cenário compartilha texturas, mantém recursos entre andares e descarta no fim", () => {
  const loaded = [];
  const world = new FixedWorld({ load: (url) => {
    const texture = new Texture();
    loaded.push({ url, texture });
    return texture;
  } });
  world.initialize();
  const floor = world.getRoot().getObjectByName("dungeon-floor");
  const crate = world.getRoot().getObjectByName("crate-4-4");
  const wall = world.getRoot().getObjectByName("wall-0-0");
  assert.equal(new Set([floor.material.map, crate.material.map, wall.material.map]).size, 3);
  assert.equal(loaded.length, 6);
  assert.equal(floor.material.map.colorSpace, SRGBColorSpace);
  assert.equal(floor.material.bumpMap.colorSpace, NoColorSpace);
  assert.equal(floor.material.map.wrapS, RepeatWrapping);
  assert.equal(crate.material.map, world.getRoot().getObjectByName("crate-4-1").material.map);
  let disposed = 0;
  for (const { texture } of loaded) texture.addEventListener("dispose", () => { disposed++; });
  world.generate();
  assert.equal(disposed, 0);
  assert.equal(loaded.length, 6);
  assert.equal(world.getRoot().getObjectByName("dungeon-floor").material.map, floor.material.map);
  world.dispose();
  world.dispose();
  assert.equal(disposed, 6);
});

test("modo UV usa um checker compartilhado sem relevo; Node pode trabalhar sem DOM", () => {
  const checker = new WorldTextureLibrary({ uvChecker: true, load: () => new Texture() });
  assert.equal(checker.color("floor"), checker.color("wood"));
  assert.equal(checker.height("wall"), null);
  checker.dispose();
  const headless = new WorldTextureLibrary({ load: null });
  assert.equal(headless.color("floor"), null);
  headless.dispose();
});

test("World procedural reutiliza texturas entre andares e as descarta no dispose", () => {
  const loaded = [];
  const world = new DungeonWorld({ ...FAST_CONFIG, load: (url) => {
    const texture = new Texture();
    loaded.push({ url, texture });
    return texture;
  } });
  world.generate(123);
  const floor = world.getRoot().getObjectByName("floor");
  const walls = world.getRoot().getObjectByName("walls");
  assert.ok(floor?.material.map);
  assert.ok(floor.material.bumpMap);
  assert.ok(walls?.material.map);
  assert.ok(walls.material.bumpMap);
  const maps = [floor.material.map, floor.material.bumpMap, walls.material.map, walls.material.bumpMap];
  assert.equal(new Set(maps).size, 4);
  assert.equal(loaded.length, 4);
  assert.ok(loaded.every(({ url }) => url.includes("/textures/world/")));
  assert.equal(floor.material.map.colorSpace, SRGBColorSpace);
  assert.equal(floor.material.bumpMap.colorSpace, NoColorSpace);
  assert.equal(floor.material.map.wrapS, RepeatWrapping);

  let disposed = 0;
  for (const { texture } of loaded) texture.addEventListener("dispose", () => { disposed++; });
  world.generate(124);
  assert.equal(disposed, 0);
  assert.equal(loaded.length, 4);
  assert.equal(world.getRoot().getObjectByName("floor").material.map, floor.material.map);
  world.dispose();
  world.dispose();
  assert.equal(disposed, 4);
});
