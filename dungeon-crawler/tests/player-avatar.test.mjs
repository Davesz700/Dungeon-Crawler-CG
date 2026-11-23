import assert from "node:assert/strict";
import test from "node:test";
import { Box3, Group, Mesh, Vector3 } from "three";
import { PlayerAvatar } from "../src/player/PlayerAvatar.ts";
import { OVERVIEW_LAYER } from "../src/contracts/presentation.ts";

test("ambas as classes ficam no chão e suas malhas aparecem apenas na camada elevada", () => {
  const avatar = new PlayerAvatar();
  for (const playerClass of ["warrior", "mage"]) {
    avatar.build(playerClass);
    const bounds = new Box3().setFromObject(avatar.root);
    assert.ok(Math.abs(bounds.min.y) < 1e-6, "solas no chão");
    assert.ok(bounds.max.y > 1.7 && bounds.max.y < 2.4, "altura coerente com os personagens");
    let meshes = 0;
    avatar.root.traverse(part => {
      if (!(part instanceof Mesh)) return;
      meshes++;
      assert.equal(part.layers.mask, 1 << OVERVIEW_LAYER, "não pode aparecer dentro da câmera em primeira pessoa");
    });
    assert.ok(meshes > 10);
  }
  avatar.dispose();
});

test("troca de classe descarta recursos antigos uma vez e não acumula corpos", () => {
  const avatar = new PlayerAvatar();
  avatar.build("warrior");
  const warrior = avatar.root.children[0];
  const resources = new Set();
  const counts = new Map();
  warrior.traverse(part => {
    if (part instanceof Mesh) {
      resources.add(part.geometry);
      for (const material of [part.material].flat()) resources.add(material);
    }
  });
  for (const resource of resources) resource.addEventListener("dispose", () => counts.set(resource, (counts.get(resource) ?? 0) + 1));
  avatar.build("warrior");
  assert.equal(avatar.root.children[0], warrior, "mesma classe reaproveita o modelo");
  avatar.build("mage");
  assert.equal(avatar.root.children.length, 1);
  assert.equal(warrior.parent, null);
  for (const resource of resources) assert.equal(counts.get(resource), 1);
  assert.ok(avatar.root.getObjectByName("mage-necklace"));
  assert.ok(!avatar.root.getObjectByName("warrior-shield"));
  const scene = new Group();
  scene.add(avatar.root);
  avatar.dispose(); avatar.dispose();
  assert.equal(avatar.root.parent, null);
  assert.equal(avatar.root.children.length, 0);
});

test("posição e orientação seguem o controlador sem modificar a posição recebida", () => {
  const avatar = new PlayerAvatar();
  avatar.build("warrior");
  const position = new Vector3(4, 0, 7);
  avatar.sync(position, Math.PI / 2);
  assert.ok(avatar.root.position.equals(position));
  const forward = new Vector3(0, 0, 1).applyQuaternion(avatar.root.quaternion);
  assert.ok(forward.distanceTo(new Vector3(-1, 0, 0)) < 1e-6);
  avatar.root.position.x++;
  assert.equal(position.x, 4);
  avatar.dispose();
});
