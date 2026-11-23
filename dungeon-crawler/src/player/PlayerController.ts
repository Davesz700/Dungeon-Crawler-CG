import { Euler, Vector3, type Camera } from "three";
import type { InputSource } from "../contracts/input";
import type { WorldCollision } from "../contracts/world";
import { PLAYER_BODY } from "./PlayerClass.ts";

const KEYS = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  sprint: ["ShiftLeft", "ShiftRight"],
} as const;
const LOOK_SENSITIVITY = 0.0022; // radianos por pixel do mouse
const MAX_PITCH = (85 * Math.PI) / 180;

/** Posição, olhar (yaw/pitch) e movimento WASD com colisão contra o cenário. */
export class PlayerController {
  private readonly position = new Vector3();
  private readonly input: InputSource;
  private readonly collision: WorldCollision;
  private yaw = 0;
  private pitch = 0;

  constructor(input: InputSource, collision: WorldCollision) {
    this.input = input;
    this.collision = collision;
  }

  getPosition(): Vector3 {
    return this.position.clone();
  }

  getDirection(): number {
    return this.yaw;
  }

  setPosition(position: Vector3): void {
    this.position.set(position.x, position.y, position.z);
  }

  resetView(): void {
    this.yaw = 0;
    this.pitch = 0;
  }

  look(deltaX: number, deltaY: number): void {
    this.yaw -= deltaX * LOOK_SENSITIVITY;
    this.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, this.pitch - deltaY * LOOK_SENSITIVITY));
  }

  /** Move no plano XZ. Retorna true se houve deslocamento. */
  move(deltaTime: number, multiplier = 1): boolean {
    const intent = this.readIntent();
    if (intent.lengthSq() === 0) return false;
    const sprint = KEYS.sprint.some((code) => this.input.isKeyDown(code));
    const speed = PLAYER_BODY.walkSpeed * Math.min(2.5, multiplier * (sprint ? PLAYER_BODY.sprintMultiplier : 1));
    return this.slide(intent.normalize().multiplyScalar(speed * deltaTime));
  }

  getEyePosition(): Vector3 {
    return new Vector3(this.position.x, this.position.y + PLAYER_BODY.eyeHeight, this.position.z);
  }

  /** Direção da mira, incluindo inclinação vertical. */
  getForward(): Vector3 {
    return new Vector3(0, 0, -1).applyEuler(new Euler(this.pitch, this.yaw, 0, "YXZ"));
  }

  /** Direção no chão, sem pitch: usada no golpe corpo a corpo. */
  getHorizontalForward(): Vector3 {
    return new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  applyToCamera(camera: Camera): void {
    camera.position.copy(this.getEyePosition());
    camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  private readIntent(): Vector3 {
    const forward = this.axis(KEYS.forward) - this.axis(KEYS.back);
    const strafe = this.axis(KEYS.right) - this.axis(KEYS.left);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // frente = (-sin, 0, -cos); direita = (cos, 0, -sin)
    return new Vector3(-sin * forward + cos * strafe, 0, -cos * forward - sin * strafe);
  }

  private axis(codes: readonly string[]): number {
    return codes.some((code) => this.input.isKeyDown(code)) ? 1 : 0;
  }

  /** Move cada eixo separadamente: bater numa parede desliza ao longo dela. */
  private slide(step: Vector3): boolean {
    const startX = this.position.x;
    const startZ = this.position.z;
    this.position.x += this.allowedStep("x", step.x);
    this.position.z += this.allowedStep("z", step.z);
    return this.position.x !== startX || this.position.z !== startZ;
  }

  /** Maior parte do passo que cabe no cenário (bisseção), para encostar na parede sem folga. */
  private allowedStep(axis: "x" | "z", delta: number): number {
    if (delta === 0 || this.fits(axis, delta)) return delta;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      if (this.fits(axis, delta * mid)) low = mid;
      else high = mid;
    }
    return delta * low;
  }

  private fits(axis: "x" | "z", delta: number): boolean {
    const candidate = this.position.clone();
    candidate[axis] += delta;
    return this.collision.canOccupy(candidate, PLAYER_BODY.radius);
  }
}
