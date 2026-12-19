import { useEffect, useState, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  IconButton,
  InputAdornment,
  LinearProgress,
  Pagination,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import { Close, Refresh, Search } from "@mui/icons-material";
import { isAxiosError } from "axios";
import { http } from "../services/http";

interface FileRecord {
  filename: string | null;
  file_type: string | null;
}

interface DocumentRecord extends FileRecord {
  file_size: number | null;
  uploaded_by: string | null;
  created_at: string | null;
}

interface PostgresDocument extends DocumentRecord {
  uuid: string;
  status: string;
  has_elasticsearch_id: boolean;
  has_qdrant_id: boolean;
  error_message: string | null;
  processing_time_ms: number | null;
}

interface ElasticDocument extends DocumentRecord {
  id: string;
  title: string | null;
  tags: string[] | null;
  content_preview: string | null;
}

interface VectorPoint extends FileRecord {
  id: string;
  document_id: string | null;
  chunk_index: number | null;
  vector_dimension: number | null;
  content_preview: string | null;
  indexed_at: string | null;
}

const sources = ["postgresql", "elasticsearch", "qdrant"] as const;
type Source = (typeof sources)[number];
const names = {
  postgresql: "PostgreSQL",
  elasticsearch: "Elasticsearch",
  qdrant: "Qdrant",
};
const pageSize = 10;
const secondary = { color: "text.secondary", fontSize: 13 };

interface InspectorData {
  stats: Record<Source, number> & { synced: boolean };
  postgresql: PostgresDocument[];
  elasticsearch: ElasticDocument[];
  qdrant: VectorPoint[];
}

type Resource<T> =
  { data: T; error?: never } | { data?: never; error: "denied" | "failed" };

function useInspectorResource<K extends keyof InspectorData>(
  key: K,
  revision: number,
) {
  const [result, setResult] = useState<Resource<InspectorData[K]>>();

  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    http
      .get<InspectorData[K]>(`/search-inspector/${key}`, {
        signal: controller.signal,
      })
      .then(({ data }) => {
        const validStats =
          data && typeof data === "object" && !Array.isArray(data);
        if (key === "stats" ? !validStats : !Array.isArray(data)) {
          throw new Error("Unexpected inspector response");
        }
        if (!controller.signal.aborted) setResult({ data });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        const denied = isAxiosError(error) && error.response?.status === 403;
        setResult({ error: denied ? "denied" : "failed" });
      });
    return () => controller.abort();
  }, [key, revision]);

  return result;
}

// The lists are samples (100 by default), never a substitute for a system total.
// Some services also return zero on a count failure, even when rows are present.
function reportedTotal(count: number | undefined, loaded: number | undefined) {
  if (count == null || !Number.isSafeInteger(count) || count < (loaded ?? 0))
    return undefined;
  if (count === 0 && loaded == null) return undefined;
  return count;
}

