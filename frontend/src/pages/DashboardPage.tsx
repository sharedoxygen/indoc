import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  IconButton,
  InputBase,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  alpha,
} from "@mui/material";
import {
  ArrowForward,
  ArrowOutward,
  ArticleOutlined,
  CalendarMonthOutlined,
  ChevronRight,
  Close,
  CompareOutlined,
  FolderOpenOutlined,
  Search,
  Subject,
} from "@mui/icons-material";
import {
  extractDocumentIds,
  numberedBrief,
} from "../components/agent/briefAnswer";
import { documentStatus } from "../components/DocumentProcessingProgress";
import type { DocumentFile } from "../components/DocumentsList";
import FileTypeIcon, { getFileColor } from "../components/FileTypeIcon";
import ResearchLayers from "../components/ResearchLayers";
import { useResearchDesk } from "../hooks/useAgentStream";
import { useDebounce } from "../hooks/useDebounce";
import {
  draftQuestion,
  focusBrief,
  setDraftGoal,
  type DeskRunRecord,
} from "../research/researchDeskSession";
import { useGetDocumentsQuery } from "../store/api";
import { researchBannerColors } from "../theme";

const canvas = { maxWidth: 1192, mx: "auto", px: { xs: 2.5, sm: 4, md: 5 } };
const sectionHeader = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 1,
  flexWrap: "wrap",
  mb: 1.5,
  minHeight: 40,
  "& h2": { fontSize: { xs: 20, sm: 23 } },
  "& .MuiButton-root": { px: 0.5, minWidth: 0, fontSize: 14 },
};
const row = {
  display: "flex",
  alignItems: "center",
  gap: 1.5,
  color: "text.primary",
  width: "100%",
  textAlign: "left",
  py: 1.75,
  borderBottom: 1,
  borderColor: "divider",
  textDecoration: "none",
  "&:hover": { color: "primary.main" },
};
const twoLines = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  overflowWrap: "anywhere",
};
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});
function shortDate(value: string) {
  return Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : "";
}

