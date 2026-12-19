import { LinearProgress, Typography, useMediaQuery } from "@mui/material";

export const ChatLoadingAnimation = ({ label }: { label: string }) => {
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  if (reduceMotion) {
    return (
      <Typography
        role="status"
        variant="caption"
        color="text.secondary"
        sx={{ px: 1.5, py: 0.5 }}
      >
        {label}…
      </Typography>
    );
  }

  return (
    <LinearProgress
      aria-label={label}
      variant="indeterminate"
      sx={{
        height: 3,
        flexShrink: 0,
        bgcolor: "action.hover",
        "& .MuiLinearProgress-bar": { bgcolor: "text.secondary" },
      }}
    />
  );
};

export default ChatLoadingAnimation;
