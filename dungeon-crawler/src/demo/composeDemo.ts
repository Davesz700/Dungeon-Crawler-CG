import { Color } from "three";
import type { WorldCollision } from "../contracts/world";
import type { ComposeModules } from "../core/GameModules";
import { Player } from "../player/Player.ts";
import { DemoUI } from "./DemoUI.ts";
import { DemoWorld } from "./DemoWorld.ts";

export function composeDemo(panelHost: HTMLElement): ComposeModules {
  return ({ scene, camera, renderer, events, input, requestNextFloor, finishRun }) => {
    scene.background = new Color("#131e26");
    camera.position.set(20, 12, 23);
    camera.lookAt(10, 0, 10);
    let floor = 1;
    const world = new DemoWorld();
    // Consulta o mapa atual a cada chamada, pois ele é recriado a cada andar.
    const collision: WorldCollision = {
      canOccupy: (position, radius) => world.getMap().canOccupy(position, radius),
    };
    return {
      world,
      // Sem Combat ainda: o ataque do Player é apenas visual.
      player: new Player({ camera, scene, input, collision, events, pointerElement: renderer.domElement }),
      // Contador provisório, sem regras de progressão de gameplay.
      progression: {
        getCurrentFloor: () => floor,
        advanceFloor: () => { floor++; },
        reset: () => { floor = 1; },
      },
      ui: new DemoUI(panelHost, events, requestNextFloor, finishRun),
    };
  };
}
