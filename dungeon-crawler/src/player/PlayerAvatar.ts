import { Mesh, MeshStandardMaterial, Color } from "three";
import type { InventorySnapshot } from "../contracts/equipment";
import { Group, type Vector3 } from "three";
import type { PlayerClass } from "../contracts/game";
import { OVERVIEW_LAYER } from "../contracts/presentation.ts";
import { createWarriorModel } from "./models/createWarriorModel.ts";
import { createMageModel } from "./models/createMageModel.ts";
import { disposePlayerModel } from "./models/ModelBuilder.ts";

/** Corpo em terceira pessoa, visível somente pela câmera elevada. */
export class PlayerAvatar {
  readonly root = new Group();
  private model: Group | null = null;
  private signature = "";
  private playerClass: PlayerClass | null = null;

  constructor() {
    this.root.name = "player-avatar";
    this.root.visible = false;
  }

  build(playerClass: PlayerClass): void {
    if (this.playerClass === playerClass) return;
    if (this.model) disposePlayerModel(this.model);
    this.model = playerClass === "warrior" ? createWarriorModel() : createMageModel();
    this.playerClass = playerClass;
    this.signature = "";
    const originals = new Set<MeshStandardMaterial>();
    this.model.traverse((part) => {
      part.layers.set(OVERVIEW_LAYER);
      if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) {
        originals.add(part.material); part.material = part.material.clone();
      }
    });
    for (const material of originals) material.dispose();
    this.root.add(this.model);
  }

  equip(snapshot: InventorySnapshot): void {
    if (!this.model) return;
    const signature = Object.values(snapshot.equipment).map(i => i.id + ':' + (i.durability === 0)).join('|');
    if (signature === this.signature) return; this.signature = signature;
    const prefix = snapshot.playerClass;
    const names = { head: prefix === 'warrior' ? 'helmet' : 'hat', chest: prefix === 'warrior' ? 'chestplate' : 'tunic', legs: 'leggings', boots: 'boots', weapon: prefix === 'warrior' ? 'sword' : 'staff', shield: 'shield', necklace: 'necklace' } as const;
    for (const [slot, name] of Object.entries(names)) {
      const part = this.model.getObjectByName(`${prefix}-${name}`);
      if (!part) continue; const item = snapshot.equipment[slot as keyof typeof names]; part.visible = !!item;
      if (item) {
        if (slot === 'weapon') part.scale.y = item.definition.weapon?.kind === 'melee' ? (item.definition.weapon.range / 2) : item.definitionId === 'staff-impact' ? 1.1 : item.definitionId === 'staff-fast' ? .9 : 1;
        part.traverse(o => {
if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) {
            const m = o.material; if (!m.userData.originalColor) m.userData.originalColor = m.color.getHex();
            m.color.setHex(m.userData.originalColor);
            if (item.durability === 0) m.color.multiplyScalar(.5);
            else if (item.definitionId.endsWith('-reinforced')) m.color.lerp(new Color('#d3b96f'), .25);
          }
});
      }
    }
  }

  sync(position: Vector3, yaw: number): void {
    this.root.position.copy(position);
    // Modelos olham para +Z; o controlador olha para -Z com yaw=0.
    this.root.rotation.y = yaw + Math.PI;
  }

  dispose(): void {
    if (this.model) disposePlayerModel(this.model);
    this.model = null;
    this.playerClass = null;
    this.root.removeFromParent();
  }
}
