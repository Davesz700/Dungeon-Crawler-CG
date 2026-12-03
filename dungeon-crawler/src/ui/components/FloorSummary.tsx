import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import Typography from "@mui/material/Typography";
import { StatRow } from "./EndScreen.tsx";

export function FloorSummary({ floor, score, kills, onContinue }: {
  floor: number;
  score: number;
  kills: number;
  onContinue: () => void;
}) {
  return (
    <Dialog open slotProps={{ paper: { sx: { p: 4, width: 360, maxWidth: "88vw", textAlign: "center", borderTop: "3px solid", borderColor: "primary.main" } } }}>
      <Typography color="text.secondary">Você chegou ao</Typography>
      <Typography variant="h1" color="primary.main" sx={{ fontSize: 36, mb: 2 }}>
        Andar {floor}
      </Typography>
      <Box
        component="dl"
        sx={{ m: 0, mb: 3, py: 2, borderTop: "1px dashed", borderBottom: "1px dashed", borderColor: "divider", display: "flex", flexDirection: "column", gap: 1 }}
      >
        <StatRow label="Pontuação" value={score} />
        <StatRow label="Inimigos derrotados" value={kills} />
      </Box>
      <Button variant="contained" color="primary" data-action="continue-floor" onClick={onContinue}>Continuar</Button>
    </Dialog>
  );
}
