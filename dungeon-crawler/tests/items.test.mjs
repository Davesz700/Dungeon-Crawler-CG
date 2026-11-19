import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { ItemsManager } from "../src/items/ItemsManager.ts";

function openMap(size = 10, cellSize = 2) {
  return {
    width: size,
    height: size,
    cellSize,
    exitRadius: cellSize * 0.4,
    isWalkable: (x, z) => x >= 0 && x < size && z >= 0 && z < size,
    canOccupy: () => true,
    sweepSphere: () => null,
    getSpawnPoint: () => new Vector3(cellSize / 2, 0, cellSize / 2),
    getExitPoint: () => new Vector3((size - 0.5) * cellSize, 0, (size - 0.5) * cellSize),
  };
}

function setup(map = openMap(), options = {}) {
  const scene = new Group();
  const events = new EventBus();
  const collectorPosition = new Vector3(-100, 0, -100);
  const collected = [];
  const manager = new ItemsManager({
    scene,
    events,
    collector: {
      collect: (item) => {
        collected.push(item);
        return true;
      },
    },
    getCollectorPosition: () => collectorPosition,
    ...options,
  });
  events.on("item:collected", (payload) => collected.push(payload));
  manager.initialize();
  return { scene, events, manager, collectorPosition, collected, map };
}

function itemsRoot(scene) {
  return scene.getObjectByName("items");
}

test("poções nascem em células caminháveis, longe do spawn e da saída", () => {
  const { scene, manager, map } = setup();
  manager.populate(map, 1);
  const root = itemsRoot(scene);
  assert.equal(root.children.length, 1);
  for (const potion of root.children) {
    const x = Math.floor(potion.position.x / map.cellSize);
    const z = Math.floor(potion.position.z / map.cellSize);
    assert.ok(map.isWalkable(x, z));
    assert.ok(Math.max(Math.abs(x - 0), Math.abs(z - 0)) > 2);
    assert.ok(Math.max(Math.abs(x - 9), Math.abs(z - 9)) > 1);
  }
  manager.dispose();
});

test("posições são determinísticas para o mesmo andar", () => {
  const first = setup();
  first.manager.populate(first.map, 3);
  const firstPositions = itemsRoot(first.scene).children.map((item) => item.position.clone());

  const second = setup();
  second.manager.populate(second.map, 3);
  const secondPositions = itemsRoot(second.scene).children.map((item) => item.position.clone());

  assert.equal(firstPositions.length, secondPositions.length);
  for (let i = 0; i < firstPositions.length; i++) {
    assert.ok(firstPositions[i].distanceTo(secondPositions[i]) < 1e-9);
  }
  first.manager.dispose();
  second.manager.dispose();
});

test("seed injetada muda os itens no mesmo mapa e pode ser reproduzida", () => {
  let seed = 42;
  const { manager, map, scene } = setup(openMap(), { seedForFloor: () => seed });
  const snapshot = () => {
    manager.populate(map, 2);
    return itemsRoot(scene).children.map((item) => item.position.toArray());
  };
  const first = snapshot();
  assert.deepEqual(snapshot(), first);
  seed = 99;
  assert.notDeepEqual(snapshot(), first);
  seed = 42;
  assert.deepEqual(snapshot(), first);
  manager.dispose();
});

test("a quantidade de poções cresce com o andar e respeita o limite", () => {
  const { manager, map, scene } = setup();
  manager.populate(map, 1);
  assert.equal(itemsRoot(scene).children.length, 1);
  manager.populate(map, 2);
  assert.equal(itemsRoot(scene).children.length, 2);
  manager.populate(map, 20);
  assert.equal(itemsRoot(scene).children.length, 6);
  manager.dispose();
});

test("coletar remove a poção, emite evento e permite coletar a seguinte", () => {
  const { manager, map, scene, collectorPosition, collected } = setup();
  manager.populate(map, 2);
  const root = itemsRoot(scene);
  assert.equal(root.children.length, 2);

  collectorPosition.copy(root.children[0].position);
  manager.update(0.016);
  assert.equal(root.children.length, 1);
  assert.equal(collected.filter((entry) => entry.itemId).length, 1);
  assert.ok(collected.some((entry) => entry.type === "potion" && entry.name === "Poção de cura"));

  collectorPosition.copy(root.children[0].position);
  manager.update(0.016);
  assert.equal(root.children.length, 0);
  manager.dispose();
});

test("coletor que recusa mantém a poção no chão", () => {
  const scene = new Group();
  const collectorPosition = new Vector3(-100, 0, -100);
  const manager = new ItemsManager({
    scene,
    events: new EventBus(),
    collector: { collect: () => false },
    getCollectorPosition: () => collectorPosition,
  });
  manager.initialize();
  const map = openMap();
  manager.populate(map, 1);
  const potion = itemsRoot(scene).children[0];
  collectorPosition.copy(potion.position);
  manager.update(0.016);
  assert.equal(itemsRoot(scene).children.length, 1);
  manager.dispose();
});

test("reset limpa o chão e dispose remove o grupo", () => {
  const { manager, map, scene } = setup();
  manager.populate(map, 2);
  assert.equal(itemsRoot(scene).children.length, 2);
  manager.reset();
  assert.equal(itemsRoot(scene).children.length, 0);
  manager.dispose();
  assert.equal(itemsRoot(scene), undefined);
});
