import {
  AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, type Object3D, SphereGeometry, type Vector3,
} from "three";
import type { Faction } from "../contracts/entity";

/** Cores por facção do atacante: magia arcana do Player, fogo para futuros inimigos com projétil. */
const COLORS: Readonly<Record<Faction, { core: string; glow: string }>> = {
  player: { core: "#e8f4ff", glow: "#6aa8ff" },
  enemy: { core: "#fff1d6", glow: "#ff7a2f" },
};
/** O projétil nasce nos olhos; só aparece após este trajeto para não cobrir a câmera. */
const HIDDEN_DISTANCE = 0.6;
const GLOW_SCALE = 1.9;
const IMPACT_DURATION = 0.25;
const IMPACT_GROWTH = 3.5;

interface Bolt {
  readonly root: Group;
  readonly glow: Mesh;
}

interface Impact {
  readonly mesh: Mesh;
  readonly material: MeshBasicMaterial;
  readonly radius: number;
  age: number;
}

/**
 * Representação visual dos projéteis, controlada pelo CombatManager (único dono das posições).
 * - Esfera clara + halo aditivo pulsante; materiais "basic" emissivos aparecem mesmo
 *   com todas as luzes apagadas, como uma fonte de luz mágica.
 * - Impacto: esfera que cresce e some em 0,25 s.
 *
 * Desempenho: uma geometria compartilhada; materiais por facção compartilhados entre
 * projéteis; malhas de projétil reaproveitadas num pool. Tudo é liberado em dispose().
 */
export class ProjectileVisuals {
  readonly root = new Group();
  private readonly geometry = new SphereGeometry(1, 16, 12);
  private readonly materials = new Map<Faction, { core: MeshBasicMaterial; glow: MeshBasicMaterial }>();
  private readonly active = new Map<string, Bolt>();
  private readonly pools = new Map<Faction, Bolt[]>();
  private readonly impacts: Impact[] = [];
  private time = 0;

  constructor(parent: Object3D) {
    this.root.name = "combat-projectiles";
    parent.add(this.root);
  }

  /** Quantidade de projéteis e impactos visíveis (testes e depuração). */
  get counts(): { projectiles: number; impacts: number } {
    return { projectiles: this.active.size, impacts: this.impacts.length };
  }

  spawn(id: string, faction: Faction, position: Vector3, radius: number): void {
    const bolt = this.pools.get(faction)?.pop() ?? this.createBolt(faction);
    bolt.root.position.copy(position);
    bolt.root.scale.setScalar(radius);
    bolt.root.visible = false;
    this.root.add(bolt.root);
    this.active.set(id, bolt);
  }

  move(id: string, position: Vector3, travelled: number): void {
    const bolt = this.active.get(id);
    if (!bolt) return;
    bolt.root.position.copy(position);
    bolt.root.visible = travelled >= HIDDEN_DISTANCE;
  }

  /** Remove o projétil e mostra o impacto, exceto ao se dissipar na distância máxima. */
  end(id: string, faction: Faction, position: Vector3, radius: number, impact: boolean): void {
    const bolt = this.active.get(id);
    if (!bolt) return;
    this.active.delete(id);
    this.release(faction, bolt);
    if (!impact) return;
    const colors = COLORS[faction];
    const material = new MeshBasicMaterial({
      color: colors.glow, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false,
    });
    const mesh = new Mesh(this.geometry, material);
    mesh.position.copy(position);
    mesh.scale.setScalar(radius);
    this.root.add(mesh);
    this.impacts.push({ mesh, material, radius, age: 0 });
  }

  update(deltaTime: number): void {
    this.time += deltaTime;
    // Halo pulsa levemente; todos os projéteis compartilham a fase.
    const pulse = GLOW_SCALE * (1 + 0.12 * Math.sin(this.time * 30));
    for (const bolt of this.active.values()) bolt.glow.scale.setScalar(pulse);
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const impact = this.impacts[i];
      impact.age += deltaTime;
      const k = Math.min(1, impact.age / IMPACT_DURATION);
      impact.mesh.scale.setScalar(impact.radius * (1 + IMPACT_GROWTH * k));
      impact.material.opacity = 0.9 * (1 - k);
      if (k >= 1) this.removeImpact(i);
    }
  }

  /** Limpa o andar: projéteis voltam ao pool e impactos são descartados. */
  clear(): void {
    for (const bolt of this.active.values()) this.release(bolt.root.userData.faction as Faction, bolt);
    this.active.clear();
    for (let i = this.impacts.length - 1; i >= 0; i--) this.removeImpact(i);
  }

  dispose(): void {
    this.clear();
    this.pools.clear();
    this.geometry.dispose();
    for (const { core, glow } of this.materials.values()) {
      core.dispose();
      glow.dispose();
    }
    this.materials.clear();
    this.root.clear();
    this.root.removeFromParent();
  }

  private createBolt(faction: Faction): Bolt {
    let materials = this.materials.get(faction);
    if (!materials) {
      const colors = COLORS[faction];
      materials = {
        core: new MeshBasicMaterial({ color: new Color(colors.core) }),
        glow: new MeshBasicMaterial({
          color: new Color(colors.glow), transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false,
        }),
      };
      this.materials.set(faction, materials);
    }
    const root = new Group();
    root.name = "projectile";
    root.userData.faction = faction;
    const glow = new Mesh(this.geometry, materials.glow);
    glow.scale.setScalar(GLOW_SCALE);
    root.add(new Mesh(this.geometry, materials.core), glow);
    return { root, glow };
  }

  private release(faction: Faction, bolt: Bolt): void {
    bolt.root.removeFromParent();
    let pool = this.pools.get(faction);
    if (!pool) this.pools.set(faction, (pool = []));
    pool.push(bolt);
  }

  private removeImpact(index: number): void {
    const [impact] = this.impacts.splice(index, 1);
    impact.mesh.removeFromParent();
    impact.material.dispose();
  }
}
