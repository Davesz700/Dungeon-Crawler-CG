import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import type { LightId } from "../../contracts/presentation";
import type { UIActions, UIState } from "../types";

const lights: { id: LightId; label: string; detail: string }[] = [
  { id: "hemisphere", label: "Hemisférica", detail: "Preenchimento frio do ambiente" },
  { id: "directional", label: "Direcional", detail: "Luz azulada vinda do alto" },
  { id: "point", label: "Pontual", detail: "Luz quente no centro da sala" },
];

/** Painel temporário para demonstrar separadamente as fontes de luz. */
export function SceneControls({ state, actions }: { state: UIState; actions: UIActions }) {
  const overview = state.cameraMode === "overview";
  return (
    <Box sx={{
      position: "absolute", top: 16, right: 16, width: { xs: 220, sm: 270 },
      maxHeight: "calc(100% - 140px)", overflowY: "auto", p: 1.5,
      bgcolor: "rgba(19, 30, 38, 0.94)", border: "1px solid", borderColor: "divider",
      borderRadius: 2, pointerEvents: "auto",
    }}>
      <Typography variant="subtitle2" data-camera-mode={state.cameraMode}>
        {overview ? "Visão oblíqua elevada" : "Visão em primeira pessoa"}
      </Typography>
      <Typography variant="caption" sx={{ display: "block", color: "text.secondary", mb: 1 }}>
        {overview ? "Seus controles estão desativados. Inimigos continuam ativos e podem atacar você." : "C para observar a sala e controlar as luzes"}
      </Typography>
      <Button size="small" variant="outlined" fullWidth data-action="toggle-camera" onClick={actions.toggleCamera}>
        {overview ? "Voltar ao jogador · C" : "Vista elevada · C"}
      </Button>
      {overview && <>
        <Typography variant="caption" sx={{ display: "block", mt: 1, color: "text.secondary" }}>
          Áreas escurecidas ainda não foram exploradas.
        </Typography>
        <Typography variant="subtitle2" sx={{ mt: 1.5 }}>Iluminação da cena</Typography>
        <Stack>
          {lights.map(({ id, label, detail }) => (
            <Box key={id} data-light={id}>
              <FormControlLabel
                sx={{ m: 0 }}
                control={<Switch
                  size="small" checked={state.lighting[id]}
                  onChange={(_, checked) => actions.setLight(id, checked)}
                  slotProps={{ input: { "aria-label": `Luz ${label.toLowerCase()}` } }}
                />}
                label={`${label} · ${state.lighting[id] ? "ligada" : "desligada"}`}
              />
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary", ml: 1 }}>{detail}</Typography>
            </Box>
          ))}
        </Stack>
        <Button size="small" fullWidth sx={{ mt: 1 }} data-action="reset-lights" onClick={actions.resetLights}>
          Restaurar iluminação
        </Button>
        <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 1 }}>
          Desligue todas e acenda uma por vez. Olhos e marcador de saída têm material emissivo.
        </Typography>
      </>}
    </Box>
  );
}
