import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  ChatBubbleOutline as ChatIcon,
  CheckCircleOutline as CompleteIcon,
  ChevronLeft as PreviousIcon,
  ChevronRight as NextIcon,
  Close as CloseIcon,
  ContentCopy as CopyIcon,
  DeleteOutline as ClearIcon,
  FormatListBulleted as ListIcon,
  Replay as ReuseIcon,
  Search as SearchIcon,
  WarningAmber as PartialIcon,
} from "@mui/icons-material";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AGENT_HELP } from "./agentHelp";
import { Link } from "react-router-dom";
import { extractDocumentIds, numberedBrief } from "./briefAnswer";

export interface AgentRunRecord {
  id: string;
  goal: string;
  answer: string;
  at: string;
  steps: number;
}

interface BriefBoardProps {
  runs: AgentRunRecord[];
  focusRunId?: string | null;
  onAskFollowUp?: (run: AgentRunRecord) => void;
  onReuseGoal?: (goal: string) => void;
  onClear?: () => void;
  liveGoal?: string | null;
  sourceNames?: ReadonlyMap<string, string>;
}

function isPartial(answer: string) {
  return /could not complete|planning_failed|failed|error|unavailable/i.test(
    answer,
  );
}

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

type BriefStatusFilter = "all" | "complete" | "partial";

function matchesBriefFilter(
  run: AgentRunRecord,
  query: string,
  status: BriefStatusFilter,
): boolean {
  const partial = isPartial(run.answer);
  if (status === "complete" && partial) return false;
  if (status === "partial" && !partial) return false;
  const q = query.trim().toLowerCase();
  return (
    !q ||
    run.goal.toLowerCase().includes(q) ||
    run.answer.toLowerCase().includes(q)
  );
}

const markdownSx = {
  color: "text.primary",
  fontSize: { xs: 16, sm: 17 },
  lineHeight: 1.72,
  overflowWrap: "anywhere",
  "& > :first-child": { mt: 0 },
  "& > :last-child": { mb: 0 },
  "& p": { my: 1.75 },
  "& strong": { fontWeight: 680 },
  "& a": { color: "primary.main", textUnderlineOffset: "0.16em" },
  "& img": { maxWidth: "100%", height: "auto" },
  "& h1, & h2, & h3, & h4, & h5, & h6": {
    fontSize: 17,
    fontWeight: 660,
    letterSpacing: "-0.02em",
    lineHeight: 1.35,
    mt: 3,
    mb: 1,
  },
  "& h1": { fontSize: 23 },
  "& h2": { fontSize: 21 },
  "& h3": { fontSize: 19 },
  "& ul, & ol": { my: 1.5, pl: 3, "& li": { mb: 1 } },
  "& li::marker": { color: "primary.main", fontWeight: 650 },
  "& li > p": { my: 0.5 },
  "& blockquote": {
    mx: 0,
    my: 2,
    pl: 2,
    borderLeft: "3px solid",
    borderColor: "primary.main",
  },
  "& table": {
    width: "100%",
    borderCollapse: "collapse",
    my: 2,
    display: "block",
    overflowX: "auto",
  },
  "& th, & td": {
    minWidth: "7em",
    border: 1,
    borderColor: "divider",
    p: 1.25,
    verticalAlign: "top",
    fontSize: 16,
  },
  "& th": {
    fontWeight: 650,
    bgcolor: "background.default",
    overflowWrap: "normal",
  },
  "& pre": {
    p: 1.5,
    overflowX: "auto",
    bgcolor: "background.default",
    borderRadius: 1.5,
    border: 1,
    borderColor: "divider",
  },
  "& code": {
    fontFamily:
      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: "0.9em",
    color: "text.primary",
    px: 0.5,
    py: 0.15,
    borderRadius: 0.75,
    bgcolor: "action.hover",
    whiteSpace: "break-spaces",
    overflowWrap: "anywhere",
  },
  "& pre code": { p: 0, bgcolor: "transparent", whiteSpace: "pre" },
  "& hr": { border: 0, borderTop: 1, borderColor: "divider", my: 2.5 },
} as const;

