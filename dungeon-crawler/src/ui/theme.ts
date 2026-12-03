import { createTheme } from "@mui/material/styles";

const fontDisplay = "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', serif";

export const theme = createTheme({
  palette: {
    mode: "dark",
    background: { default: "#131e26", paper: "#16221c" },
    primary: { main: "#e3ad63", light: "#f3c583", contrastText: "#241506" },
    secondary: { main: "#4a7d58", contrastText: "#e6e9e5" },
    error: { main: "#d1554a" },
    info: { main: "#5b8fd6" },
    success: { main: "#7fae5a" },
    text: { primary: "#e6e9e5", secondary: "#93a69c" },
    divider: "#3a4d44",
  },
  typography: {
    fontFamily: "system-ui, sans-serif",
    h1: { fontFamily: fontDisplay, fontWeight: 700 },
    h2: { fontFamily: fontDisplay, fontWeight: 700 },
    h3: { fontFamily: fontDisplay, fontWeight: 700 },
    button: { textTransform: "none", fontWeight: 600 },
  },
  shape: { borderRadius: 9 },
  components: {
    MuiButton: {
      defaultProps: { disableRipple: true, disableElevation: true },
      styleOverrides: {
        root: {
          padding: "11px 18px",
          border: "1px solid #3a4d44",
          fontSize: "0.95rem",
        },
        outlined: { borderColor: "#3a4d44" },
        text: { border: "1px solid transparent" },
      },
      variants: [
        {
          props: { variant: "contained", color: "primary" },
          style: {
            backgroundImage: "linear-gradient(180deg, #f3c583, #e3ad63)",
            transition: "box-shadow 160ms ease",
            "&:hover": { boxShadow: "0 0 14px rgba(243, 197, 131, 0.45)" },
          },
        },
        {
          props: { variant: "contained", color: "secondary" },
          style: { backgroundImage: "linear-gradient(180deg, #4a7d58, #35573f)", borderColor: "#6aa479" },
        },
      ],
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          backgroundImage:
            "linear-gradient(135deg, rgba(227,173,99,.055), transparent 35%), linear-gradient(180deg, #1c2d25, #111b18)",
          border: "1px solid #536d5d",
          boxShadow: "0 24px 80px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255,255,255,.035)",
          backdropFilter: "blur(14px)",
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: {
          height: 14,
          borderRadius: 999,
          backgroundColor: "rgba(0, 0, 0, 0.55)",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          boxShadow: "inset 0 1px 3px rgba(0, 0, 0, 0.6)",
        },
        bar: {
          borderRadius: 999,
          boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -2px 3px rgba(0, 0, 0, 0.25)",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: "linear-gradient(180deg, #1c2d25, #16221c)",
          border: "1px solid #3a4d44",
        },
      },
    },
  },
});
