import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import type { PlayerClass } from "../../contracts/game";
import { emberDriftA, emberDriftB, fadeIn } from "../motion.ts";
import { MusicVolumeControl } from "./MusicVolumeControl.tsx";

type View = "home" | "class-select" | "controls" | "credits" | "settings";

interface ClassInfo {
  label: string;
  tagline: string;
  portrait: string;
}

const CLASS_INFO: Record<PlayerClass, ClassInfo> = {
  warrior: {
    label: "Guerreiro",
    tagline: "Espada e escudo · corpo a corpo",
    portrait: `${import.meta.env.BASE_URL}portraits/warrior.png`,
  },
  mage: {
    label: "Mago",
    tagline: "Cajado e projéteis · à distância",
    portrait: `${import.meta.env.BASE_URL}portraits/mage.png`,
  },
};

const CONTROLS: { key: string; action: string; }[] = [
  { key: "Esc", action: "Pausar / retomar" },
  { key: "WASD", action: "Mover" },
  { key: "Mouse", action: "Olhar em primeira pessoa" },
  { key: "Clique esquerdo", action: "Atacar / disparar" },
  { key: "Clique direito", action: "Escudo (Guerreiro)" },
  { key: "Shift", action: "Correr" },
  { key: "I", action: "Inventário (pausa)" },
  { key: "E", action: "Coletar / comparar item na mira" },
  { key: "1 / 2", action: "Usar consumível" },
  { key: "F", action: "Habilidade do colar" },
  { key: "C", action: "Alternar câmera" },
];

const screenSx: SxProps<Theme> = {
  position: "absolute",
  inset: 0,
  pointerEvents: "auto",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 3.5,
  p: 3,
  textAlign: "center",
  overflowY: "auto",
  animation: `${fadeIn} 0.22s ease-out both`,
  background: (theme) =>
    `radial-gradient(circle at 50% 10%, rgba(74, 125, 88, 0.3), transparent 55%),
     radial-gradient(ellipse at 50% 100%, rgba(0, 0, 0, 0.5), transparent 60%),
     ${theme.palette.background.default}`,
};

const screenWithHeaderSx: SxProps<Theme> = {
  ...screenSx,
  justifyContent: "flex-start",
  pt: { xs: 8, sm: 10 },
};

const headerSx: SxProps<Theme> = {
  alignItems: "center",
  width: "100%",
  maxWidth: 760,
  textAlign: "left",
};

function Embers() {
  return (
    <>
      <Box
        aria-hidden
        sx={{
          position: "absolute", top: "10%", left: "15%", width: 260, height: 260, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(227, 173, 99, 0.18), transparent 70%)",
          filter: "blur(10px)", pointerEvents: "none",
          animation: `${emberDriftA} 14s ease-in-out infinite`,
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute", bottom: "12%", right: "18%", width: 220, height: 220, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(74, 125, 88, 0.22), transparent 70%)",
          filter: "blur(10px)", pointerEvents: "none",
          animation: `${emberDriftB} 17s ease-in-out infinite`,
        }}
      />
    </>
  );
}