function Briefs({
  runs,
  open,
}: {
  runs: DeskRunRecord[];
  open: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Box component="section" aria-labelledby="briefs-heading">
      <Box sx={sectionHeader}>
        <Typography id="briefs-heading" component="h2" variant="h2">
          Recent briefs
        </Typography>
        {runs.length > 3 && (
          <Button
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show fewer" : `All briefs (${runs.length})`}
          </Button>
        )}
      </Box>
      {(expanded ? runs : runs.slice(0, 3)).map((run, i) => {
        const ids = extractDocumentIds(run.answer);
        const lead = i === 0;
        const excerpt =
          lead &&
          numberedBrief(run.answer, ids)
            .split("\n")
            .find((line) => line.trim() && !/^\s*(#|\||```)/.test(line))
            ?.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .replace(/[*`]/g, "");
        return (
          <ButtonBase
            key={run.id}
            aria-label={`Open brief: ${run.goal}`}
            onClick={() => open(run.id)}
            sx={{
              ...row,
              ...(lead && {
                bgcolor: "background.paper",
                border: (theme) => `1px solid ${theme.palette.divider}`,
                borderRadius: 2.5,
                p: { xs: 2, sm: 3 },
                mb: 0.75,
                alignItems: "start",
                boxShadow: "0 4px 16px #0b265108",
                "&:hover": {
                  borderColor: "primary.main",
                  color: "primary.main",
                },
              }),
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                component="span"
                variant={lead ? "h3" : "h5"}
                sx={{
                  ...twoLines,
                  WebkitLineClamp: { xs: 3, sm: 2 },
                  fontWeight: 630,
                  fontSize: lead ? { xs: 19, sm: 22 } : 16,
                }}
              >
                {run.goal}
              </Typography>
              {excerpt && (
                <Typography
                  component="span"
                  sx={{
                    ...twoLines,
                    color: "text.secondary",
                    mt: 1,
                    lineHeight: 1.6,
                  }}
                >
                  {excerpt}
                </Typography>
              )}
              <Stack
                component="span"
                direction="row"
                alignItems="center"
                flexWrap="wrap"
                gap={1.25}
                sx={{
                  mt: lead ? 2 : 0.5,
                  color: "text.secondary",
                  fontSize: 13,
                }}
              >
                {ids.length > 0 && (
                  <Stack
                    component="span"
                    direction="row"
                    gap={0.5}
                    alignItems="center"
                    color="primary.main"
                    fontWeight={580}
                  >
                    <ArticleOutlined sx={{ fontSize: 17 }} />
                    {ids.length} {ids.length === 1 ? "source" : "sources"}
                  </Stack>
                )}
                <time dateTime={run.at}>{shortDate(run.at)}</time>
              </Stack>
            </Box>
            {lead ? (
              <ArrowOutward color="primary" />
            ) : (
              <ChevronRight sx={{ color: "text.secondary", fontSize: 20 }} />
            )}
          </ButtonBase>
        );
      })}
    </Box>
  );
}

const starters = [
  {
    Icon: Subject,
    title: "Summarize key findings",
    question: "What are the main findings and what decisions do they call for?",
  },
  {
    Icon: CompareOutlined,
    title: "Compare documents",
    question: "Where do these documents agree, and where do they differ?",
  },
  {
    Icon: CalendarMonthOutlined,
    title: "Find deadlines",
    question:
      "What deadlines and obligations are mentioned, and who is responsible for each?",
  },
];

function FirstBrief({
  start,
  question,
}: {
  start: () => void;
  question: string;
}) {
  return (
    <Box component="section">
      <Box sx={sectionHeader}>
        <Typography component="h2" variant="h2">
          Your first brief
        </Typography>
      </Box>
      <Typography color="text.secondary" sx={{ maxWidth: "52ch", mb: 1 }}>
        {question.trim()
          ? "Choose your documents in Research Desk, then create a brief with your findings and sources."
          : "Write your own question or choose a starting point. You can edit the question before creating your brief."}
      </Typography>
      {question.trim() ? (
        <Button sx={{ px: 0 }} onClick={start}>
          Edit your question
        </Button>
      ) : (
        starters.map(({ Icon, title, question }) => (
          <ButtonBase
            key={title}
            sx={row}
            onClick={() => {
              setDraftGoal(question);
              start();
            }}
          >
            <Icon color="primary" />
            <Typography variant="h5" sx={{ flex: 1 }}>
              {title}
            </Typography>
            <ArrowOutward sx={{ color: "text.secondary", fontSize: 19 }} />
          </ButtonBase>
        ))
      )}
    </Box>
  );
}

function LibraryReadiness({ ready, total }: { ready: number; total: number }) {
  if (
    !Number.isSafeInteger(total) ||
    !Number.isSafeInteger(ready) ||
    total <= 0 ||
    ready < 0 ||
    ready > total
  )
    return null;
  const share = (ready * 100) / total;
  const percentage =
    share > 0 && share < 0.1
      ? "<0.1%"
      : share < 100 && share > 99.9
        ? ">99.9%"
        : `${share.toFixed(1)}%`;
  return (
    <Box
      sx={{
        mt: 2.75,
        color: "text.secondary",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="baseline"
        gap={1}
        sx={{ fontSize: 14, mb: 1 }}
      >
        <span>
          {ready.toLocaleString()} of {total.toLocaleString()} ready for
          research
        </span>
        <Typography
          component="strong"
          variant="body2"
          color="text.primary"
          fontWeight={640}
        >
          {percentage}
        </Typography>
      </Stack>
      <Box
        role="meter"
        aria-label="Library readiness"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={ready}
        aria-valuetext={`${ready} of ${total} documents (${percentage})`}
        sx={{
          position: "relative",
          height: 7,
          overflow: "hidden",
          bgcolor: "divider",
          borderRadius: 1,
        }}
      >
        <Box
          sx={{ height: "100%", width: `${share}%`, bgcolor: "primary.main" }}
        />
        <Stack
          direction="row"
          justifyContent="space-evenly"
          sx={{ position: "absolute", inset: 0 }}
        >
          {Array.from({ length: 9 }, (_, i) => (
            <Box key={i} sx={{ width: "2px", bgcolor: "background.default" }} />
          ))}
        </Stack>
      </Box>
    </Box>
  );
}

const refresh = { pollingInterval: 30000, refetchOnMountOrArgChange: true };
const recentQuery = {
  skip: 0,
  limit: 4,
  sort_by: "created_at",
  sort_order: "desc",
};

function RecentDocuments() {
  const [search, setSearch] = useState<string | null>(null);
  const debounced = useDebounce(search?.trim() || "");
  const term = search === null ? "" : debounced;
  const library = useGetDocumentsQuery(recentQuery, refresh);
  const results = useGetDocumentsQuery(
    { ...recentQuery, search: term },
    { skip: !term },
  );
  const query = term ? results : library;
  const files: DocumentFile[] | undefined =
    !query.error && Array.isArray(query.currentData?.documents)
      ? query.currentData.documents
      : undefined;
  // The scoped list includes exact totals for small pages, even when only one file is requested.
  const total = !library.error ? library.currentData?.total : undefined;
  const indexed = useGetDocumentsQuery(
    { limit: 1, status: "indexed" },
    { ...refresh, skip: !total },
  );
  const ready = !indexed.error ? indexed.currentData?.total : undefined;
  return (
    <Box component="section" aria-labelledby="documents-heading">
      <Box sx={sectionHeader}>
        <Typography component="h2" variant="h2" id="documents-heading">
          Recent documents
        </Typography>
        <Stack direction="row" alignItems="center" gap={0.5}>
          <Tooltip
            title={search === null ? "Search documents" : "Close search"}
          >
            <IconButton
              size="small"
              aria-expanded={search !== null}
              onClick={() => setSearch(search === null ? "" : null)}
            >
              {search === null ? (
                <Search fontSize="small" />
              ) : (
                <Close fontSize="small" />
              )}
            </IconButton>
          </Tooltip>
          <Button component={Link} to="/documents" endIcon={<ArrowForward />}>
            Browse all
          </Button>
        </Stack>
      </Box>
      {search !== null && (
        <TextField
          autoFocus
          fullWidth
          size="small"
          type="search"
          variant="outlined"
          placeholder="Search documents"
          inputProps={{ "aria-label": "Search documents" }}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      {!files ? (
        query.isFetching ? (
          <Skeleton variant="rounded" height={170} />
        ) : (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={() => query.refetch()}>
                Retry
              </Button>
            }
          >
            Could not load documents.
          </Alert>
        )
      ) : !files.length ? (
        <Typography role="status" color="text.secondary" sx={{ py: 1 }}>
          {term
            ? "No matching documents. Try another search."
            : "No documents yet. Files you add or receive will appear here."}
        </Typography>
      ) : (
        files.slice(0, recentQuery.limit).map((file) => {
          const name = file.title || file.filename || "Untitled document";
          const color = getFileColor(file.file_type);
          const detail = [
            file.file_type?.toUpperCase(),
            shortDate(file.created_at),
            file.status !== "indexed" && documentStatus(file.status).label,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <Box
              key={file.uuid || file.id}
              component={Link}
              to={
                file.uuid
                  ? `/document/${encodeURIComponent(file.uuid)}`
                  : "/documents"
              }
              sx={{ ...row, py: 1.4 }}
            >
              <Box
                sx={{
                  width: 38,
                  height: 42,
                  borderRadius: 1.5,
                  display: "grid",
                  placeItems: "center",
                  bgcolor: alpha(color, 0.09),
                  color,
                }}
              >
                <FileTypeIcon
                  fileType={file.file_type}
                  iconProps={{ sx: { fontSize: 22 } }}
                />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="h6" component="div" noWrap title={name}>
                  {name}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ overflowWrap: "anywhere" }}
                >
                  {detail}
                </Typography>
              </Box>
              <ChevronRight sx={{ fontSize: 20, color: "text.secondary" }} />
            </Box>
          );
        })
      )}
      {!term && files && <LibraryReadiness total={total} ready={ready} />}
    </Box>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const desk = useResearchDesk();
  const { stream, priorRuns } = desk;
  const objective = useRef<HTMLTextAreaElement>(null);
  const running = stream.status === "connecting" || stream.status === "running";
  const question = draftQuestion(desk);
  const edit = () => objective.current?.focus();
  const continueToDesk = () => {
    if (!running) setDraftGoal(question);
    navigate("/chat");
  };
  const open = (id: string) => {
    if (focusBrief(id)) navigate("/chat");
  };

  return (
    <>
      <Box
        sx={{
          bgcolor: (theme) =>
            researchBannerColors.background[theme.palette.mode],
          color: "common.white",
        }}
      >
        <Box sx={{ ...canvas, overflow: "hidden" }}>
          <Box sx={{ position: "relative", py: { xs: 4, sm: 5, lg: 6 } }}>
            <ResearchLayers />
            <Box sx={{ width: { md: "67%" }, position: "relative" }}>
              <Stack
                direction="row"
                alignItems="center"
                gap={1.5}
                sx={{
                  fontSize: 12,
                  fontWeight: 650,
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  color: researchBannerColors.label,
                }}
              >
                <Box
                  sx={{
                    width: 28,
                    height: 2,
                    bgcolor: researchBannerColors.accent,
                  }}
                />
                Research workspace
              </Stack>
              <Typography
                variant="h1"
                sx={{
                  mt: 1.25,
                  mb: { xs: 2.5, sm: 3.5 },
                  fontWeight: 600,
                  fontSize: { xs: 31, sm: 38, md: "clamp(30px, 3.2vw, 43px)" },
                  lineHeight: 1.16,
                }}
              >
                {running
                  ? "Research in progress"
                  : "What would you like to investigate?"}
              </Typography>
              <Box
                component="form"
                onSubmit={(event) => {
                  event.preventDefault();
                  continueToDesk();
                }}
                sx={{
                  bgcolor: (theme) =>
                    theme.palette.mode === "dark" ? "#192f4a" : "#fff",
                  color: "text.primary",
                  p: { xs: 1.75, sm: 2.25 },
                  borderRadius: 2.5,
                  border: "1px solid #94bfea60",
                  boxShadow: "0 8px 28px #030d211c",
                  "&:focus-within": { outline: "3px solid #62b6ff" },
                }}
              >
                <InputBase
                  inputRef={objective}
                  multiline
                  minRows={2}
                  maxRows={5}
                  fullWidth
                  readOnly={running}
                  inputProps={{
                    "aria-label": "Research objective",
                    maxLength: 2000,
                  }}
                  placeholder="Ask about your documents…"
                  value={running ? stream.goal : question}
                  onChange={(event) => setDraftGoal(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault();
                      continueToDesk();
                    }
                  }}
                  sx={{
                    p: 0,
                    px: 0.5,
                    fontSize: { xs: 16, sm: 18 },
                    lineHeight: 1.5,
                    "& textarea::placeholder": {
                      opacity: 1,
                      color: "text.secondary",
                    },
                  }}
                />
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  gap={1}
                  sx={{ mt: 1.5 }}
                >
                  <Stack
                    direction="row"
                    alignItems="center"
                    gap={1}
                    sx={{
                      color: "text.secondary",
                      fontSize: 14,
                      pl: 0.5,
                      display: { xs: "none", sm: "flex" },
                    }}
                  >
                    <FolderOpenOutlined fontSize="small" />
                    {running
                      ? "Preparing your brief"
                      : "Next: choose documents"}
                  </Stack>
                  <Button
                    type="submit"
                    variant="contained"
                    endIcon={<ArrowForward />}
                    sx={{
                      width: { xs: "100%", sm: "auto" },
                      minHeight: 44,
                      fontSize: { sm: 15 },
                    }}
                  >
                    {running
                      ? "Return to Research Desk"
                      : "Continue to Research Desk"}
                  </Button>
                </Stack>
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>
      <Box
        sx={{
          ...canvas,
          py: { xs: 3, md: 4.5 },
          display: "grid",
          gridTemplateColumns: {
            md: "minmax(0, 1.45fr) minmax(0, 1fr)",
            xs: "minmax(0, 1fr)",
          },
          gap: { xs: 4, md: 6, lg: 9 },
        }}
      >
        {priorRuns.length ? (
          <Briefs runs={priorRuns} open={open} />
        ) : running ? (
          <Typography role="status">
            Your first brief will appear here when it’s ready.
          </Typography>
        ) : (
          <FirstBrief start={edit} question={question} />
        )}
        <RecentDocuments />
      </Box>
    </>
  );
}