function BriefMeta({ run }: { run: AgentRunRecord }) {
  const partial = isPartial(run.answer);
  return (
    <Stack
      direction="row"
      gap={1}
      alignItems="center"
      flexWrap="wrap"
      sx={{
        color: "text.secondary",
        fontSize: 13,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Stack direction="row" gap={0.5} alignItems="center">
        {partial ? (
          <PartialIcon color="warning" sx={{ fontSize: 16 }} />
        ) : (
          <CompleteIcon color="success" sx={{ fontSize: 16 }} />
        )}
        {partial ? "Partial" : "Complete"}
      </Stack>

      <time dateTime={run.at}>{formatWhen(run.at)}</time>
    </Stack>
  );
}

const BriefArticle = React.memo(function BriefArticle({
  run,
  sourceNames,
}: {
  run: AgentRunRecord;
  sourceNames?: ReadonlyMap<string, string>;
}) {
  const sourceIds = extractDocumentIds(run.answer);
  const sourcesRef = useRef<HTMLElement>(null);
  return (
    <Box
      component="article"
      aria-label={run.goal}
      tabIndex={0}
      sx={{
        flex: 1,
        minHeight: 0,
        overflow: "auto",
        overflowWrap: "anywhere",
        px: { xs: 2, sm: 3.5, lg: 4 },
        py: { xs: 2.5, sm: 3.5 },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: -2,
        },
      }}
    >
      <Box sx={{ maxWidth: "80ch", mx: "auto", fontSize: 17 }}>
        <Typography
          component="h1"
          variant="h2"
          sx={{ fontSize: { xs: 22, sm: 26 } }}
        >
          {run.goal}
        </Typography>
        <Stack
          direction="row"
          flexWrap="wrap"
          gap={1.5}
          alignItems="center"
          sx={{ mt: 1.25, mb: 3 }}
        >
          <BriefMeta run={run} />
          {Number.isFinite(run.steps) && (
            <Box
              component="details"
              sx={{
                fontSize: 13,
                color: "text.secondary",
                "& summary": { cursor: "pointer" },
              }}
            >
              <summary>Brief details</summary>
              {run.steps} completed {run.steps === 1 ? "step" : "steps"}
            </Box>
          )}
          {sourceIds.length > 0 && (
            <Button
              size="small"
              sx={{ p: 0, minWidth: 0, fontSize: 14 }}
              onClick={() => sourcesRef.current?.focus()}
            >
              {sourceIds.length} {sourceIds.length === 1 ? "source" : "sources"}
            </Button>
          )}
        </Stack>
        <Box sx={markdownSx}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              code({ node: _node, children, ...props }) {
                const match =
                  typeof children === "string" &&
                  /^Source (\d+)$/.exec(children);
                const id = match && sourceIds[Number(match[1]) - 1];
                if (!id) return <code {...props}>{children}</code>;
                return (
                  <Link to={`/document/${id}`} title={sourceNames?.get(id)}>
                    {children}
                  </Link>
                );
              },
            }}
          >
            {numberedBrief(run.answer, sourceIds)}
          </ReactMarkdown>
        </Box>
        {sourceIds.length > 0 && (
          <Box
            component="section"
            ref={sourcesRef}
            tabIndex={-1}
            aria-label="Sources"
            sx={{ mt: 4, pt: 2.5, borderTop: 1, borderColor: "divider" }}
          >
            <Typography component="h2" variant="h4" sx={{ mb: 1.5 }}>
              Sources · {sourceIds.length}
            </Typography>
            {sourceIds.map((id, index) => (
              <Stack
                key={id}
                direction="row"
                alignItems="baseline"
                gap={1}
                flexWrap="wrap"
                mb={1}
              >
                <Typography
                  sx={{ minWidth: 80, fontSize: 14, fontWeight: 600 }}
                >
                  Source {index + 1}
                </Typography>
                <Box
                  component={Link}
                  to={`/document/${id}`}
                  sx={{
                    fontSize: 15,
                    color: "primary.main",
                    textUnderlineOffset: 3,
                  }}
                >
                  {sourceNames?.get(id) || "Open document"}
                </Box>
              </Stack>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
});

// Use the space left by MainLayout, not the viewport, to decide when both fit.
const split = "@container briefs (min-width: 880px)";
const narrowOnly = { [split]: { display: "none" } };
const compactActions = "@container (max-width: 540px)";

export const BriefBoard: React.FC<BriefBoardProps> = ({
  runs,
  focusRunId,
  onAskFollowUp,
  onReuseGoal,
  onClear,
  liveGoal,
  sourceNames,
}) => {
  const [selectedId, setSelectedId] = useState(focusRunId);
  const [listOpen, setListOpen] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState("");
  const [filterQuery, setFilterQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<BriefStatusFilter>("all");
  const activeRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const filteredRuns = useMemo(
    () =>
      runs.filter((run) => matchesBriefFilter(run, filterQuery, statusFilter)),
    [runs, filterQuery, statusFilter],
  );
  const filterActive = Boolean(filterQuery.trim()) || statusFilter !== "all";
  const selected = runs.find((r) => r.id === selectedId) ?? runs[0];
  const position = filteredRuns.findIndex((run) => run.id === selected?.id);

  // Session focus is a request on arrival, not a lock on the newest brief.
  useEffect(() => {
    setSelectedId(focusRunId);
    setCopyFeedback("");
    setListOpen(false);
  }, [focusRunId]);

  useEffect(() => {
    const list = listRef.current;
    const active = activeRef.current;
    if (!list || !active) return;
    const bottom = active.offsetTop + active.offsetHeight;
    if (active.offsetTop < list.scrollTop) {
      list.scrollTop = active.offsetTop;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [selected?.id, listOpen, filteredRuns]);

  useEffect(() => {
    if (!copyFeedback) return;
    const timer = window.setTimeout(() => setCopyFeedback(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copyFeedback]);

  const handleCopy = async () => {
    try {
      const ids = extractDocumentIds(selected.answer);
      const sources = ids.map(
        (id, i) => `Source ${i + 1}: ${sourceNames?.get(id) || "Document"}`,
      );
      await navigator.clipboard.writeText(
        [
          `Objective: ${selected.goal}`,
          numberedBrief(selected.answer, ids),
          sources.join("\n"),
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
      setCopyFeedback("Copied");
    } catch {
      setCopyFeedback("Copy failed");
    }
  };

  const selectRun = (run: AgentRunRecord) => {
    setSelectedId(run.id);
    setCopyFeedback("");
    setListOpen(false);
  };

  const clearFilter = () => {
    setFilterQuery("");
    setStatusFilter("all");
  };

  if (!selected) {
    return (
      <Paper
        variant="outlined"
        sx={{
          height: "100%",
          display: "grid",
          placeItems: "center",
          p: 3,
          textAlign: "center",
          borderRadius: 2,
        }}
      >
        <Box role="status">
          <Typography component="h1" variant="h2" sx={{ mb: 1, fontSize: 26 }}>
            {liveGoal ? "Research in progress" : "No briefs yet"}
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ maxWidth: "42ch", fontSize: 16 }}
          >
            {liveGoal
              ? "Your brief will appear here when the research is complete."
              : "Your briefs stay here for this session."}
          </Typography>
        </Box>
      </Paper>
    );
  }

  return (
    <Box sx={{ height: "100%", container: "briefs / inline-size" }}>
      <Box
        sx={{
          display: "grid",
          height: "100%",
          gridTemplateRows: "minmax(0, 1fr)",
          gridTemplateColumns: "minmax(0, 1fr)",
          gap: 2,
          [split]: {
            gridTemplateColumns: "clamp(300px, 29%, 360px) minmax(0, 1fr)",
          },
        }}
      >
        <Paper
          component="nav"
          aria-label="Briefs"
          variant="outlined"
          sx={{
            display: listOpen ? "flex" : "none",
            [split]: { display: "flex" },
            flexDirection: "column",
            borderRadius: 2,
            minWidth: 0,
            minHeight: 0,
          }}
        >
          <Box sx={{ p: 2, pt: 1.25, borderBottom: 1, borderColor: "divider" }}>
            <Stack direction="row" alignItems="center" gap={1} mb={1.25}>
              <Typography variant="h4" component="h2">
                Briefs
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ flex: 1 }}
              >
                {filterActive
                  ? `${filteredRuns.length} of ${runs.length}`
                  : runs.length}
              </Typography>
              {onClear && (
                <Tooltip title="Clear session briefs">
                  <IconButton
                    size="small"
                    onClick={() => {
                      clearFilter();
                      onClear();
                    }}
                    aria-label="Clear briefs"
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <IconButton
                aria-label="Back to brief"
                onClick={() => setListOpen(false)}
                sx={narrowOnly}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
            <Tooltip
              title={AGENT_HELP.briefFilter}
              describeChild
              disableInteractive
              placement="right"
            >
              <TextField
                size="small"
                variant="outlined"
                fullWidth
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter briefs…"
                inputProps={{ "aria-label": "Filter briefs" }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: filterQuery ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear filter text"
                        onClick={() => setFilterQuery("")}
                        edge="end"
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                }}
                sx={{
                  mb: 1.5,
                  "& input::placeholder": {
                    color: "text.secondary",
                    opacity: 1,
                  },
                }}
              />
            </Tooltip>
            <ToggleButtonGroup
              exclusive
              color="primary"
              size="small"
              fullWidth
              value={statusFilter}
              onChange={(_, next: BriefStatusFilter | null) => {
                if (next) setStatusFilter(next);
              }}
              aria-label="Filter by brief status"
              sx={{
                "& .MuiToggleButton-root": {
                  py: 0.5,
                  px: 0.25,
                  fontSize: 14,
                  fontWeight: 600,
                  borderColor: "divider",
                },
              }}
            >
              <ToggleButton value="all">All</ToggleButton>
              <ToggleButton value="complete">Done</ToggleButton>
              <ToggleButton value="partial">Partial</ToggleButton>
            </ToggleButtonGroup>
          </Box>
          <Box
            ref={listRef}
            sx={{
              position: "relative",
              flex: 1,
              minHeight: 0,
              overflow: "auto",
              p: 1,
            }}
          >
            {filteredRuns.length === 0 ? (
              <Box sx={{ py: 2, textAlign: "center" }}>
                <Typography color="text.secondary">
                  No briefs match this filter.
                </Typography>
                <Button onClick={clearFilter}>Clear filter</Button>
              </Box>
            ) : (
              <List disablePadding sx={{ position: "static" }}>
                {filteredRuns.map((run) => {
                  const active = run.id === selected.id;
                  return (
                    <li key={run.id}>
                      <ListItemButton
                        ref={active ? activeRef : undefined}
                        selected={active}
                        aria-current={active ? "true" : undefined}
                        data-brief-id={run.id}
                        onClick={() => selectRun(run)}
                        sx={{
                          display: "block",
                          mx: 0,
                          my: 0.5,
                          px: 1.5,
                          py: 1.5,
                          borderLeft: "3px solid",
                          borderColor: active ? "primary.main" : "transparent",
                        }}
                      >
                        <Typography
                          title={run.goal}
                          sx={{
                            fontSize: 15,
                            fontWeight: active ? 660 : 560,
                            lineHeight: 1.45,
                            overflowWrap: "anywhere",
                            overflow: "hidden",
                            display: "-webkit-box",
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: "vertical",
                            mb: 0.75,
                          }}
                        >
                          {run.goal}
                        </Typography>
                        <BriefMeta run={run} />
                      </ListItemButton>
                    </li>
                  );
                })}
              </List>
            )}
          </Box>
        </Paper>

        <Paper
          variant="outlined"
          sx={{
            display: listOpen ? "none" : "flex",
            [split]: { display: "flex" },
            flexDirection: "column",
            minHeight: 0,
            minWidth: 0,
            borderRadius: 2,
            containerType: "inline-size",
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            flexWrap="wrap"
            gap={0.5}
            sx={{
              px: 1.5,
              py: 1.25,
              borderBottom: 1,
              borderColor: "divider",
              "& .MuiButton-root": { fontSize: 14, px: 1.25, py: 0.75 },
              [compactActions]: {
                px: 0.75,
                "& .MuiButton-root": { minWidth: 36, px: 1 },
                "& .MuiButton-startIcon": { m: 0 },
                "& .action-label": { display: "none" },
              },
            }}
          >
            <Button
              aria-label="Browse briefs"
              startIcon={<ListIcon />}
              onClick={() => setListOpen(true)}
              sx={narrowOnly}
            >
              <Box
                component="span"
                sx={{
                  ml: 0.5,
                  "@container (max-width: 335px)": { display: "none" },
                }}
              >
                Briefs
              </Box>
            </Button>
            <Stack direction="row" alignItems="center" sx={{ mr: "auto" }}>
              <IconButton
                aria-label="Previous brief"
                disabled={position <= 0}
                onClick={() => selectRun(filteredRuns[position - 1])}
              >
                <PreviousIcon fontSize="small" />
              </IconButton>
              {position < 0 ? (
                <Button size="small" onClick={clearFilter}>
                  Clear filter
                </Button>
              ) : (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {position + 1} / {filteredRuns.length}
                </Typography>
              )}
              <IconButton
                aria-label="Next brief"
                disabled={position + 1 >= filteredRuns.length}
                onClick={() => selectRun(filteredRuns[position + 1])}
              >
                <NextIcon fontSize="small" />
              </IconButton>
            </Stack>
            {onReuseGoal && (
              <Tooltip title="Reuse objective" disableInteractive>
                <Button
                  aria-label="Reuse objective"
                  startIcon={<ReuseIcon />}
                  onClick={() => onReuseGoal(selected.goal)}
                  sx={{ color: "text.primary" }}
                >
                  <span className="action-label">Reuse</span>
                </Button>
              </Tooltip>
            )}
            <Tooltip title={copyFeedback || "Copy brief"} disableInteractive>
              <Button
                aria-label={copyFeedback || "Copy brief"}
                startIcon={<CopyIcon />}
                onClick={handleCopy}
                sx={{ color: "text.primary" }}
              >
                <span className="action-label" aria-live="polite">
                  {copyFeedback || "Copy"}
                </span>
              </Button>
            </Tooltip>
            {onAskFollowUp && (
              <Tooltip title={AGENT_HELP.askFollowUp} disableInteractive>
                <Button
                  aria-label="Ask follow-up"
                  variant="outlined"
                  startIcon={<ChatIcon />}
                  onClick={() => onAskFollowUp(selected)}
                >
                  <span className="action-label">Follow-up</span>
                </Button>
              </Tooltip>
            )}
          </Stack>
          <BriefArticle
            key={selected.id}
            run={selected}
            sourceNames={sourceNames}
          />
        </Paper>
      </Box>
    </Box>
  );
};

export default BriefBoard;
