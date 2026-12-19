import { Box, Typography } from "@mui/material";

export function parseDependencyStatus(value: unknown) {
  const head =
    typeof value === "string"
      ? value.split(":", 1)[0].trim().toLowerCase()
      : "";
  switch (head) {
    case "healthy":
    case "ok":
    case "up":
      return { label: "Healthy", color: "success" } as const;
    case "degraded":
    case "warning":
    case "warn":
      return { label: "Degraded", color: "warning" } as const;
    case "down":
      return { label: "Down", color: "error" } as const;
    case "unhealthy":
    case "error":
    case "failed":
      return { label: "Unhealthy", color: "error" } as const;
    default:
      return { label: "Unknown", color: "default" } as const;
  }
}

export function dependencyHealth(
  dependencies?: Record<string, unknown> | null,
) {
  const rows = Object.entries(dependencies ?? {}).map(([name, value]) => {
    // Both probes may append an exception instead of a plain HTTP status.
    const code =
      typeof value === "string" &&
      value.match(/^[^:]+:\s*(?:status\s+)?([1-5]\d\d)\s*$/i)?.[1];
    return { name, ...parseDependencyStatus(value), code };
  });
  return {
    rows,
    healthy: rows.filter((row) => row.label === "Healthy").length,
    total: rows.length,
  };
}

export function DependencyRows({
  rows,
}: Pick<ReturnType<typeof dependencyHealth>, "rows">) {
  return (
    <Box component="dl" sx={{ m: 0 }}>
      {rows.map(({ name, label, color, code }) => (
        <Box
          key={name}
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            borderTop: 1,
            borderColor: "divider",
            py: 1.25,
            "&:last-child": { pb: 0 },
          }}
        >
          <Typography
            component="dt"
            sx={{
              fontSize: 14,
              fontWeight: 550,
              textTransform: "capitalize",
              overflowWrap: "anywhere",
            }}
          >
            {name.replace(/_/g, " ")}
          </Typography>
          <Box
            component="dd"
            sx={{
              m: 0,
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              alignItems: "center",
              columnGap: 1.5,
            }}
          >
            {code && (
              <Typography variant="body2" color="text.secondary">
                HTTP {code}
              </Typography>
            )}
            <Typography
              component="span"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                fontSize: 14,
                color: color === "default" ? "text.secondary" : "text.primary",
                "&::before": {
                  content: '""',
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  bgcolor:
                    color === "default" ? "text.disabled" : `${color}.main`,
                },
              }}
            >
              {label}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
}
