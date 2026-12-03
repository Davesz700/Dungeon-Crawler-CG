import type { InventorySnapshot } from "../contracts/equipment";
import { Camera, Group, Mesh, MeshStandardMaterial } from "three";
import type { PlayerClass } from "../contracts/game";
import { createShieldModel, createStaffModel, createSwordModel } from "../shared/models/EquipmentModels.ts";
import { createItemModel } from "../shared/models/ItemModel.ts";
import { disposeModel } from "../shared/models/ModelBuilder.ts";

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
  private signature = "";
  private playerClass: PlayerClass = "warrior";
  private orb: MeshStandardMaterial | null = null;
  private spear = false;
  private swing = 0;
  private bob = 0;

  constructor() {
    this.root.name = "player-view-model";
    this.hand.name = "held-weapon";
    this.offHand.name = "held-shield";
    this.root.add(this.hand, this.offHand);
  }

  build(playerClass: PlayerClass): void {
    this.clearMeshes();
    this.playerClass = playerClass;
    this.swing = 0;
    this.bob = 0;
    this.spear = false;
    this.hand.visible = true;
    this.install(this.hand, playerClass === "warrior" ? createSwordModel() : createStaffModel());
    this.offHand.visible = playerClass === "warrior";
    if (playerClass === "warrior") this.install(this.offHand, createShieldModel());
  }

  equip(snapshot: InventorySnapshot): void {
    const weapon = snapshot.equipment.weapon, shield = snapshot.equipment.shield;
    const signature = [weapon, shield].map(item => item ? `${item.definitionId}:${item.durability === 0}` : 'empty').join('|');
    if (signature === this.signature) return;
    this.clearMeshes();
    this.signature = signature;
    this.spear = weapon?.definition.visual?.modelStyle === 'spear';
    this.hand.visible = !!weapon;
    this.offHand.visible = !!shield;
    if (weapon) this.install(this.hand, createItemModel(weapon));
    if (shield) this.install(this.offHand, createItemModel(shield));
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

  private install(parent: Group, model: Group): void {
    let order = parent === this.hand ? 1000 : 1100;
    model.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.renderOrder = order++;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        material.depthTest = false;
        material.depthWrite = false;
        material.transparent = true;
        if (material instanceof MeshStandardMaterial && material.name === 'item-crystal') this.orb = material;
      }
    });
    parent.add(model);
  }

  private poseWarrior(t: number, bobY: number, blocking: boolean): void {
    if (this.spear) {
      // Estocada: a lança já aponta à frente e avança no golpe.
      this.hand.position.set(0.2 - 0.04 * t, -0.34 + bobY + 0.02 * t, -0.55 - 0.4 * t);
      this.hand.rotation.set(-1.12 + 0.06 * t, 0, -0.06);
    } else {
      // Golpe: a espada desce da direita para o centro.
      this.hand.position.set(0.28 - 0.12 * t, -0.3 + bobY + 0.05 * t, -0.45);
      this.hand.rotation.set(-0.35 - 1.2 * t, 0, -0.2 + 0.9 * t);
    }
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

  private clearMeshes(): void {
    for (const parent of [this.hand, this.offHand]) {
      for (const child of [...parent.children]) if (child instanceof Group) disposeModel(child);
    }
    this.signature = "";
    this.orb = null;
  }
}
