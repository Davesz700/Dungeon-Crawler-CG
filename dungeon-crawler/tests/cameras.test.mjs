import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { CameraViews } from "../src/core/CameraViews.ts";

test("vistas alternam sem alterar câmera do Player e enquadram sala após resize", () => {
  const player = new PerspectiveCamera(60, 1, 0.1, 200);
  player.position.set(11, 1.6, 15);
  const views = new CameraViews(player);
  views.frameMap({ width: 10, height: 10, cellSize: 2 });
  assert.equal(views.active, player);
  views.setMode("overview");
  assert.equal(views.active, views.overview);
  assert.ok(views.overview.isPerspectiveCamera);
  for (const [width, height] of [[1280, 720], [360, 800], [600, 300]]) {
    views.resize(width, height);
    assert.equal(player.aspect, width / height);
    assert.equal(views.overview.aspect, width / height);
    views.overview.updateMatrixWorld();
    for (const x of [0, 20]) for (const z of [0, 20]) for (const y of [0, 2.5]) {
      const point = new Vector3(x, y, z).project(views.overview);
      assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1);
    }
  }
  views.setMode("first-person");
  assert.equal(views.active, player);
  assert.deepEqual(player.position.toArray(), [11, 1.6, 15]);
});

test("perspectiva reduz tamanho projetado de objetos iguais mais distantes", () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 200);
  camera.updateMatrixWorld();
  const size = (distance) => {
    const top = new Vector3(0, 0.5, -distance).project(camera);
    const bottom = new Vector3(0, -0.5, -distance).project(camera);
    return top.y - bottom.y;
  };
  assert.ok(Math.abs(size(5) / size(10) - 2) < 1e-10);
});
