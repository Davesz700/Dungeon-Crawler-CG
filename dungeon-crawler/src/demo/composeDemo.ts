import { Color } from "three";
import type { ComposeModules } from "../core/GameModules";
import { EntitiesManager } from "../entities/EntitiesManager.ts";
import { DemoUI } from "./DemoUI.ts";
import { DemoWorld } from "./DemoWorld.ts";

export function composeDemo(panelHost: HTMLElement): ComposeModules {
  return ({ scene, camera, events, input, requestNextFloor, finishRun }) => {
    scene.background = new Color("#131e26");
    camera.position.set(20, 12, 23);
    camera.lookAt(10, 0, 10);
    let floor = 1;
    return {
      world: new DemoWorld(),
      // Combat & Entities (Fase 1): modelos e ciclo de vida; KeyK aplica dano de teste.
      enemies: new EntitiesManager(scene, events, { debugInput: input }),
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
