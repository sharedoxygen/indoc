import { alpha, createTheme } from "@mui/material/styles";
import type { PaletteMode } from "@mui/material";

export const researchBannerColors = {
  background: { light: "#0d2544", dark: "#101f36" },
  label: "#a2d2ff",
  accent: "#62bdff",
} as const;

export function createAppTheme(mode: PaletteMode) {
  const dark = mode === "dark";
  const ink = dark ? "#f8fafc" : "#0f172a";
  const secondaryText = dark ? "#aebdd1" : "#52637b";
  const divider = dark ? "#293950" : "#dfe6ef";
  const paper = dark ? "#121e31" : "#ffffff";
  const blue = dark ? "#85baff" : "#2563eb";
  const shadow = dark
    ? "0 3px 10px #02061729"
    : "0 2px 5px #16386508, 0 1px 2px #16386504";

  return createTheme({
    palette: {
      mode,
      primary: dark
        ? {
            main: blue,
            light: "#bfdbfe",
            dark: "#60a5fa",
            contrastText: "#08152b",
          }
        : {
            main: blue,
            light: "#60a5fa",
            dark: "#1d4ed8",
            contrastText: "#fff",
          },
      secondary: { main: dark ? "#fdba74" : "#c2540a" },
      success: { main: dark ? "#43d3a0" : "#098364" },
      warning: { main: dark ? "#fbbf54" : "#b76a06" },
      error: { main: dark ? "#ff8890" : "#cf334c" },
      info: { main: dark ? "#5ed7f5" : "#087fa8" },
      text: { primary: ink, secondary: secondaryText },
      background: { default: dark ? "#0a1322" : "#f5f8fc", paper },
      divider,
    },
    typography: {
      fontFamily:
        '"Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      h1: {
        fontSize: "1.875rem",
        fontWeight: 680,
        lineHeight: 1.2,
        letterSpacing: "-0.04em",
      },
      h2: {
        fontSize: "1.5rem",
        fontWeight: 660,
        lineHeight: 1.3,
        letterSpacing: "-0.035em",
      },
      h3: {
        fontSize: "1.25rem",
        fontWeight: 650,
        lineHeight: 1.3,
        letterSpacing: "-0.025em",
      },
      h4: {
        fontSize: "1.125rem",
        fontWeight: 650,
        lineHeight: 1.4,
        letterSpacing: "-0.02em",
      },
      h5: {
        fontSize: "1rem",
        fontWeight: 630,
        lineHeight: 1.4,
        letterSpacing: "-0.015em",
      },
      h6: {
        fontSize: "0.9375rem",
        fontWeight: 620,
        lineHeight: 1.4,
        letterSpacing: "-0.01em",
      },
      body1: { fontSize: "0.9375rem", lineHeight: 1.6 },
      body2: { fontSize: "0.875rem", lineHeight: 1.5 },
      caption: { fontSize: "0.8125rem", lineHeight: 1.5 },
      button: {
        fontWeight: 600,
        textTransform: "none",
        letterSpacing: "-0.01em",
      },
    },
    shape: { borderRadius: 6 },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: { colorScheme: mode },
          "a:focus-visible, .MuiButtonBase-root.Mui-focusVisible": {
            outline: `2px solid ${blue}`,
            outlineOffset: 2,
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: 8, padding: "8px 16px", fontSize: "0.875rem" },
          sizeLarge: {
            fontSize: "0.9375rem",
            padding: "11px 20px",
            borderRadius: 10,
          },
          containedPrimary: {
            boxShadow: `inset 0 1px 0 #ffffff29, 0 3px 7px ${alpha(blue, dark ? 0.06 : 0.16)}`,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: "none", border: `1px solid ${divider}` },
          elevation1: { boxShadow: shadow },
        },
      },
      MuiCard: {
        styleOverrides: { root: { borderRadius: 12, boxShadow: shadow } },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: paper,
            color: ink,
            border: 0,
            boxShadow: "none",
          },
        },
      },
      MuiDrawer: {
        styleOverrides: { paper: { backgroundColor: paper, border: 0 } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            margin: "2px 6px",
            "&.Mui-selected": {
              color: dark ? "#aed1ff" : "#164ec6",
              backgroundColor: alpha(blue, dark ? 0.15 : 0.09),
              "&:hover": { backgroundColor: alpha(blue, dark ? 0.22 : 0.13) },
            },
            "&:hover": { backgroundColor: alpha(secondaryText, 0.07) },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 6, fontWeight: 520, fontSize: "0.75rem" },
        },
      },
      MuiTextField: { defaultProps: { variant: "filled" } },
      MuiFilledInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: alpha(secondaryText, 0.08),
            "&:hover": { backgroundColor: alpha(secondaryText, 0.12) },
            "&::before, &::after": { display: "none" },
            "&.Mui-focused": { boxShadow: `inset 0 0 0 2px ${blue}` },
            "&.Mui-error": {
              boxShadow: `inset 0 0 0 2px ${dark ? "#ff8890" : "#cf334c"}`,
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: dark ? "#40516a" : "#cbd5e1",
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: secondaryText,
            },
            "&.Mui-focused": { boxShadow: `0 0 0 3px ${alpha(blue, 0.14)}` },
          },
        },
      },
    },
  });
}

export const theme = createAppTheme("light");
