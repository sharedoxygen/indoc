import { Box, Stack, Typography } from "@mui/material";
import type { AgentStreamState } from "../../hooks/useAgentStream";
import { actionLabel } from "./agentHelp";

export default function AgentTheaterScene({
  stream,
}: {
  stream: AgentStreamState;
}) {
  const { steps, activeAction, phase } = stream;
  return (
    <Box
      id="research-reasoning"
      component="section"
      aria-label="Run activity"
      tabIndex={0}
      sx={{
        borderTop: 1,
        borderColor: "divider",
        overflow: "auto",
        px: 2.5,
        py: 1.5,
      }}
    >
      {phase === "tool" && (
        <Typography color="primary" variant="body2">
          In progress: {actionLabel(activeAction)}
        </Typography>
      )}
      {!steps.length && (
        <Typography color="text.secondary" variant="body2">
          No completed steps yet.
        </Typography>
      )}
      {steps.map((step) => (
        <Stack key={step.step} direction="row" gap={2} sx={{ py: 0.75 }}>
          <Typography color="text.secondary" variant="body2">
            Step {step.step}
          </Typography>
          <Typography variant="body2" fontWeight={560}>
            {actionLabel(step.action)}
          </Typography>
        </Stack>
      ))}
    </Box>
  );
}
