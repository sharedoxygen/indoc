import { useEffect, useState } from "react";
import { Button, Collapse, Paper } from "@mui/material";
import { ExpandMore } from "@mui/icons-material";
import type { AgentStreamState } from "../../hooks/useAgentStream";
import AgentInstrumentCluster from "./AgentInstrumentCluster";
import AgentTheaterScene from "./AgentTheaterScene";

interface AgentTheaterProps extends AgentStreamState {
  reasoningOpen: boolean;
  onToggleReasoning: () => void;
}

export default function AgentTheater({
  reasoningOpen,
  onToggleReasoning,
  ...stream
}: AgentTheaterProps) {
  const { status, startedAt, finishedAt } = stream;
  const live = status === "running" || status === "connecting";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!live) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [live, startedAt]);

  const end = live ? now : finishedAt;
  const elapsed = startedAt && end ? Math.max(0, end - startedAt) / 1000 : null;
  return (
    <Paper sx={{ borderRadius: 2, overflow: "hidden" }}>
      <AgentInstrumentCluster
        stream={stream}
        elapsed={elapsed}
        headerAction={
          <Button
            size="small"
            onClick={onToggleReasoning}
            aria-expanded={reasoningOpen}
            aria-controls="research-reasoning"
            endIcon={
              <ExpandMore
                sx={{ transform: reasoningOpen ? "rotate(180deg)" : "none" }}
              />
            }
          >
            Activity
          </Button>
        }
      />
      <Collapse in={reasoningOpen} unmountOnExit>
        <AgentTheaterScene stream={stream} />
      </Collapse>
    </Paper>
  );
}
