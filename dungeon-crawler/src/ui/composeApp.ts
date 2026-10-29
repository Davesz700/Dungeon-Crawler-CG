import { Color } from "three";
import type { ComposeModules } from "../core/GameModules";
import { DemoWorld } from "../demo/DemoWorld";
import { GameUI } from "./GameUI";

export function composeApp(uiHost: HTMLElement): ComposeModules {
  return ({ scene, camera, events }) => {
    scene.background = new Color("#131e26");
    camera.position.set(20, 12, 23);
    camera.lookAt(10, 0, 10);
    let floor = 1;
    return {
      world: new DemoWorld(),
      progression: {
        getCurrentFloor: () => floor,
        advanceFloor: () => { floor++; },
        reset: () => { floor = 1; },
      },
      ui: new GameUI(uiHost, events),
    };
  };
}
