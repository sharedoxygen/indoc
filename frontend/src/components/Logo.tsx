import { Box, Link } from "@mui/material";

interface LogoProps {
  size?: "small" | "medium" | "large";
  showText?: boolean;
  variant?: "full" | "icon" | "text";
}

const sizes = {
  small: { icon: 28, text: 21 },
  medium: { icon: 36, text: 26 },
  large: { icon: 48, text: 34 },
};

export default function Logo({
  size = "medium",
  showText = true,
  variant = "full",
}: LogoProps) {
  const { icon, text } = sizes[size];
  const wordmark = variant === "text" || (variant === "full" && showText);

  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 1.15,
        lineHeight: 1,
      }}
    >
      {variant !== "text" && (
        <img
          src="/favicon.svg"
          width={icon}
          height={icon}
          alt={wordmark ? "" : "inDoc"}
        />
      )}
      {wordmark && (
        <Box
          component="span"
          sx={{ fontSize: text, fontWeight: 760, letterSpacing: "-0.055em" }}
        >
          inDoc
        </Box>
      )}
    </Box>
  );
}

export function SharedOxygen({
  compact = false,
  iconOnly = false,
}: {
  compact?: boolean;
  iconOnly?: boolean;
}) {
  const size = compact ? 30 : 38;
  return (
    <Link
      href="https://www.sharedoxygen.com/"
      aria-label="Shared Oxygen"
      title={iconOnly ? "Shared Oxygen" : undefined}
      target="_blank"
      rel="noopener noreferrer"
      color="inherit"
      underline="none"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 1.25,
        fontSize: compact ? 15 : 19,
        fontWeight: 630,
        letterSpacing: "-0.035em",
        "&:hover": { textDecoration: "underline", textUnderlineOffset: "4px" },
      }}
    >
      <Box
        component="img"
        src="/shared-oxygen.webp"
        width={size}
        height={size}
        alt=""
        sx={{
          borderRadius: "50%",
          boxShadow: "0 0 0 1px #94b9ec66, 0 2px 6px #05183924",
        }}
      />
      {!iconOnly && "Shared Oxygen"}
    </Link>
  );
}
