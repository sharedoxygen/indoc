import { Box, LinearProgress } from "@mui/material";
import Logo, { SharedOxygen } from "./Logo";

export default function LoadingScreen() {
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "grid",
        placeContent: "center",
        justifyItems: "center",
        gap: 3,
      }}
    >
      <Logo size="large" />
      <LinearProgress
        aria-label="Loading inDoc"
        sx={{ width: 180, height: 3, borderRadius: 1 }}
      />
      <SharedOxygen compact />
    </Box>
  );
}
