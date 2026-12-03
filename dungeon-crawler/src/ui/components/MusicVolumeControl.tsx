import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

export function MusicVolumeControl({
  volume,
  onChange,
}: {
  volume: number;
  onChange: (volume: number) => void;
}) {
  const percentage = Math.round(volume * 100);
  return (
    <Box sx={{ width: "100%", maxWidth: 420, textAlign: "left" }}>
      <Typography variant="subtitle1">Volume da música</Typography>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Slider
          data-action="music-volume"
          aria-label="Volume da música"
          min={0}
          max={100}
          step={1}
          value={percentage}
          onChange={(_, value) => onChange((typeof value === "number" ? value : value[0] ?? 0) / 100)}
        />
        <Typography aria-live="polite" sx={{ minWidth: 40, textAlign: "right" }}>
          {percentage}%
        </Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        O volume fica salvo neste navegador.
      </Typography>
    </Box>
  );
}
