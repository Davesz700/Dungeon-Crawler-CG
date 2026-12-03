import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { PlayerClass } from "../../contracts/game";
import { SkullIcon, TrophyIcon } from "./icons.tsx";

const CLASS_LABEL: Record<PlayerClass, string> = {
  warrior: "Guerreiro",
  mage: "Mago",
};

export function StatRow({ label, value }: { label: string; value: string | number }) {
  return (
    <Stack component="div" direction="row" sx={{ justifyContent: "space-between" }}>
      <Typography component="dt" color="text.secondary">{label}</Typography>
      <Typography component="dd" sx={{ fontWeight: 700, m: 0 }}>{value}</Typography>
    </Stack>
  );
}

export function EndScreen({ outcome, floor, enemiesDefeated, score, playerClass, onRestart, onMainMenu }: {
  outcome: "game-over" | "victory";
  floor: number;
  enemiesDefeated: number;
  score: number;
  playerClass: PlayerClass;
  onRestart: () => void;
  onMainMenu: () => void;
}) {
  const isVictory = outcome === "victory";
  const accent = isVictory ? "primary.main" : "error.main";

  return (
    <Dialog
      open
      slotProps={{ paper: { sx: { p: 4, width: 420, maxWidth: "90vw", textAlign: "center", borderTop: "3px solid", borderColor: accent } } }}
    >
      <Box sx={{ color: accent, display: "flex", justifyContent: "center", mb: 0.5 }}>
        {isVictory ? <TrophyIcon width={32} height={32} /> : <SkullIcon width={32} height={32} />}
      </Box>
      <Typography variant="h1" color={accent} sx={{ fontSize: 36, mb: isVictory ? 0.5 : 2.75 }}>
        {isVictory ? "Vitória" : "Game Over"}
      </Typography>
      {isVictory && <Typography color="text.secondary" sx={{ mb: 2.75 }}>Você alcançou o quinto andar</Typography>}
      <Box
        component="dl"
        sx={{ m: 0, mb: 3, py: 2, borderTop: "1px dashed", borderBottom: "1px dashed", borderColor: "divider", display: "flex", flexDirection: "column", gap: 1 }}
      >
        {isVictory && <StatRow label="Classe" value={CLASS_LABEL[playerClass]} />}
        <StatRow label={isVictory ? "Andar final alcançado" : "Andar alcançado"} value={floor} />
        <StatRow label="Pontuação" value={score} />
        <StatRow label="Inimigos derrotados" value={enemiesDefeated} />
      </Box>
      <Stack spacing={1.25}>
        <Button variant="contained" color="primary" data-action="retry" onClick={onRestart}>
          {isVictory ? "Jogar de novo" : "Tentar de novo"}
        </Button>
        <Button variant="text" data-action="menu" onClick={onMainMenu}>Menu principal</Button>
      </Stack>
    </Dialog>
  );
}
