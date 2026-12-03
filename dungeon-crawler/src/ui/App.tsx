import { InventoryPanel, InventoryHotbar } from "./components/InventoryPanel.tsx";
import { EndScreen } from "./components/EndScreen.tsx";
import { Hud } from "./components/Hud.tsx";
import { MainMenu } from "./components/MainMenu.tsx";
import { PauseOverlay } from "./components/PauseOverlay.tsx";
import { useStore, type Store } from "./store.ts";
import type { UIActions, UIState } from "./types.ts";
import { SceneControls } from "./components/SceneControls.tsx";
import { FloorSummary } from "./components/FloorSummary.tsx";
import Box from "@mui/material/Box";

export function App({ store, actions }: { store: Store<UIState>; actions: UIActions; }) {
  const state = useStore(store);

  return (
    <>
      {state.screen === "menu" && (
        <MainMenu
          onStart={actions.startGame}
          musicVolume={state.musicVolume}
          onMusicVolumeChange={actions.setMusicVolume}
        />
      )}
      {(state.screen === "playing" || state.screen === "paused") && (
        <Hud floor={state.floor} seed={state.seed} score={state.score} hud={state.hud} playerClass={state.playerClass} onPause={actions.pause} />
      )}
      {state.screen === "playing" && <InventoryHotbar state={state} actions={actions} />}
      {state.screen === "paused" && state.overlay.mode && <InventoryPanel state={state} actions={actions} />}
      {state.screen === "playing" && state.cameraMode === "first-person" && <Box aria-hidden sx={{
        position: "absolute", left: "50%", top: "50%", width: 16, height: 16,
        transform: "translate(-50%, -50%)", borderRadius: "50%",
        border: "1px solid rgba(255,255,255,.78)", boxShadow: "0 0 8px rgba(227,173,99,.28)",
        pointerEvents: "none",
      }}>
        <Box sx={{ position: "absolute", width: 2, height: 2, left: "50%", top: "50%", transform: "translate(-50%,-50%)", bgcolor: "primary.main", borderRadius: "50%" }} />
      </Box>}
      {state.screen === "playing" && state.cameraMode === "first-person" && state.focus && <Box sx={{
        position: "absolute", top: "56%", left: "50%", transform: "translateX(-50%)",
        bgcolor: "rgba(12,22,19,.92)", border: "1px solid", borderColor: "primary.main",
        borderRadius: 1.5, px: 1.25, py: .75, boxShadow: "0 8px 24px #0008",
        pointerEvents: "none", animation: "ui-slide-in .18s ease-out",
      }}><Box component="kbd" sx={{ mr: 1, px: .75, py: .25, bgcolor: "primary.main", color: "primary.contrastText", borderRadius: .5 }}>E</Box>{state.focus}</Box>}
      {state.screen === "playing" && <SceneControls state={state} actions={actions} />}
      {(state.screen === "playing" || state.screen === "paused") && state.notification && (
        <Box role="status" data-game-notification sx={{
          zIndex: 1500, position: "absolute", top: 24, left: "50%",
          maxWidth: "60vw", px: 2, py: 1,
          bgcolor: "rgba(12,22,19,.94)", color: "text.primary", borderRadius: 1.5,
          border: "1px solid", borderColor: "primary.main",
          boxShadow: "0 10px 30px #0008",
          pointerEvents: "none", textAlign: "center",
          animation: "ui-notice-in .22s ease-out",
          backdropFilter: "blur(10px)",
        }}>
          {state.notification}
        </Box>
      )}
      {state.screen === "paused" && !state.overlay.mode && state.floorBanner !== null && (
        <FloorSummary floor={state.floorBanner} score={state.score} kills={state.kills} onContinue={actions.resume} />
      )}
      {state.screen === "paused" && !state.overlay.mode && state.floorBanner === null && (
        <PauseOverlay
          onResume={actions.resume}
          onRestart={actions.restart}
          onMainMenu={actions.mainMenu}
          musicVolume={state.musicVolume}
          onMusicVolumeChange={actions.setMusicVolume}
        />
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
