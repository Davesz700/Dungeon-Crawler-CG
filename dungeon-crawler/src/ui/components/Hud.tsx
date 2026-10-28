import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import type { PlayerClass } from "../../contracts/game";
import type { HUDData } from "../../contracts/ui";
import { pulseCritical } from "../motion.ts";
import { BagIcon, BoltIcon, HeartIcon, MapIcon, PauseIcon, SparkIcon } from "./icons.tsx";

const RESOURCE: Record<PlayerClass, { label: string; icon: typeof BoltIcon; color: "info" | "success" }> = {
  warrior: { label: "Stamina", icon: BoltIcon, color: "success" },
  mage: { label: "Mana", icon: SparkIcon, color: "info" },
};

function clampPercent(value: number): number {
  return Math.max(0, Math.min(1, value)) * 100;
}

function hpBarColor(percent: number): string {
  if (percent > 55) return "#7fae5a";
  if (percent > 30) return "#e3ad63";
  return "#d1554a";
}

const panelSx: SxProps<Theme> = {
  bgcolor: "rgba(19, 30, 38, 0.78)",
  border: "1px solid",
  borderColor: "divider",
  borderRadius: 1.5,
  px: 1.75,
  py: 0.75,
  width: "fit-content",
};

export function Hud({ floor, hud, playerClass, onPause }: {
  floor: number;
  hud: HUDData | null;
  playerClass: PlayerClass;
  onPause: () => void;
}) {
  const hpPercent = hud ? clampPercent(hud.maxHp > 0 ? hud.hp / hud.maxHp : 0) : 0;
  const resourcePercent = hud ? clampPercent(hud.maxResource > 0 ? hud.resource / hud.maxResource : 0) : 0;
  const resource = RESOURCE[playerClass];
  const ResourceIcon = resource.icon;
  const lowHp = hud != null && hpPercent <= 30;

  return (
    <Box sx={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <Stack sx={{ position: "absolute", top: 20, left: 20 }} spacing={1.25}>
        <Typography variant="h3" sx={{ ...panelSx, fontSize: 18 }}>
          Andar <Box component="span" sx={{ color: "primary.main" }}>{floor}</Box>
        </Typography>
        <Button
          variant="outlined"
          size="small"
          startIcon={<PauseIcon />}
          data-action="pause"
          onClick={onPause}
          sx={{ ...panelSx, pointerEvents: "auto" }}
        >
          Pausar&nbsp;<Box component="kbd" sx={{ fontSize: "0.8em", opacity: 0.7 }}>Esc</Box>
        </Button>
      </Stack>

      <Box
        sx={{
          position: "absolute", top: 20, right: 20, width: 160, height: 160,
          border: "1px solid", borderColor: "divider", borderRadius: 2.5,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 0.75,
          color: "text.secondary",
          background: `
            repeating-linear-gradient(0deg, rgba(227, 173, 99, 0.06) 0 1px, transparent 1px 20px),
            repeating-linear-gradient(90deg, rgba(227, 173, 99, 0.06) 0 1px, transparent 1px 20px),
            rgba(19, 30, 38, 0.72)
          `,
        }}
      >
        <MapIcon width={20} height={20} />
        <Typography variant="caption">Minimapa</Typography>
      </Box>

      <Stack sx={{ position: "absolute", bottom: 20, left: 20, width: 270 }} spacing={1.5}>
        <Box>
          <Stack direction="row" spacing={0.75} sx={{ ...panelSx, alignItems: "center", mb: 0.5 }}>
            <HeartIcon />
            <Typography variant="caption">Vida · {hud ? `${Math.max(0, Math.ceil(hud.hp))} / ${hud.maxHp}` : "—"}</Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={hpPercent}
            sx={{
              "& .MuiLinearProgress-bar": { backgroundColor: hpBarColor(hpPercent) },
              ...(lowHp ? { animation: `${pulseCritical} 1.1s ease-in-out infinite` } : {}),
            }}
          />
        </Box>
        <Box>
          <Stack direction="row" spacing={0.75} sx={{ ...panelSx, alignItems: "center", mb: 0.5 }}>
            <ResourceIcon />
            <Typography variant="caption">
              {resource.label} · {hud ? `${Math.max(0, Math.ceil(hud.resource))} / ${hud.maxResource}` : "—"}
            </Typography>
          </Stack>
          <LinearProgress variant="determinate" value={resourcePercent} color={resource.color} />
        </Box>
      </Stack>

      <Box sx={{ position: "absolute", bottom: 20, right: 20, textAlign: "right", ...panelSx }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>Item equipado</Typography>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", justifyContent: "flex-end" }}>
          <BagIcon />
          <Typography color="primary.main" sx={{ fontWeight: 600 }}>{hud?.equippedItem || "—"}</Typography>
        </Stack>
      </Box>
    </Box>
  );
}
