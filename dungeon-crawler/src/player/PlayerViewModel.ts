import {
  BoxGeometry, Camera, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry,
  type BufferGeometry,
} from "three";
import type { PlayerClass } from "../contracts/game";

const SWING_TIME = 0.3; // duração da animação de ataque, em segundos
const BOB_SPEED = 10;
const BOB_HEIGHT = 0.015;

export interface ViewModelState {
  moving: boolean;
  blocking: boolean;
}

/**
 * Arma em primeira pessoa (espada/escudo ou cajado). Fica na cena e copia a
 * transformação da câmera a cada frame, pois o Core não adiciona a câmera à cena.
 * depthTest desligado: a arma não atravessa paredes visualmente.
 */
export class PlayerViewModel {
  readonly root = new Group();
  private readonly hand = new Group();
  private readonly offHand = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: MeshStandardMaterial[] = [];
  private playerClass: PlayerClass = "warrior";
  private orb: MeshStandardMaterial | null = null;
  private swing = 0;
  private bob = 0;

  constructor() {
    this.root.name = "player-view-model";
    this.root.add(this.hand, this.offHand);
  }

  build(playerClass: PlayerClass): void {
    this.clearMeshes();
    this.playerClass = playerClass;
    if (playerClass === "warrior") this.buildWarrior();
    else this.buildMage();
  }

  playAttack(): void {
    this.swing = SWING_TIME;
  }

  update(deltaTime: number, camera: Camera, state: ViewModelState): void {
    this.swing = Math.max(0, this.swing - deltaTime);
    this.bob = state.moving ? this.bob + deltaTime * BOB_SPEED : 0;
    // 0 → 1 → 0 ao longo do golpe
    const t = Math.sin((1 - this.swing / SWING_TIME) * Math.PI) * (this.swing > 0 ? 1 : 0);
    const bobY = Math.sin(this.bob) * BOB_HEIGHT;
    if (this.playerClass === "warrior") this.poseWarrior(t, bobY, state.blocking);
    else this.poseMage(t, bobY);
    this.sync(camera);
  }

  sync(camera: Camera): void {
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);
  }

  dispose(): void {
    this.clearMeshes();
    this.root.removeFromParent();
  }

  private buildWarrior(): void {
    const steel = this.material("#c9d1d9", 0.3, 0.8);
    const leather = this.material("#5a3a22", 0.9, 0);
    const gold = this.material("#d4a73a", 0.4, 0.7);
    const wood = this.material("#7a4b2a", 0.8, 0);
    // Espada: pivô na mão; lâmina para cima.
    this.mesh(this.hand, new BoxGeometry(0.035, 0.55, 0.012), steel, 0, 0.33, 0);
    this.mesh(this.hand, new BoxGeometry(0.17, 0.025, 0.04), gold, 0, 0.05, 0);
    this.mesh(this.hand, new CylinderGeometry(0.016, 0.016, 0.1, 8), leather, 0, -0.01, 0);
    // Escudo redondo virado para a câmera.
    const shield = this.mesh(this.offHand, new CylinderGeometry(0.2, 0.2, 0.035, 20), wood, 0, 0, 0);
    shield.rotation.x = Math.PI / 2;
    const boss = this.mesh(this.offHand, new CylinderGeometry(0.06, 0.06, 0.05, 12), steel, 0, 0, 0.01);
    boss.rotation.x = Math.PI / 2;
  }

  private buildMage(): void {
    const wood = this.material("#6b4423", 0.85, 0);
    const orb = this.material("#7fc8ff", 0.2, 0);
    orb.emissive = new Color("#3aa0ff");
    orb.emissiveIntensity = 1;
    this.orb = orb;
    this.mesh(this.hand, new CylinderGeometry(0.018, 0.022, 0.9, 8), wood, 0, 0.2, 0);
    this.mesh(this.hand, new SphereGeometry(0.055, 16, 12), orb, 0, 0.68, 0);
  }

  private poseWarrior(t: number, bobY: number, blocking: boolean): void {
    // Golpe: a espada desce da direita para o centro.
    this.hand.position.set(0.28 - 0.12 * t, -0.3 + bobY + 0.05 * t, -0.45);
    this.hand.rotation.set(-0.35 - 1.2 * t, 0, -0.2 + 0.9 * t);
    // Bloqueio: o escudo vem para o centro da tela.
    const shieldX = blocking ? -0.12 : -0.32;
    const shieldY = blocking ? -0.17 : -0.3;
    this.offHand.position.set(shieldX, shieldY + bobY, blocking ? -0.38 : -0.5);
    this.offHand.rotation.set(0, blocking ? 0 : 0.35, 0);
  }

  private poseMage(t: number, bobY: number): void {
    // Disparo: o cajado avança e o orbe brilha.
    this.hand.position.set(0.3, -0.42 + bobY, -0.55 - 0.15 * t);
    this.hand.rotation.set(-0.25 - 0.4 * t, 0, -0.12);
    if (this.orb) this.orb.emissiveIntensity = 1 + 3 * t;
  }

  private material(color: string, roughness: number, metalness: number): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ color: new Color(color), roughness, metalness });
    material.depthTest = false;
    material.depthWrite = false;
    this.materials.push(material);
    return material;
  }

  private mesh(
    parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial, x: number, y: number, z: number,
  ): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 1000 + this.geometries.length; // desenhada por cima do cenário
    this.geometries.push(geometry);
    parent.add(mesh);
    return mesh;
  }

  private clearMeshes(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.orb = null;
    this.hand.clear();
    this.offHand.clear();
  }
}
