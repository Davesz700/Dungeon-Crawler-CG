import { EquirectangularReflectionMapping, SRGBColorSpace, TextureLoader } from "three";
import type { ComposeModules, GameServices } from "../core/GameModules";
import type { CombatSystem } from "../contracts/combat";
import { DungeonWorld } from "../world/DungeonWorld";
import { CombatManager } from "../combat/CombatManager";
import { EntitiesManager } from "../entities/EntitiesManager";
import { ItemsManager, DEFAULT_POTION_HEAL } from "../items/ItemsManager";
import { Player } from "../player/Player";
import type { CombatWorldQuery, WorldCollision } from "../contracts/world";
import { GameUI } from "./GameUI";
import { deriveContentSeed } from "../core/seeds.ts";

export interface AppIntegrationOptions {
  /**
   * Constrói Combat uma vez; não consultar o mapa antes de generate().
   * Sem fábrica, usa o CombatManager do módulo Combat.
   */
  createCombat?: (
    services: GameServices,
    worldQuery: CombatWorldQuery,
  ) => CombatSystem;
}

export function composeApp(
  uiHost: HTMLElement,
  options: AppIntegrationOptions = {},
): ComposeModules {
  return (services) => {
    const { scene, camera, renderer, events, input } = services;
    const sky = new TextureLoader().load("/textures/scenery/milky-way.jpg");
    sky.mapping = EquirectangularReflectionMapping;
    sky.colorSpace = SRGBColorSpace;
    scene.background = sky;
    scene.backgroundRotation.set(0, 0, Math.PI / 2);
    camera.position.set(20, 12, 23);
    camera.lookAt(10, 0, 10);
    const params = new URLSearchParams(window.location.search);
    const uvChecker = params.has("uv-checker");
    const world = new DungeonWorld({ uvChecker });
    const collision: WorldCollision = {
      canOccupy: (position, radius) =>
        world.getMap().canOccupy(position, radius),
    };
    const worldQuery: CombatWorldQuery = {
      sweepSphere: (from, to, radius) =>
        world.getMap().sweepSphere(from, to, radius),
    };
    const createCombat =
      options.createCombat ??
      ((received, query) =>
        new CombatManager(received.events, query, { scene: received.scene }));
    const combat = createCombat(services, worldQuery);
    let floor = 1;
    const player = new Player({
      camera,
      scene,
      input,
      collision,
      events,
      combat,
      pointerElement: renderer.domElement,
    });
    const items = new ItemsManager({
      scene,
      events,
      seedForFloor: () => deriveContentSeed(world.getSeed(), "items"),
      collector: {
        collect: (item) => {
          if (item.type !== "potion") return false;
          // Sem efeito (HP cheio), a poção permanece no chão.
          return player.heal(DEFAULT_POTION_HEAL) > 0;
        },
      },
      getCollectorPosition: () => player.getPosition(),
    });
    return {
      world,
      lighting: world,
      combat,
      player,
      // Sem counts fixos: inimigos escalam com o andar e ocupam células válidas.
      // A IA lê o Player pela interface Damageable e ataca pelo mesmo Combat.
      // `?uv-checker` na URL troca as texturas dos inimigos pelo padrão de inspeção UV.
      // `?fast-reinforcements` encurta o intervalo dos reforços (demonstração/vídeo).
      enemies: new EntitiesManager(scene, events, {
        seedForFloor: () => deriveContentSeed(world.getSeed(), "enemies"),
        target: player,
        combat,
        uvChecker,
        reinforcements: params.has("fast-reinforcements") ? { interval: 5 } : {},
      }),
      items,
      progression: {
        getCurrentFloor: () => floor,
        advanceFloor: () => {
          floor++;
        },
        reset: () => {
          floor = 1;
        },
      },
      ui: new GameUI(uiHost, events),
      dispose: () => {
        if (scene.background === sky) {
          scene.background = null;
          scene.backgroundRotation.set(0, 0, 0);
        }
        sky.dispose();
      },
    };
  };
}
