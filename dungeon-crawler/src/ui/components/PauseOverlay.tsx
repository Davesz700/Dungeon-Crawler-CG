import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { PauseIcon } from "./icons.tsx";

export function PauseOverlay({ onResume, onRestart, onMainMenu }: {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}) {
  return (
    <Dialog
      open
      onClose={onResume}
      slotProps={{ paper: { sx: { p: 4, width: 360, maxWidth: "88vw", textAlign: "center", borderTop: "3px solid", borderColor: "primary.main" } } }}
    >
      <Box sx={{ color: "primary.main", display: "flex", justifyContent: "center", mb: 0.5 }}>
        <PauseIcon width={28} height={28} />
      </Box>
      <Typography variant="h2" sx={{ fontSize: 25, mb: 2.75 }}>Pausado</Typography>
      <Stack spacing={1.25}>
        <Button variant="contained" color="primary" data-action="resume" onClick={onResume}>Continuar</Button>
        <Button variant="outlined" data-action="restart" onClick={onRestart}>Reiniciar</Button>
        <Button variant="text" data-action="menu" onClick={onMainMenu}>Voltar ao menu</Button>
      </Stack>
    </Dialog>
  );
}
