import type { ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { AgentStreamState } from "../../hooks/useAgentStream";
import { PrecisionDial, scaleLimit } from "../instruments";
import { actionLabel, INSTRUMENT_HELP } from "./agentHelp";

interface ClusterProps {
  stream: AgentStreamState;
  elapsed: number | null;
  headerAction: ReactNode;
}

function duration(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export default function AgentInstrumentCluster({
  stream,
  elapsed,
  headerAction,
}: ClusterProps) {
  const { status, steps, maxSteps, activeAction, phase, tools, iterations } =
    stream;
  // The API emits finish as a terminal event, not a tool step.
  const catalog = new Set(tools.filter((tool) => tool !== "finish"));
  const used = new Set(
    steps.map((step) => step.action).filter((tool) => catalog.has(tool)),
  );
  const count = Math.max(steps.length, iterations);
  const budget = maxSteps ? (count * 100) / maxSteps : null;
  const coverage = catalog.size ? (used.size * 100) / catalog.size : null;
  const pace = elapsed != null && elapsed > 0 ? (count * 60) / elapsed : null;
  const phaseLabel =
    phase === "tool"
      ? actionLabel(activeAction)
      : status === "idle" && stream.startedAt
        ? "Stopped"
        : phase;
  const dial = { size: 118, layout: "inline" } as const;

  return (
    <Box
      sx={{ containerType: "inline-size", px: { xs: 1.5, sm: 2.5 }, py: 1.25 }}
    >
      <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
        <Typography
          role="status"
          sx={{
            "&::first-letter": { textTransform: "uppercase" },
            fontWeight: 630,
            color: status === "error" ? "error.main" : "text.primary",
          }}
        >
          {phaseLabel}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ mr: "auto", fontVariantNumeric: "tabular-nums" }}
        >
          Elapsed {duration(elapsed)} · {count} of {maxSteps} steps
        </Typography>
        {headerAction}
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          py: 1,
          gap: 1,
          "& > :not(:first-of-type)": { borderLeft: 1, borderColor: "divider" },
          "@container (max-width: 600px)": {
            gridTemplateColumns: "1fr",
            "& > :not(:first-of-type)": { borderLeft: 0 },
            "& > div": { justifyContent: "flex-start", gap: 3 },
          },
        }}
      >
        <PrecisionDial
          {...dial}
          label="Step budget"
          value={budget}
          status="idle"
          help={INSTRUMENT_HELP.budget}
        />
        <PrecisionDial
          {...dial}
          label="Steps / min"
          value={pace}
          max={scaleLimit(pace, 10)}
          unit=""
          status="active"
          help={INSTRUMENT_HELP.tempo}
        />
        <PrecisionDial
          {...dial}
          label="Tools used"
          value={coverage}
          status="ok"
          subtitle={
            catalog.size ? `${used.size} of ${catalog.size} tools` : undefined
          }
          help={INSTRUMENT_HELP.coverage}
        />
      </Box>
    </Box>
  );
}
