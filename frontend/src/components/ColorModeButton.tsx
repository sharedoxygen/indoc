import { IconButton, Tooltip } from "@mui/material";
import { DarkModeOutlined, LightModeOutlined } from "@mui/icons-material";
import { useThemeMode } from "../contexts/ThemeContext";

export default function ColorModeButton() {
  const { mode, toggleColorMode } = useThemeMode();
  const dark = mode === "dark";
  const label = `Switch to ${dark ? "light" : "dark"} mode`;

  return (
    <Tooltip title={label}>
      <IconButton
        onClick={toggleColorMode}
        aria-label={label}
        color="inherit"
        sx={{ width: 40, height: 40 }}
      >
        {dark ? (
          <LightModeOutlined fontSize="small" />
        ) : (
          <DarkModeOutlined fontSize="small" />
        )}
      </IconButton>
    </Tooltip>
  );
}
