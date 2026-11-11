import { EndScreen } from "./components/EndScreen.tsx";
import { Hud } from "./components/Hud.tsx";
import { MainMenu } from "./components/MainMenu.tsx";
import { PauseOverlay } from "./components/PauseOverlay.tsx";
import { useStore, type Store } from "./store.ts";
import type { UIActions, UIState } from "./types.ts";
import { SceneControls } from "./components/SceneControls.tsx";

export function App({ store, actions }: { store: Store<UIState>; actions: UIActions }) {
  const state = useStore(store);
  const enemiesDefeated = state.screen === "game-over" ? Math.max(0, state.kills - 1) : state.kills;

  return (
    <>
      {state.screen === "menu" && <MainMenu onStart={actions.startGame} />}
      {(state.screen === "playing" || state.screen === "paused") && (
        <Hud floor={state.floor} seed={state.seed} hud={state.hud} playerClass={state.playerClass} onPause={actions.pause} />
      )}
      {state.screen === "playing" && <SceneControls state={state} actions={actions} />}
      {state.screen === "paused" && (
        <PauseOverlay onResume={actions.resume} onRestart={actions.restart} onMainMenu={actions.mainMenu} />
      )}
      {(state.screen === "game-over" || state.screen === "victory") && (
        <EndScreen
          outcome={state.screen}
          floor={state.floor}
          enemiesDefeated={enemiesDefeated}
          playerClass={state.playerClass}
          onRestart={actions.restart}
          onMainMenu={actions.mainMenu}
        />
      )}
    </>
  );
}
