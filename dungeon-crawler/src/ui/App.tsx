import { EndScreen } from "./components/EndScreen.tsx";
import { Hud } from "./components/Hud.tsx";
import { MainMenu } from "./components/MainMenu.tsx";
import { PauseOverlay } from "./components/PauseOverlay.tsx";
import { useStore, type Store } from "./store.ts";
import type { UIActions, UIState } from "./types.ts";
import { SceneControls } from "./components/SceneControls.tsx";
import { FloorSummary } from "./components/FloorSummary.tsx";

export function App({ store, actions }: { store: Store<UIState>; actions: UIActions }) {
  const state = useStore(store);

  return (
    <>
      {state.screen === "menu" && <MainMenu onStart={actions.startGame} />}
      {(state.screen === "playing" || state.screen === "paused") && (
        <Hud floor={state.floor} seed={state.seed} score={state.score} hud={state.hud} playerClass={state.playerClass} onPause={actions.pause} />
      )}
      {state.screen === "playing" && <SceneControls state={state} actions={actions} />}
       {state.screen === "paused" && state.floorBanner !== null && (
        <FloorSummary floor={state.floorBanner} score={state.score} kills={state.kills} onContinue={actions.resume} />
      )}
      {state.screen === "paused" && state.floorBanner === null && (
        <PauseOverlay onResume={actions.resume} onRestart={actions.restart} onMainMenu={actions.mainMenu} />
      )}
      {(state.screen === "game-over" || state.screen === "victory") && (
        <EndScreen
          outcome={state.screen}
          floor={state.floor}
          enemiesDefeated={state.kills}
          score={state.score}
          playerClass={state.playerClass}
          onRestart={actions.restart}
          onMainMenu={actions.mainMenu}
        />
      )}
    </>
  );
}
