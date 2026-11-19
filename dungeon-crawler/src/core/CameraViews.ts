import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { OVERVIEW_LAYER, type CameraMode } from "../contracts/presentation.ts";
import type { WorldMap } from "../contracts/world";

/** Duas vistas em perspectiva, renderizadas pelo mesmo renderer e loop do Core. */
export class CameraViews {
  readonly overview = new PerspectiveCamera(50, 1, 0.1, 200);
  private readonly firstPerson: PerspectiveCamera;
  private currentMode: CameraMode = "first-person";
  private readonly center = new Vector3(10, 1.25, 10);
  private radius = Math.hypot(20, 2.5, 20) / 2;

  constructor(firstPerson: PerspectiveCamera) {
    this.firstPerson = firstPerson;
    this.overview.name = "overview-camera";
    this.overview.layers.enable(OVERVIEW_LAYER);
    this.fitOverview();
  }

  get mode(): CameraMode { return this.currentMode; }
  get active(): PerspectiveCamera {
    return this.currentMode === "overview" ? this.overview : this.firstPerson;
  }

  setMode(mode: CameraMode): void { this.currentMode = mode; }

  frameMap(map: WorldMap): void {
    const width = map.width * map.cellSize;
    const depth = map.height * map.cellSize;
    this.center.set(width / 2, 1.25, depth / 2);
    this.radius = Math.hypot(width, 2.5, depth) / 2;
    this.fitOverview();
  }

  resize(width: number, height: number): void {
    const aspect = Math.max(1, width) / Math.max(1, height);
    for (const camera of [this.firstPerson, this.overview]) {
      camera.aspect = aspect;
      // Define a matriz de projeção perspectiva após alteração da proporção.
      camera.updateProjectionMatrix();
    }
    this.fitOverview();
  }

  private fitOverview(): void {
    // Enquadra a esfera que contém a sala, inclusive em janelas estreitas.
    const halfVertical = MathUtils.degToRad(this.overview.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * this.overview.aspect);
    const distance = this.radius / Math.sin(Math.min(halfVertical, halfHorizontal)) * 1.08;
    this.overview.position.copy(new Vector3(0.8, 1.5, 1).normalize().multiplyScalar(distance).add(this.center));
    this.overview.lookAt(this.center);
    this.overview.far = Math.max(200, distance + this.radius * 2);
    this.overview.updateProjectionMatrix();
  }
}
