import { BoxGeometry, Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import { RoomFog } from '../src/world/RoomFog.ts';
import { createZombieModel } from '../src/entities/models/createZombieModel.ts';

const result = document.querySelector('#result');
const check = (condition, message) => { if (!condition) throw new Error(message); };
const renderer = new WebGLRenderer();
const target = new WebGLRenderTarget(256, 192);
const fog = new RoomFog([{ id: 1, x: 1, y: 1, w: 4, h: 4 }], 2, 3);
const zombie = createZombieModel();
// Objeto muito visível próximo à borda da sala, mais alto que o zumbi.
const marker = new Mesh(new BoxGeometry(1.5, 2.8, 1.5), new MeshBasicMaterial({ color: '#ff0000' }));
try {
  const shaderErrors = [];
  renderer.debug.onShaderError = (gl, program) => shaderErrors.push(gl.getProgramInfoLog(program));
  renderer.setRenderTarget(target);
  const scene = new Scene(); scene.background = new Color('#18232b');
  zombie.root.position.set(7, 0, 6);
  marker.position.set(9.2, 1.4, 6);
  scene.add(fog.root, zombie.root, marker);
  const camera = new PerspectiveCamera(42, 256 / 192, .1, 100);
  camera.position.set(23, 23, 28); camera.lookAt(6, 2, 6); camera.layers.enable(1);
  const capture = () => {
    renderer.render(scene, camera);
    const pixels = new Uint8Array(256 * 192 * 4);
    renderer.readRenderTargetPixels(target, 0, 0, 256, 192, pixels);
    return pixels;
  };
  const differences = (a, b, threshold) => {
    let count = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > threshold) count++;
    return count;
  };
  const hidden = capture();
  marker.visible = false; zombie.root.visible = false;
  check(differences(hidden, capture(), 3) === 0, 'inimigo/objeto vazam pela fumaça antes da exploração');
  fog.update(new Vector3(0, 0, 0), 18);
  check(differences(hidden, capture(), 8) > 100, 'a fumaça não apresenta movimento visível');
  camera.layers.disable(1);
  const firstPerson = capture(); fog.root.visible = false;
  check(differences(firstPerson, capture(), 0) === 0, 'a névoa interfere na câmera sem a camada elevada');
  camera.layers.enable(1); fog.root.visible = true;
  fog.update(new Vector3(3, 0, 3), 0);
  const exploredEmpty = capture();
  marker.visible = true; zombie.root.visible = true;
  check(differences(exploredEmpty, capture(), 30) > 50, 'objetos continuam encobertos após explorar a sala');
  check(shaderErrors.length === 0, `erro de shader: ${shaderErrors.join('; ')}`);
  result.textContent = 'PASS: fumaça volumétrica animada, ocultação de inimigos/objetos, exploração e isolamento da câmera';
  result.dataset.status = 'passed';
} catch (error) {
  result.textContent = `FAIL: ${error.stack}`;
  result.dataset.status = 'failed';
} finally {
  fog.dispose(); zombie.dispose(); marker.geometry.dispose(); marker.material.dispose(); target.dispose(); renderer.dispose();
}