function quantity(value: number, unit: string) {
  return `${value.toLocaleString()} ${unit}${value === 1 ? "" : "s"}`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function FileName({
  file,
  id,
}: {
  file: FileRecord & { file_size?: number | null };
  id: string;
}) {
  const size =
    file.file_size == null ? null : `${(file.file_size / 1024).toFixed(1)} KB`;
  return (
    <Box>
      <Tooltip title={`ID: ${id}`} describeChild>
        <Typography tabIndex={0} sx={{ fontSize: 14, fontWeight: 600 }}>
          {file.filename || id}
        </Typography>
      </Tooltip>
      <Typography sx={secondary}>
        {[file.file_type, size].filter(Boolean).join(" · ")}
      </Typography>
    </Box>
  );
}

function Preview({ text }: { text: string | null }) {
  if (!text) return "—";
  return (
    <Tooltip title={text} describeChild>
      <Typography
        tabIndex={0}
        sx={{
          fontSize: 14,
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          WebkitLineClamp: 2,
          overflow: "hidden",
        }}
      >
        {text}
      </Typography>
    </Tooltip>
  );
}

function created(doc: DocumentRecord) {
  return (
    <>
      {formatDate(doc.created_at)}
      <Typography sx={secondary}>{doc.uploaded_by || "—"}</Typography>
    </>
  );
}

interface Column<T> {
  label: string;
  render: (row: T) => ReactNode;
}

const postgresColumns: Column<PostgresDocument>[] = [
  { label: "File", render: (doc) => <FileName file={doc} id={doc.uuid} /> },
  {
    label: "Processing",
    render: (doc) => (
      <>
        <Box
          component="span"
          sx={{
            fontWeight: 550,
            textTransform: "capitalize",
            color: doc.error_message ? "error.main" : "text.primary",
          }}
        >
          {doc.status || "—"}
        </Box>
        {doc.processing_time_ms != null && (
          <Typography sx={secondary}>
            {doc.processing_time_ms.toLocaleString()} ms
          </Typography>
        )}
        {doc.error_message && (
          <Box color="error.main">
            <Preview text={doc.error_message} />
          </Box>
        )}
      </>
    ),
  },
  {
    label: "Index references",
    render: (doc) => (
      <>
        <Typography sx={{ fontSize: 14 }}>
          Elasticsearch: {doc.has_elasticsearch_id ? "Yes" : "No"}
        </Typography>
        <Typography sx={{ fontSize: 14 }}>
          Qdrant: {doc.has_qdrant_id ? "Yes" : "No"}
        </Typography>
      </>
    ),
  },
  { label: "Created / uploaded by", render: created },
];

const elasticColumns: Column<ElasticDocument>[] = [
  {
    label: "File",
    render: (doc) => (
      <>
        <FileName file={doc} id={doc.id} />
        {doc.title && doc.title !== doc.filename && (
          <Typography sx={secondary}>{doc.title}</Typography>
        )}
      </>
    ),
  },
  {
    label: "Content preview",
    render: (doc) => <Preview text={doc.content_preview} />,
  },
  { label: "Tags", render: (doc) => doc.tags?.join(", ") || "—" },
  { label: "Created / uploaded by", render: created },
];

const vectorColumns: Column<VectorPoint>[] = [
  { label: "File", render: (point) => <FileName file={point} id={point.id} /> },
  {
    label: "Content preview",
    render: (point) => <Preview text={point.content_preview} />,
  },
  {
    label: "Vector",
    render: (point) => (
      <>
        Chunk {point.chunk_index ?? "—"}
        <Typography sx={secondary}>
          {point.vector_dimension == null
            ? "Dimension unavailable"
            : quantity(point.vector_dimension, "dimension")}
        </Typography>
      </>
    ),
  },
  {
    label: "Indexed / document ID",
    render: (point) => (
      <>
        {formatDate(point.indexed_at)}
        <Typography sx={secondary}>{point.document_id || "—"}</Typography>
      </>
    ),
  },
];

interface ResultsProps<T> {
  source: Source;
  rows: T[];
  columns: Column<T>[];
  page: number;
  onPageChange: (page: number) => void;
}

function Results<T extends FileRecord>({
  source,
  rows,
  columns,
  page,
  onPageChange,
}: ResultsProps<T>) {
  const compact = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);
  const label = `${names[source]} results`;
  return (
    <Box sx={{ overflowWrap: "anywhere" }}>
      {compact ? (
        <Box
          component="ul"
          aria-label={label}
          sx={{ m: 0, p: 0, listStyle: "none" }}
        >
          {visible.map((row, index) => (
            <Box
              component="li"
              key={index}
              sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: "divider" }}
            >
              {columns[0].render(row)}
              <Box
                component="dl"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "34% 1fr",
                  gap: 1,
                  m: 0,
                  mt: 1,
                }}
              >
                {columns.slice(1).map((column) => (
                  <Box key={column.label} sx={{ display: "contents" }}>
                    <Typography component="dt" sx={secondary}>
                      {column.label}
                    </Typography>
                    <Box component="dd" sx={{ m: 0, fontSize: 14 }}>
                      {column.render(row)}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      ) : (
        <Table
          size="small"
          aria-label={label}
          sx={{
            tableLayout: "fixed",
            "& .MuiTableCell-root": {
              fontSize: 14,
              borderColor: "divider",
              px: { sm: 1.5, lg: 2 },
              py: 1.5,
            },
            "& .MuiTableCell-head": {
              ...secondary,
              fontWeight: 600,
              bgcolor: "action.hover",
              borderTop: 1,
              borderColor: "divider",
              py: 1,
            },
            "& tr:last-child td": { borderBottom: 0 },
          }}
        >
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.label}>{column.label}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map((row, index) => (
              <TableRow hover key={index}>
                {columns.map((column) => (
                  <TableCell key={column.label}>{column.render(row)}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {pages > 1 && (
        <Stack
          direction="row"
          justifyContent="flex-end"
          sx={{ p: 1.5, borderTop: 1, borderColor: "divider" }}
        >
          <Pagination
            count={pages}
            page={current}
            color="primary"
            size={compact ? "small" : "medium"}
            onChange={(_, next) => onPageChange(next)}
          />
        </Stack>
      )}
    </Box>
  );
}

function filterRows<T extends FileRecord>(
  rows: T[] | undefined,
  query: string,
) {
  if (!rows || !query) return rows ?? [];
  return rows.filter((row) =>
    Object.values(row).some(
      (value) =>
        (typeof value === "string" || Array.isArray(value)) &&
        String(value).toLowerCase().includes(query),
    ),
  );
}

export default function SearchInspectorPage() {
  const stacked = useMediaQuery("(max-width: 399px)");
  const [source, setSource] = useState<Source>("postgresql");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const stats = useInspectorResource("stats", revision);
  const postgres = useInspectorResource("postgresql", revision);
  const elastic = useInspectorResource("elasticsearch", revision);
  const vectors = useInspectorResource("qdrant", revision);
  const resources = {
    postgresql: postgres,
    elasticsearch: elastic,
    qdrant: vectors,
  };
  const refreshing = !stats || sources.some((key) => !resources[key]);
  const total = (key: Source) =>
    reportedTotal(stats?.data?.[key], resources[key]?.data?.length);
  const search = query.trim().toLowerCase();
  const matches = {
    postgresql: filterRows(postgres?.data, search),
    elasticsearch: filterRows(elastic?.data, search),
    qdrant: filterRows(vectors?.data, search),
  };
  const selected = resources[source];
  const loaded = selected?.data?.length;
  const count = matches[source].length;
  const resultProps = { source, page, onPageChange: setPage };
  const updateQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  function tabCount(key: Source) {
    const value = total(key);
    const length = resources[key]?.data?.length;
    if (value != null) {
      const label = quantity(
        value,
        key === "qdrant" ? "vector point" : "document",
      );
      return resources[key]?.error ? `${label} · List unavailable` : label;
    }
    if (resources[key]?.error) return "Unavailable";
    if (length) return `${length.toLocaleString()} loaded`;
    return !stats || !resources[key] ? "Loading…" : "Total unavailable";
  }

  function summary() {
    const pg = total("postgresql");
    const es = total("elasticsearch");
    if (!stats || !postgres || !elastic) return "Checking source totals…";
    if (pg == null || es == null)
      return "Some totals are unavailable. Loaded counts reflect returned rows only.";
    // A document can produce many Qdrant points. Equal counts do not verify index integrity.
    if (pg === es)
      return "Document counts match in PostgreSQL and Elasticsearch.";
    const difference = Math.abs(pg - es);
    return `Elasticsearch reports ${difference.toLocaleString()} ${es < pg ? "fewer" : "more"} ${difference === 1 ? "document" : "documents"} than PostgreSQL.`;
  }

  function results() {
    if (!selected)
      return <LinearProgress aria-label={`Loading ${names[source]}`} />;
    if (selected.error) {
      return (
        <Alert
          severity={selected.error === "denied" ? "info" : "error"}
          sx={{ mx: 2, mb: 2 }}
        >
          {selected.error === "denied"
            ? `You do not have permission to inspect ${names[source]} records.`
            : `Could not load ${names[source]} records. Use Refresh all to try again.`}
        </Alert>
      );
    }
    if (!count) {
      const otherMatches = sources
        .filter((key) => key !== source && matches[key].length)
        .map((key) => names[key]);
      return (
        <Box
          role="status"
          sx={{
            px: 2,
            py: 3,
            textAlign: "center",
            borderTop: 1,
            borderColor: "divider",
          }}
        >
          <Typography>
            {loaded
              ? `No matches in the loaded ${names[source]} records.`
              : `No records returned by ${names[source]}.`}
          </Typography>
          {search && otherMatches.length > 0 ? (
            <Typography sx={secondary}>
              Matches found in {otherMatches.join(" and ")}.
            </Typography>
          ) : (
            !loaded &&
            !!total(source) && (
              <Typography sx={secondary}>
                The source reports {tabCount(source)}. Refresh all to try
                loading the list again.
              </Typography>
            )
          )}
        </Box>
      );
    }
    if (source === "postgresql")
      return (
        <Results
          {...resultProps}
          rows={matches.postgresql}
          columns={postgresColumns}
        />
      );
    if (source === "elasticsearch")
      return (
        <Results
          {...resultProps}
          rows={matches.elasticsearch}
          columns={elasticColumns}
        />
      );
    return (
      <Results {...resultProps} rows={matches.qdrant} columns={vectorColumns} />
    );
  }

  return (
    <Stack gap={2} sx={{ minWidth: 0, "& .MuiButton-root": { fontSize: 14 } }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={1.5}
      >
        <Box sx={{ flex: "1 1 300px" }}>
          <Typography variant="h1" sx={{ fontSize: 26 }}>
            Search Inspector
          </Typography>
          <Typography sx={{ ...secondary, mt: 0.5 }}>{summary()}</Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<Refresh />}
          disabled={refreshing}
          onClick={() => setRevision((value) => value + 1)}
        >
          {refreshing ? "Refreshing…" : "Refresh all"}
        </Button>
      </Stack>
      <Paper
        variant="outlined"
        sx={{ borderRadius: "12px", overflow: "hidden" }}
      >
        <Tabs
          value={source}
          aria-label="Search sources"
          orientation={stacked ? "vertical" : "horizontal"}
          onChange={(_, key: Source) => {
            setSource(key);
            setPage(1);
          }}
          sx={{ borderBottom: 1, borderColor: "divider" }}
        >
          {sources.map((key) => (
            <Tab
              key={key}
              value={key}
              id={`source-${key}`}
              aria-controls={`results-${key}`}
              sx={{
                flex: stacked ? "none" : "1 0 0",
                maxWidth: "none",
                minWidth: 0,
                alignItems: "flex-start",
                textAlign: "left",
                px: stacked ? 2 : { xs: 0.75, sm: 2 },
                py: stacked ? 1 : 1.5,
                minHeight: 44,
                fontSize: { xs: 14, sm: 15 },
                fontWeight: 600,
                "&:not(:last-of-type)": {
                  borderRight: stacked ? 0 : 1,
                  borderBottom: stacked ? 1 : 0,
                  borderColor: "divider",
                },
                "&.Mui-selected": {
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
                },
              }}
              label={
                <Box
                  component="span"
                  sx={
                    stacked
                      ? {
                          display: "flex",
                          justifyContent: "space-between",
                          width: "100%",
                          gap: 1,
                        }
                      : undefined
                  }
                >
                  {names[key]}
                  <Box
                    component="span"
                    sx={{
                      ...secondary,
                      display: "block",
                      textAlign: stacked ? "right" : "left",
                      mt: stacked ? 0 : 0.5,
                      fontWeight: 450,
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {tabCount(key)}
                  </Box>
                </Box>
              }
            />
          ))}
        </Tabs>
        <Stack
          direction="row"
          alignItems="center"
          flexWrap="wrap"
          gap={1.5}
          sx={{ p: 2 }}
        >
          <TextField
            variant="outlined"
            size="small"
            value={query}
            placeholder={
              stacked
                ? "Search loaded records"
                : "Search loaded records by name, ID, text or tag"
            }
            onChange={(event) => updateQuery(event.target.value)}
            inputProps={{ "aria-label": "Search loaded records" }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: query && (
                <InputAdornment position="end">
                  <IconButton
                    aria-label="Clear search"
                    edge="end"
                    size="small"
                    onClick={() => updateQuery("")}
                  >
                    <Close fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            }}
            sx={{
              flex: "1 1 350px",
              minWidth: 0,
              "& input": { fontSize: 14, textOverflow: "ellipsis" },
            }}
          />
          {loaded != null && loaded > 0 && (
            <Typography
              role="status"
              sx={{ ...secondary, fontVariantNumeric: "tabular-nums" }}
            >
              {search
                ? `${count} of ${loaded} loaded rows match`
                : `${quantity(loaded, "row")} loaded`}
            </Typography>
          )}
        </Stack>
        {sources.map((key) => (
          <Box
            key={key}
            role="tabpanel"
            id={`results-${key}`}
            aria-labelledby={`source-${key}`}
            hidden={source !== key}
            aria-busy={!resources[key]}
          >
            {source === key && results()}
          </Box>
        ))}
      </Paper>
    </Stack>
  );
}
