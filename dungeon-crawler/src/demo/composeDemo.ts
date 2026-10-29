import { Color } from "three";
import type { WorldCollision } from "../contracts/world";
import type { ComposeModules } from "../core/GameModules";
import { Player } from "../player/Player.ts";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { UIModule } from "../contracts/ui";
import type { ComposeModules } from "../core/GameModules";
import { EntitiesManager } from "../entities/EntitiesManager.ts";
import { DemoUI } from "./DemoUI.ts";
import { DemoWorld } from "./DemoWorld.ts";

export function composeDemo(panelHost: HTMLElement): ComposeModules {
  return ({ scene, camera, renderer, events, input, requestNextFloor, finishRun }) => {
    scene.background = new Color("#131e26");
    camera.position.set(10, 16, 26);
    // Câmera orbital apenas para inspecionar a cena; a câmera em primeira pessoa será do Player.
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(10, 0, 10);
    orbit.maxPolarAngle = Math.PI / 2 - 0.05; // não atravessa o chão
    orbit.zoomToCursor = true; // aproxima onde o mouse aponta, útil para inspecionar modelos
    orbit.update();
    const demoUI = new DemoUI(panelHost, events, requestNextFloor, finishRun);
    // Delegação para liberar os listeners da câmera junto com o painel.
    const ui: UIModule = {
      initialize: () => demoUI.initialize(),
      showMenu: () => demoUI.showMenu(),
      updateHUD: (data) => demoUI.updateHUD(data),
      setGameState: (state) => demoUI.setGameState(state),
      update: (deltaTime) => demoUI.update(deltaTime),
      dispose: () => {
        orbit.dispose();
        demoUI.dispose();
      },
    };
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
      world: new DemoWorld(),
      // Combat & Entities (Fase 1): modelos e ciclo de vida; KeyK aplica dano de teste.
      enemies: new EntitiesManager(scene, events, { debugInput: input }),
      // Contador provisório, sem regras de progressão de gameplay.
      progression: {
        getCurrentFloor: () => floor,
        advanceFloor: () => { floor++; },
        reset: () => { floor = 1; },
      },
      ui,
    };
  };
}
