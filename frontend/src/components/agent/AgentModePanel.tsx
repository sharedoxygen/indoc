import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Paper,
  Popover,
  Slider,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  ArrowForward as RunIcon,
  EditNoteOutlined as EditIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  History as HistoryIcon,
  SpeedOutlined as TelemetryIcon,
  Stop as StopIcon,
  Tune as AdvancedIcon,
} from "@mui/icons-material";
import { useResearchDesk } from "../../hooks/useAgentStream";
import {
  clearBriefs,
  draftQuestion,
  hideObjective,
  runResearch,
  setDraftGoal,
  setMaxSteps,
  stopResearch,
} from "../../research/researchDeskSession";
import AgentTheater from "./AgentTheater";
import BriefBoard, { type AgentRunRecord } from "./BriefBoard";
import { AGENT_HELP } from "./agentHelp";

export type { AgentRunRecord };

interface AgentModePanelProps {
  onAskFollowUp?: (run: AgentRunRecord) => void;
  onOpenHistory?: () => void;
  scopeControls?: React.ReactNode;
  sourcePicker: React.ReactNode;
  sourceNames?: ReadonlyMap<string, string>;
}

export const AgentModePanel: React.FC<AgentModePanelProps> = ({
  onAskFollowUp,
  onOpenHistory,
  scopeControls,
  sourcePicker,
  sourceNames,
}) => {
  const desk = useResearchDesk();
  const { stream: agent, documentIds, maxSteps, priorRuns } = desk;
  const draftGoal = draftQuestion(desk);
  const running = agent.status === "running" || agent.status === "connecting";

  const [advancedAnchor, setAdvancedAnchor] = useState<HTMLElement | null>(
    null,
  );
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const objectiveRef = useRef<HTMLTextAreaElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);

  // A committed answer already has a stable ID and timestamp. Only older
  // snapshots can have a final answer without a corresponding session record.
  const boardRuns = useMemo(() => {
    if (
      !agent.finalAnswer ||
      desk.lastHandledKey ||
      priorRuns.some(
        (r) => r.goal === agent.goal && r.answer === agent.finalAnswer,
      )
    ) {
      return priorRuns;
    }
    const latest: AgentRunRecord = {
      id: "live",
      goal: agent.goal,
      answer: agent.finalAnswer,
      at: agent.startedAt ? new Date(agent.startedAt).toISOString() : "",
      steps: agent.steps.length || agent.iterations,
    };
    return [latest, ...priorRuns];
  }, [
    agent.finalAnswer,
    agent.goal,
    agent.startedAt,
    agent.steps.length,
    agent.iterations,
    desk.lastHandledKey,
    priorRuns,
  ]);

  const composing =
    !running && (desk.objectiveState === "editing" || !boardRuns.length);
  const showComposer = composing || running;
  const canRun =
    draftGoal.trim().length >= 3 && documentIds.length > 0 && !running;

  const handleLaunch = () => {
    if (!canRun) return;
    void runResearch({ goal: draftGoal.trim(), documentIds, maxSteps });
  };

  const editObjective = (goal?: string) => {
    setDraftGoal(goal ?? draftGoal);
    requestAnimationFrame(() => {
      objectiveRef.current?.focus();
      objectiveRef.current?.select();
    });
  };

  useEffect(() => {
    setTelemetryOpen(false);
    setReasoningOpen(false);
    if (running) setAdvancedAnchor(null);
    if (workspaceRef.current) workspaceRef.current.scrollTop = 0;
  }, [running, composing]);

  return (
    <Box
      ref={workspaceRef}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minWidth: 0,
        gap: 2,
        mx: "auto",
        maxWidth: composing ? 1060 : undefined,
        // A wrapped dial row or an open trace can exceed a short viewport.
        // Scroll the workspace rather than shrinking the reader to zero.
        overflow: "auto",
      }}
    >
      <Paper
        component="section"
        variant="outlined"
        aria-label="Research controls"
        sx={{
          flexShrink: 0,
          borderRadius: 2,
          p: composing ? { xs: 1.75, sm: 3 } : 1.25,
          display: "flex",
          flexDirection: "column",
          containerType: "inline-size",
          "& > .MuiStack-root": {
            "& .MuiButton-root": { fontSize: 14, px: 1.25, py: 0.75 },
            "@container (max-width: 660px)": {
              "& .MuiButton-root": { px: 0.875 },
            },
            "@container (max-width: 350px)": {
              "& .MuiButton-startIcon": { display: "none" },
            },
          },
        }}
      >
        {showComposer && (
          <Stack
            direction="row"
            alignItems="flex-start"
            gap={1}
            sx={{
              mb: composing ? 0 : 0.75,
              flexWrap: { xs: "wrap", sm: "nowrap" },
              justifyContent: "flex-end",
            }}
          >
            <TextField
              inputRef={objectiveRef}
              inputProps={{
                "aria-label": "Research objective",
                maxLength: 2000,
              }}
              variant="outlined"
              size="small"
              fullWidth
              multiline
              maxRows={5}
              placeholder="Ask about your documents…"
              value={running ? agent.goal : draftGoal}
              onChange={(e) => setDraftGoal(e.target.value)}
              disabled={running}
              sx={{
                "& .MuiInputBase-root": {
                  fontSize: { xs: 16, sm: 17 },
                  lineHeight: 1.5,
                },
                "& .MuiInputBase-input": { py: 0.5 },
                "& textarea::placeholder": {
                  color: "text.secondary",
                  opacity: 1,
                },
                "& textarea.Mui-disabled": {
                  WebkitTextFillColor: "currentColor",
                  color: "text.primary",
                },
              }}
            />
            {running ? (
              <Tooltip title={AGENT_HELP.abort} describeChild>
                <Button
                  variant="outlined"
                  startIcon={<StopIcon />}
                  onClick={stopResearch}
                  sx={{ flexShrink: 0, minHeight: 41 }}
                >
                  Stop
                </Button>
              </Tooltip>
            ) : (
              <Tooltip
                title={
                  draftGoal.trim().length < 3
                    ? AGENT_HELP.missionGoal
                    : !documentIds.length
                      ? "Select at least one document first"
                      : ""
                }
                describeChild
                disableInteractive
              >
                <Box
                  component="span"
                  sx={{ flexShrink: 0, width: { xs: "100%", sm: "auto" } }}
                >
                  <Button
                    variant="contained"
                    endIcon={<RunIcon />}
                    onClick={handleLaunch}
                    disabled={!canRun}
                    sx={{ minHeight: 47, minWidth: 154, width: "100%" }}
                  >
                    Create brief
                  </Button>
                </Box>
              </Tooltip>
            )}
          </Stack>
        )}
        <Stack
          direction="row"
          flexWrap="wrap"
          justifyContent="space-between"
          gap={0.5}
          sx={{
            ...(composing && { order: -1, mb: 1.5, alignItems: "center" }),
            "@container (max-width: 660px)": {
              "& > .MuiStack-root": {
                width: "100%",
                justifyContent: "space-between",
              },
            },
          }}
        >
          <Stack direction="row" flexWrap="wrap" alignItems="center" gap={0.5}>
            {composing && (
              <Typography
                variant="h3"
                component="h1"
                sx={{ "@container (max-width: 300px)": { fontSize: 17 } }}
              >
                Research question
              </Typography>
            )}
            {composing && boardRuns.length > 0 && (
              <Button onClick={hideObjective}>Back to briefs</Button>
            )}
            {!showComposer && (
              <Button
                variant="contained"
                startIcon={<EditIcon />}
                onClick={() => editObjective()}
              >
                New research
              </Button>
            )}
            {!showComposer && scopeControls}
          </Stack>
          <Stack direction="row" flexWrap="wrap" alignItems="center" gap={0.5}>
            {composing && (
              <Button
                startIcon={<AdvancedIcon />}
                onClick={(e) => setAdvancedAnchor(e.currentTarget)}
                aria-expanded={Boolean(advancedAnchor)}
                aria-controls={advancedAnchor ? "research-settings" : undefined}
                sx={{
                  color: advancedAnchor ? "primary.main" : "text.secondary",
                }}
              >
                Advanced
              </Button>
            )}
            {onOpenHistory && (
              <Tooltip
                title={AGENT_HELP.followUpHistory}
                describeChild
                disableInteractive
              >
                <Button
                  onClick={onOpenHistory}
                  startIcon={<HistoryIcon />}
                  sx={{ color: "text.primary" }}
                >
                  Follow-ups
                </Button>
              </Tooltip>
            )}
            {!composing && agent.startedAt != null && (
              <Button
                startIcon={<TelemetryIcon />}
                endIcon={telemetryOpen ? <CollapseIcon /> : <ExpandIcon />}
                onClick={() => setTelemetryOpen((open) => !open)}
                aria-expanded={telemetryOpen}
                aria-controls="run-telemetry"
                sx={{
                  color:
                    telemetryOpen || running
                      ? "primary.main"
                      : "text.secondary",
                  bgcolor: telemetryOpen ? "action.selected" : "transparent",
                }}
              >
                {running ? "Research in progress" : "Run progress"}
              </Button>
            )}
          </Stack>
        </Stack>

        {showComposer && agent.error && draftGoal.trim() === agent.goal && (
          <Alert
            severity="error"
            sx={{ mt: 1, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
          >
            <AlertTitle>Run failed</AlertTitle>
            {agent.stoppedReason === "stream_ended"
              ? "The connection closed before your brief was ready. Please try again."
              : "We couldn’t finish your brief. Check the selected documents and try again."}
          </Alert>
        )}
        <Box
          id="run-telemetry"
          hidden={!telemetryOpen}
          sx={{
            mt: 1.25,
            mx: -1.25,
            mb: -1.25,
            borderTop: 1,
            borderColor: "divider",
            overflowWrap: "anywhere",
            "& > .MuiPaper-root": {
              border: 0,
              borderRadius: "0 0 12px 12px",
              boxShadow: "none",
            },
            "& #research-reasoning": { maxHeight: "min(42dvh, 360px)" },
          }}
        >
          {telemetryOpen && (
            <>
              {!running && agent.goal && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ pt: 1.25, px: 1.5 }}
                >
                  Latest run: {agent.goal}
                </Typography>
              )}
              <AgentTheater
                {...agent}
                reasoningOpen={reasoningOpen}
                onToggleReasoning={() => setReasoningOpen((open) => !open)}
              />
            </>
          )}
        </Box>
      </Paper>

      <Popover
        id="research-settings"
        open={Boolean(advancedAnchor)}
        anchorEl={advancedAnchor}
        onClose={() => setAdvancedAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        PaperProps={{ sx: { p: 2.5, width: 320, borderRadius: 2 } }}
      >
        <Typography id="step-limit" variant="h6">
          Max reasoning steps: {maxSteps}
        </Typography>
        <Slider
          aria-labelledby="step-limit"
          value={maxSteps}
          min={1}
          max={12}
          step={1}
          marks
          valueLabelDisplay="auto"
          onChange={(_, value) => setMaxSteps(value as number)}
          disabled={running}
        />
        <Typography variant="body2" color="text.secondary">
          {AGENT_HELP.maxSteps}
        </Typography>
      </Popover>

      {composing ? (
        <Paper
          component="section"
          sx={{ p: { xs: 1.75, sm: 3 }, borderRadius: 2 }}
        >
          <Typography component="h2" variant="h3" sx={{ mb: 2 }}>
            Choose documents
          </Typography>
          {sourcePicker}
        </Paper>
      ) : (
        <Box
          sx={{ flex: 1, minHeight: "clamp(280px, 100%, 360px)", minWidth: 0 }}
        >
          <BriefBoard
            runs={boardRuns}
            sourceNames={sourceNames}
            focusRunId={desk.focusRunId ?? boardRuns[0]?.id}
            onAskFollowUp={onAskFollowUp}
            onReuseGoal={editObjective}
            onClear={clearBriefs}
            liveGoal={running ? agent.goal : null}
          />
        </Box>
      )}
    </Box>
  );
};

export default AgentModePanel;