export function MainMenu({ onStart, musicVolume, onMusicVolumeChange }: {
  onStart: (playerClass: PlayerClass) => void;
  musicVolume: number;
  onMusicVolumeChange: (volume: number) => void;
}) {
  const [view, setView] = useState<View>("home");
  const [selected, setSelected] = useState<PlayerClass>("warrior");

  if (view === "home") {
    return (
      <Box sx={screenSx}>
        <Embers />
        <Box sx={{ position: "relative", px: { xs: 2, sm: 4 }, py: 1.5 }}>
          <Box sx={{ position: "absolute", left: "12%", right: "12%", top: 0, height: "1px", background: "linear-gradient(90deg, transparent, #e3ad63, transparent)" }} />
          <Typography variant="h1" sx={{
            fontSize: { xs: 34, sm: 48, md: 56 }, letterSpacing: { xs: 1, sm: 2 },
            textShadow: "0 4px 24px rgba(227,173,99,.25)",
          }}>Dungeon Crawler</Typography>
          <Typography variant="overline" sx={{ display: "block", color: "primary.light", letterSpacing: 5, mt: .5 }}>A Maldição dos Andares</Typography>
          <Box sx={{ position: "absolute", left: "12%", right: "12%", bottom: 0, height: "1px", background: "linear-gradient(90deg, transparent, #e3ad63, transparent)" }} />
        </Box>
        <Stack spacing={1.5} sx={{ width: { xs: "80vw", sm: 300 } }}>
          <Button variant="contained" color="primary" size="large" data-action="play" onClick={() => setView("class-select")}>Jogar</Button>
          <Button variant="outlined" size="large" data-action="view-controls" onClick={() => setView("controls")}>Controles</Button>
          <Button variant="outlined" size="large" data-action="view-settings" onClick={() => setView("settings")}>Configurações</Button>
          <Button variant="outlined" size="large" data-action="view-credits" onClick={() => setView("credits")}>Créditos</Button>
        </Stack>
      </Box>
    );
  }

  if (view === "class-select") {
    return (
      <Box sx={screenWithHeaderSx}>
        <Embers />
        <Stack direction="row" spacing={2} sx={headerSx}>
          <Button variant="text" data-action="back" onClick={() => setView("home")}>Voltar</Button>
          <Typography variant="h2" sx={{ fontSize: 26 }}>Escolha sua classe</Typography>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, gap: 2.5, width: "100%", maxWidth: 700 }}>
          {(Object.keys(CLASS_INFO) as PlayerClass[]).map((playerClass) => {
            const info = CLASS_INFO[playerClass];
            const isSelected = playerClass === selected;
            return (
              <Card
                key={playerClass}
                sx={{
                  borderColor: isSelected ? "primary.main" : "divider",
                  boxShadow: isSelected ? "0 0 0 1px rgba(227, 173, 99, 0.35), 0 8px 24px rgba(227, 173, 99, 0.12)" : "none",
                  transition: "transform 180ms ease, border-color 180ms ease",
                  "&:hover": { transform: "translateY(-3px)", borderColor: isSelected ? "primary.main" : "primary.dark" },
                }}
              >
                <CardActionArea
                  data-select-class={playerClass}
                  aria-pressed={isSelected}
                  onClick={() => setSelected(playerClass)}
                  sx={{ p: 2.5, alignItems: "stretch" }}
                >
                  <CardContent sx={{ p: 0, textAlign: "left" }}>
                    <Box sx={{
                      height: { xs: 220, sm: 250 }, border: "1px solid", borderColor: "divider", borderRadius: 2, mb: 2,
                      overflow: "hidden",
                      background: playerClass === "mage"
                        ? "radial-gradient(ellipse at 50% 45%, #33424f, #12201d 78%)"
                        : "radial-gradient(ellipse at 50% 45%, #494537, #12201d 78%)",
                    }}>
                      <Box component="img" src={info.portrait} alt={`Modelo 3D do ${info.label}`} width={640} height={800}
                        draggable={false} sx={{ display: "block", width: "100%", height: "100%", objectFit: "contain", p: 1, filter: "drop-shadow(0 10px 10px #0007)" }} />
                    </Box>
                    <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                      <Typography variant="h3" sx={{ fontSize: 21 }}>{info.label}</Typography>
                      {isSelected && <Chip label="Selecionado" size="small" color="primary" />}
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{info.tagline}</Typography>
                  </CardContent>
                </CardActionArea>
              </Card>
            );
          })}
        </Box>
        <Button variant="contained" color="primary" size="large" data-action="confirm" sx={{ width: { xs: "80vw", sm: 300 } }} onClick={() => onStart(selected)}>
          Começar
        </Button>
      </Box>
    );
  }

  const title = view === "controls" ? "Controles" : view === "settings" ? "Configurações" : "Créditos";
  return (
    <Box sx={screenWithHeaderSx}>
      <Embers />
      <Stack direction="row" spacing={2} sx={headerSx}>
        <Button variant="text" data-action="back" onClick={() => setView("home")}>Voltar</Button>
        <Typography variant="h2" sx={{ fontSize: 26 }}>{title}</Typography>
      </Stack>
      {view === "controls" ? (
        <List sx={{
          width: { xs: "90vw", sm: "min(760px, 90vw)" },
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: { xs: 0.75, sm: 1.25 },
          p: 0,
          alignSelf: "center",
        }}>
          {CONTROLS.map((item) => (
            <ListItem
              key={item.key}
              sx={{
                minWidth: 0,
                minHeight: { xs: 58, sm: 54 },
                px: { xs: 1, sm: 1.5 },
                py: 0.75,
                bgcolor: "rgba(22,34,28,.88)",
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                display: "flex",
                flexDirection: { xs: "column", sm: "row" },
                alignItems: { xs: "flex-start", sm: "center" },
                justifyContent: { xs: "center", sm: "space-between" },
                gap: { xs: 0.25, sm: 1 },
                textAlign: "left",
              }}
            >
              <Typography color="primary.main" sx={{ fontWeight: 700, fontSize: { xs: 12, sm: 14 }, lineHeight: 1.2 }}>{item.key}</Typography>
              <Typography variant="body2" sx={{ fontSize: { xs: 11, sm: 13 }, lineHeight: 1.25, color: "text.secondary" }}>{item.action}</Typography>
            </ListItem>
          ))}
        </List>
      ) : view === "settings" ? (
        <MusicVolumeControl volume={musicVolume} onChange={onMusicVolumeChange} />
      ) : (
        <Typography color="text.secondary" sx={{ maxWidth: 440 }}>
          Dungeon Crawler 3D é um projeto acadêmico desenvolvido em equipe, com TypeScript, Three.js, React, MUI e Vite.
        </Typography>
      )}
    </Box>
  );
}
