import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  AccountTreeOutlined,
  AutoAwesomeOutlined,
  DescriptionOutlined,
  InsertChartOutlined,
  StorageOutlined,
  TimelineOutlined,
} from "@mui/icons-material";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAppSelector } from "../hooks/redux";
import {
  useGetAnalyticsSummaryQuery,
  useGetAnalyticsTimeseriesQuery,
  useGetAnalyticsStorageQuery,
  useGetProcessingAnalyticsQuery,
  useGetDocumentsQuery,
} from "../store/api";
import {
  PrecisionDial,
  ArcMeter,
  NeedleGauge,
  SegmentRing,
  LiveTicker,
} from "../components/instruments";
import type { SegmentStatus } from "../components/instruments";

const documentLimit = 1000;
const series = ["uploads", "views", "searches"] as const;
const panel = { p: { xs: 2, sm: 2.5 }, borderRadius: 2.5, minWidth: 0 };
const title = {
  display: "flex",
  alignItems: "center",
  gap: 1,
  mb: 2.5,
  "& svg": { color: "primary.main", fontSize: 20 },
};

function formatSeconds(seconds: number) {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / Math.pow(1024, index);
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}

function ActivityChart() {
  const theme = useTheme();
  const { data, isError } = useGetAnalyticsTimeseriesQuery(
    { days: 30 },
    { pollingInterval: 10000 },
  );
  const colors = {
    uploads: theme.palette.success.main,
    views: theme.palette.primary.main,
    searches: theme.palette.warning.main,
  };
  const activity = useMemo(() => {
    if (!data) return [];
    const days = new Map<string, Record<(typeof series)[number], number>>();
    for (const key of series) {
      for (const { day, count } of data[key] ?? []) {
        const date = day.slice(0, 10);
        const row = days.get(date) ?? { uploads: 0, views: 0, searches: 0 };
        row[key] = count;
        days.set(date, row);
      }
    }
    const today = new Date();
    return Array.from({ length: 30 }, (_, index) => {
      const date = new Date(today);
      date.setUTCDate(today.getUTCDate() - 29 + index);
      const row = days.get(date.toISOString().slice(0, 10));
      const day = date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      return { day, uploads: 0, views: 0, searches: 0, ...row };
    });
  }, [data]);

  return (
    <Paper sx={panel}>
      <Typography variant="h5" component="h2" sx={title}>
        <TimelineOutlined /> User activity
        <Typography
          component="span"
          variant="caption"
          color="text.secondary"
          sx={{ ml: "auto" }}
        >
          Last 30 days
        </Typography>
      </Typography>
      {isError ? (
        <Alert severity="warning">Activity data unavailable.</Alert>
      ) : (
        <ResponsiveContainer width="100%" height={270}>
          <AreaChart
            data={activity}
            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
          >
            <defs>
              {series.map((key) => (
                <linearGradient
                  key={key}
                  id={`${key}Grad`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor={colors[key]}
                    stopOpacity={0.22}
                  />
                  <stop
                    offset="100%"
                    stopColor={colors[key]}
                    stopOpacity={0.015}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              strokeDasharray="3 4"
              stroke={theme.palette.divider}
              vertical={false}
            />
            <XAxis
              dataKey="day"
              stroke={theme.palette.text.secondary}
              fontSize={11}
              minTickGap={22}
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              interval="preserveStartEnd"
            />
            <YAxis
              stroke={theme.palette.text.secondary}
              fontSize={11}
              width={36}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: theme.palette.background.paper,
                border: `1px solid ${theme.palette.divider}`,
                borderRadius: 8,
              }}
            />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 12, paddingTop: 15 }}
            />
            {series.map((key) => (
              <Area
                key={key}
                type="monotone"
                dataKey={key}
                name={key[0].toUpperCase() + key.slice(1)}
                stroke={colors[key]}
                fill={`url(#${key}Grad)`}
                strokeWidth={2}
                animationDuration={500}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      )}
    </Paper>
  );
}

export default function DashboardPage() {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("sm"));
  const admin = useAppSelector((state) => state.auth.user?.role === "Admin");
  const { data: summary } = useGetAnalyticsSummaryQuery(undefined, {
    skip: !admin,
    pollingInterval: 5000,
  });
  const { data: storage } = useGetAnalyticsStorageQuery(undefined, {
    skip: !admin,
    pollingInterval: 15000,
  });
  const { data: processing } = useGetProcessingAnalyticsQuery(undefined, {
    skip: !admin,
    pollingInterval: 10000,
  });
  const { data: documents, isError } = useGetDocumentsQuery(
    { skip: 0, limit: documentLimit },
    { pollingInterval: 5000 },
  );

  // The document list is permission-scoped and capped; only admin analytics cover the full workspace.
  const visible = useMemo(() => {
    const counts: Record<string, number> = {};
    const sizes = new Map<string, number>();
    for (const doc of documents?.documents ?? []) {
      counts[doc.status] = (counts[doc.status] ?? 0) + 1;
      const type = doc.file_type || "unknown";
      sizes.set(type, (sizes.get(type) ?? 0) + (doc.file_size ?? 0));
    }
    return {
      counts,
      types: Array.from(sizes, ([file_type, bytes]) => ({ file_type, bytes })),
    };
  }, [documents]);
  const counts: Record<string, number> =
    processing?.status_counts ?? visible.counts;
  const totalDocs = Object.values(counts).reduce(
    (total, count) => total + count,
    0,
  );
  const processingNow = counts.processing ?? 0;
  const inQueue =
    (counts.uploaded ?? 0) + processingNow + (counts.text_extracted ?? 0);
  const failed = counts.failed ?? 0;
  const indexed = counts.indexed ?? 0;
  const indexedPct = totalDocs ? (100 * indexed) / totalDocs : 0;
  const queuePct = totalDocs ? (100 * inQueue) / totalDocs : 0;
  const failPct = totalDocs ? (100 * failed) / totalDocs : 0;
  const times: { avg_seconds: number }[] =
    processing?.avg_time_to_process_by_type ?? [];
  const avgSeconds = times.length
    ? times.reduce((sum, row) => sum + row.avg_seconds, 0) / times.length
    : 0;
  const types: { file_type: string; bytes: number }[] =
    storage?.by_type ?? visible.types;
  const storageBytes = types.reduce((sum, item) => sum + item.bytes, 0);
  const limited = !processing?.status_counts && totalDocs === documentLimit;
  const instrument = {
    layout: narrow ? "stack" : "inline",
    showScaleNumbers: false,
    size: narrow ? 100 : 88,
  } as const;
  const tile = {
    ...panel,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    px: { xs: 0.5, sm: 2 },
    py: 1.75,
  };
  const stages: { label: string; status: SegmentStatus; value: number }[] = [
    {
      label: "Upload",
      status: totalDocs ? "complete" : "pending",
      value: totalDocs,
    },
    {
      label: "Postgres",
      status: processingNow ? "active" : totalDocs ? "complete" : "pending",
      value: totalDocs,
    },
    {
      label: "Elastic",
      status: indexed ? "complete" : processingNow ? "active" : "pending",
      value: indexed,
    },
    {
      label: "Qdrant",
      status: indexed ? "complete" : inQueue ? "active" : "pending",
      value: indexed,
    },
    {
      label: "Ready",
      status: failed && !indexed ? "failed" : indexed ? "complete" : "pending",
      value: indexed,
    },
  ];

  if (!documents && !processing?.status_counts) {
    return isError ? (
      <Alert severity="error">Document data unavailable.</Alert>
    ) : (
      <Skeleton variant="rounded" height={150} />
    );
  }

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 1500, mx: "auto" }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={2}
        flexWrap="wrap"
      >
        <Stack direction="row" alignItems="center" gap={2} flexWrap="wrap">
          <Typography variant="h2">Document overview</Typography>
          <LiveTicker
            label={limited ? "Most recent" : "Live telemetry"}
            value={`${totalDocs} docs`}
            help={{
              title: "Document count",
              body: limited
                ? "Based on the latest 1,000 accessible documents."
                : "Documents across all processing states.",
              details: [
                { label: "Indexed", value: String(indexed) },
                { label: "In queue", value: String(inQueue) },
                { label: "Failed", value: String(failed) },
              ],
            }}
          />
        </Stack>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button
            component={Link}
            to="/documents"
            variant="outlined"
            startIcon={<DescriptionOutlined />}
          >
            Documents
          </Button>
          <Button
            component={Link}
            to="/chat"
            variant="contained"
            startIcon={<AutoAwesomeOutlined />}
          >
            Research Desk
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" },
          gap: { xs: 1.5, sm: 2 },
        }}
      >
        <Paper
          component={Link}
          to="/documents"
          aria-label="View indexed documents"
          sx={{
            ...tile,
            textDecoration: "none",
            "&:hover": { borderColor: "primary.main" },
          }}
        >
          <PrecisionDial
            {...instrument}
            value={indexedPct}
            label="Indexed"
            unit="%"
            precision={1}
            status={
              indexedPct >= 90 ? "ok" : indexedPct >= 50 ? "warn" : "active"
            }
            help={{
              title: "Indexed",
              reading: `${indexed} of ${totalDocs} documents`,
              body: "Documents ready to search in Research Desk.",
              footer: "Open Documents",
            }}
          />
        </Paper>
        <Paper sx={tile}>
          <ArcMeter
            {...instrument}
            value={queuePct}
            label="In queue"
            displayValue={String(inQueue)}
            status={inQueue ? "warn" : "ok"}
            help={{
              title: "In queue",
              reading: `${inQueue} in flight · ${queuePct.toFixed(1)}%`,
              body: "Documents uploading, parsing, or embedding.",
              details: [
                { label: "Processing now", value: String(processingNow) },
              ],
            }}
          />
        </Paper>
        <Paper sx={tile}>
          <NeedleGauge
            {...instrument}
            value={failPct}
            label="Failure rate"
            unit="%"
            precision={1}
            status={failPct > 5 ? "error" : failPct > 0 ? "warn" : "ok"}
            help={{
              title: "Failure rate",
              reading: `${failed} of ${totalDocs} documents`,
              body: "Share of documents that failed processing.",
              footer:
                failPct > 5 ? "Inspect failed documents and logs." : undefined,
            }}
          />
        </Paper>
        <Paper sx={tile}>
          {admin ? (
            <NeedleGauge
              {...instrument}
              value={avgSeconds}
              max={Math.max(avgSeconds * 1.5, 60)}
              label="Avg time"
              displayValue={times.length ? formatSeconds(avgSeconds) : "—"}
              status={times.length ? "active" : "idle"}
              help={{
                title: "Average processing time",
                body: "Mean of the processing times by file type, in minutes and seconds.",
                reading: times.length
                  ? `${avgSeconds.toFixed(1)} seconds`
                  : "No timing data",
              }}
            />
          ) : (
            <NeedleGauge
              {...instrument}
              value={indexedPct}
              label="Ready"
              displayValue={String(indexed)}
              status="active"
              help="Number of indexed documents available for research."
            />
          )}
        </Paper>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1.8fr) minmax(280px, 1fr)",
          },
          gap: 2,
        }}
      >
        {admin && <ActivityChart />}
        <Paper sx={panel}>
          <Typography variant="h5" component="h2" sx={title}>
            <AccountTreeOutlined /> Processing pipeline
          </Typography>
          <Stack alignItems="center" gap={1}>
            <SegmentRing
              segments={stages.map((stage) => ({
                ...stage,
                key: stage.label,
                help: {
                  title: stage.label,
                  body: `Documents at the ${stage.label} stage.`,
                  reading: `${stage.value} · ${stage.status}`,
                },
              }))}
              size={130}
              centerLabel="Ready"
              centerValue={String(indexed)}
              help={{
                title: "Processing pipeline",
                body: "Document stages from upload through indexing.",
                reading: `${indexed} ready`,
                details: stages.map((stage) => ({
                  label: stage.label,
                  value: String(stage.value),
                })),
              }}
            />
            <Typography variant="caption" color="text.secondary">
              {processingNow} processing ·{" "}
              <Box component="span" color={failed ? "error.main" : "inherit"}>
                {failed} failed
              </Box>
            </Typography>
          </Stack>
        </Paper>
        <Paper sx={panel}>
          <Typography variant="h5" component="h2" sx={title}>
            <StorageOutlined /> Storage by file type
            <Box
              component="span"
              sx={{
                ml: "auto",
                fontVariantNumeric: "tabular-nums",
                whiteSpace: "nowrap",
              }}
            >
              {formatBytes(storageBytes)}
            </Box>
          </Typography>
          <Stack spacing={1.75}>
            {!types.length && (
              <Typography color="text.secondary" variant="body2">
                No files stored.
              </Typography>
            )}
            {[...types]
              .sort((a, b) => b.bytes - a.bytes)
              .slice(0, 6)
              .map(({ file_type, bytes }) => {
                const percent = storageBytes ? (bytes * 100) / storageBytes : 0;
                return (
                  <Box key={file_type}>
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      gap={1}
                      sx={{ mb: 0.5 }}
                    >
                      <Typography
                        variant="body2"
                        noWrap
                        fontWeight={600}
                        title={file_type}
                      >
                        {file_type.toUpperCase()}
                      </Typography>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                          fontVariantNumeric: "tabular-nums",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {formatBytes(bytes)} · {percent.toFixed(1)}%
                      </Typography>
                    </Stack>
                    <LinearProgress
                      aria-label={`${file_type} share of storage`}
                      variant="determinate"
                      value={percent}
                      sx={{
                        height: 6,
                        borderRadius: 2,
                        bgcolor: "action.hover",
                      }}
                    />
                  </Box>
                );
              })}
          </Stack>
        </Paper>
        {summary && (
          <Paper sx={panel}>
            <Typography variant="h5" component="h2" sx={title}>
              <InsertChartOutlined /> Workspace totals
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: 1.5,
              }}
            >
              {[
                { label: "Uploads", value: summary.totals?.events?.uploads },
                { label: "Views", value: summary.totals?.events?.views },
                { label: "Searches", value: summary.totals?.events?.searches },
                {
                  label: "File types",
                  value: summary.documents_by_type?.length,
                },
              ].map(({ label, value }) => (
                <Box
                  key={label}
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    bgcolor: "background.default",
                  }}
                >
                  <LiveTicker
                    label={label}
                    value={value ?? "—"}
                    live={false}
                    help={`Workspace total for ${label.toLowerCase()}.`}
                  />
                </Box>
              ))}
            </Box>
          </Paper>
        )}
      </Box>
    </Stack>
  );
}
