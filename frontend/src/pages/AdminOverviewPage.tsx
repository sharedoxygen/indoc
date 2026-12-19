import { useMemo, type ReactNode } from "react";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PrecisionDial, scaleLimit } from "../components/instruments";
import {
  useGetAnalyticsStorageQuery,
  useGetAnalyticsSummaryQuery,
  useGetAnalyticsTimeseriesQuery,
  useGetProcessingAnalyticsQuery,
} from "../store/api";

const refresh = { pollingInterval: 15000, refetchOnMountOrArgChange: true };
const panel = { p: { xs: 2, sm: 2.5 }, borderRadius: 2, minWidth: 0 };
const columns = {
  display: "grid",
  gap: 2,
  gridTemplateColumns: {
    xs: "minmax(0, 1fr)",
    lg: "minmax(0, 1.6fr) minmax(0, 1fr)",
  },
};
const heading = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 1,
  mb: 2,
};
const supporting = { fontSize: 13, color: "text.secondary" };
const number = new Intl.NumberFormat("en-US");
const chartDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

type StorageRow = { file_type: string; bytes: number };
type Counts = Record<string, number>;
type QueryState = {
  isError: boolean;
  isFetching: boolean;
  error?: unknown;
  refetch: () => unknown;
};

// RTK Query retains both the previous data and the error while retrying a failed refresh.
function snapshot<T>(query: QueryState & { currentData?: T }) {
  return query.isError || query.error != null ? undefined : query.currentData;
}

function QueryMessage({
  query,
  subject,
}: {
  query: QueryState;
  subject: string;
}) {
  if (query.isFetching && !query.isError) {
    return (
      <Skeleton
        variant="rounded"
        height={140}
        role="status"
        aria-label={`Loading ${subject}`}
      />
    );
  }
  return (
    <Alert
      severity="error"
      action={
        <Button color="inherit" onClick={() => query.refetch()}>
          Retry
        </Button>
      }
    >
      Could not load {subject}.
    </Alert>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <Typography
      role="status"
      sx={{ ...supporting, py: 3, textAlign: "center" }}
    >
      {children}
    </Typography>
  );
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function formatBytes(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log2(Math.max(bytes, 1)) / 10),
    units.length - 1,
  );
  return `${(bytes / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function formatShare(percent: number) {
  if (percent > 0 && percent < 0.1) return "<0.1%";
  if (percent > 99.9 && percent < 100) return ">99.9%";
  return `${percent.toFixed(1)}%`;
}

const statusLabels = {
  ready: "Ready to search",
  preparing: "In progress",
  failed: "Failed",
  partial: "Limited search",
  stored: "Stored without text",
  archived: "Archived",
  other: "Other status",
};

function statusGroup(status: string): keyof typeof statusLabels {
  switch (status) {
    case "indexed":
      return "ready";
    case "pending":
    case "uploaded":
    case "processing":
    case "text_extracted":
      return "preparing";
    case "failed":
      return "failed";
    case "partially_indexed":
      return "partial";
    case "stored":
      return "stored";
    case "archived":
      return "archived";
    default:
      return "other";
  }
}

function groupCounts(counts: Counts) {
  const groups = {
    ready: 0,
    preparing: 0,
    failed: 0,
    partial: 0,
    stored: 0,
    archived: 0,
    other: 0,
  };
  let total = 0;
  for (const [status, count] of Object.entries(counts)) {
    groups[statusGroup(status)] += count;
    total += count;
  }
  return { groups, total };
}

const statusHelp = {
  ready: "Documents with searchable text that can be used in Research Desk.",
  preparing: "Documents waiting to start or being prepared for search.",
  failed: "Documents that could not be prepared or were cancelled.",
};

function DocumentStatus({
  counts,
  query,
}: {
  counts?: Counts;
  query: QueryState;
}) {
  const { palette } = useTheme();
  if (
    !counts ||
    typeof counts !== "object" ||
    Array.isArray(counts) ||
    !Object.values(counts).every(isCount)
  ) {
    return <QueryMessage query={query} subject="document status" />;
  }
  const { groups, total } = groupCounts(counts);
  if (!total) {
    return (
      <Paper sx={panel}>
        <Empty>No documents in the workspace yet.</Empty>
      </Paper>
    );
  }

  const colors = {
    ready: palette.primary.main,
    preparing: palette.text.secondary,
    failed: groups.failed ? palette.error.main : palette.text.secondary,
  };
  const additional = (
    ["partial", "stored", "archived", "other"] as const
  ).filter((key) => groups[key]);
  return (
    <Paper
      component="section"
      aria-label="Document status"
      sx={{ ...panel, px: { xs: 1, sm: 2 } }}
    >
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(4, minmax(0, 1fr))",
          },
          rowGap: 2.5,
          justifyItems: "center",
          "& > *": { width: "100%", maxWidth: 200 },
        }}
      >
        <PrecisionDial
          label="Documents"
          value={total}
          max={scaleLimit(total, 10)}
          unit=""
          precision={0}
          displayValue={number.format(total)}
          size={144}
          color={palette.text.primary}
          subtitle="All statuses"
          help={{
            title: "Documents",
            body: "Each document is counted once, using its current status.",
          }}
        />
        {(["ready", "preparing", "failed"] as const).map((key) => {
          const count = groups[key];
          const percent = (count * 100) / total;
          return (
            <PrecisionDial
              key={key}
              label={statusLabels[key]}
              value={percent}
              max={100}
              unit="%"
              precision={1}
              displayValue={formatShare(percent)}
              size={144}
              color={colors[key]}
              subtitle={`${number.format(count)} ${count === 1 ? "document" : "documents"}`}
              help={{ title: statusLabels[key], body: statusHelp[key] }}
            />
          );
        })}
      </Box>
      {additional.length > 0 && (
        <Stack
          direction="row"
          flexWrap="wrap"
          justifyContent="center"
          gap={2}
          sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}
        >
          {additional.map((key) => (
            <Typography key={key} sx={supporting}>
              {statusLabels[key]}: <strong>{number.format(groups[key])}</strong>{" "}
              · {formatShare((groups[key] * 100) / total)}
            </Typography>
          ))}
        </Stack>
      )}
    </Paper>
  );
}

function storageByType(rows?: StorageRow[]) {
  if (!Array.isArray(rows)) return;
  const sizes = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    if (!isCount(row?.bytes)) return;
    const label = row.file_type?.toUpperCase() || "Unknown";
    sizes.set(label, (sizes.get(label) ?? 0) + row.bytes);
    total += row.bytes;
  }
  const types = Array.from(sizes, ([label, bytes]) => ({ label, bytes })).sort(
    (a, b) => b.bytes - a.bytes,
  );
  if (types.length > 5) {
    const rest = types.splice(4);
    types.push({
      label: "Other types",
      bytes: rest.reduce((sum, row) => sum + row.bytes, 0),
    });
  }
  return { total, types };
}

function Storage({ rows, query }: { rows?: StorageRow[]; query: QueryState }) {
  const storage = useMemo(() => storageByType(rows), [rows]);
  const total = storage?.total;
  const types = storage?.types ?? [];
  return (
    <Paper component="section" sx={panel}>
      <Box sx={heading}>
        <Typography variant="h5" component="h2">
          Storage by file type
        </Typography>
        {total != null && types.length > 0 && (
          <Typography sx={{ fontSize: 16, fontWeight: 650 }}>
            {formatBytes(total)}
          </Typography>
        )}
      </Box>
      {total == null ? (
        <QueryMessage query={query} subject="storage by file type" />
      ) : !total ? (
        <Empty>No storage used.</Empty>
      ) : (
        <Stack spacing={2}>
          {types.map(({ label, bytes }) => {
            const percent = (bytes * 100) / total;
            return (
              <Box key={label}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  gap={1}
                  mb={0.75}
                >
                  <Typography
                    noWrap
                    title={label}
                    sx={{ fontSize: 14, fontWeight: 600 }}
                  >
                    {label}
                  </Typography>
                  <Typography sx={{ ...supporting, flexShrink: 0 }}>
                    {types.length > 1 && `${formatBytes(bytes)} · `}
                    {formatShare(percent)}
                  </Typography>
                </Stack>
                <LinearProgress
                  aria-label={`${label} share of storage`}
                  variant="determinate"
                  value={percent}
                  sx={{ height: 6, borderRadius: 1, bgcolor: "action.hover" }}
                />
              </Box>
            );
          })}
        </Stack>
      )}
    </Paper>
  );
}

const series = ["uploads", "views", "searches"] as const;
const eventLabels = {
  uploads: "Uploads",
  views: "Views",
  searches: "Searches",
  downloads: "Downloads",
};
type ActivityKey = (typeof series)[number];
type Activity = Record<ActivityKey, { day: string; count: number }[]>;

function activityByDay(data?: Activity) {
  if (!data) return;
  const days = new Map<string, Record<ActivityKey, number>>();
  for (const key of series) {
    if (!Array.isArray(data[key])) return;
    for (const point of data[key]) {
      if (
        !isCount(point?.count) ||
        typeof point.day !== "string" ||
        !Number.isFinite(Date.parse(point.day))
      )
        return;
      if (!point.count) continue;
      const day = point.day.slice(0, 10);
      // The API groups each action separately and omits days with no events.
      const row = days.get(day) ?? { uploads: 0, views: 0, searches: 0 };
      row[key] += point.count;
      days.set(day, row);
    }
  }
  return Array.from(days.keys())
    .sort()
    .map((day) => ({ day: chartDate.format(new Date(day)), ...days.get(day) }));
}

function ActivityChart() {
  const { palette } = useTheme();
  const query = useGetAnalyticsTimeseriesQuery({ days: 30 }, refresh);
  const data = snapshot(query);
  const activity = useMemo(() => activityByDay(data), [data]);
  const colors = {
    uploads: palette.primary.main,
    views: palette.text.primary,
    searches: palette.text.secondary,
  };
  return (
    <Paper component="section" sx={panel}>
      <Box sx={heading}>
        <Typography variant="h5" component="h2">
          User activity
        </Typography>
        <Typography sx={supporting}>Last 30 days · Active days only</Typography>
      </Box>
      {!activity ? (
        <QueryMessage query={query} subject="user activity" />
      ) : !activity.length ? (
        <Empty>
          No uploads, views or searches recorded in the last 30 days.
        </Empty>
      ) : (
        <Box sx={{ minWidth: 0, overflow: "hidden" }}>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart
              data={activity}
              barGap={1}
              margin={{ top: 8, right: 6, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke={palette.divider} vertical={false} />
              <XAxis
                dataKey="day"
                stroke={palette.text.secondary}
                fontSize={13}
                minTickGap={20}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                stroke={palette.text.secondary}
                fontSize={13}
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip
                cursor={{ fill: palette.action.hover }}
                contentStyle={{
                  backgroundColor: palette.background.paper,
                  border: `1px solid ${palette.divider}`,
                  borderRadius: 8,
                  fontSize: 13,
                }}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 13, paddingTop: 10 }}
              />
              {series.map((key) => (
                <Bar
                  key={key}
                  dataKey={key}
                  name={eventLabels[key]}
                  fill={colors[key]}
                  maxBarSize={28}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Paper>
  );
}

function WorkspaceTotals() {
  const query = useGetAnalyticsSummaryQuery(undefined, refresh);
  const events: Counts | undefined = snapshot(query)?.totals?.events;
  const totals = Object.entries(eventLabels).filter(([key]) =>
    isCount(events?.[key]),
  );
  return (
    <Paper component="section" sx={panel}>
      <Box sx={heading}>
        <Typography variant="h5" component="h2">
          Workspace totals
        </Typography>
        <Typography sx={supporting}>All time</Typography>
      </Box>
      {!events ? (
        <QueryMessage query={query} subject="workspace totals" />
      ) : !totals.length ? (
        <Empty>No workspace totals available.</Empty>
      ) : (
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 1.5,
          }}
        >
          {totals.map(([key, label]) => (
            <Box
              key={key}
              sx={{
                p: { xs: 1.5, sm: 2 },
                bgcolor: "background.default",
                borderRadius: 1.5,
              }}
            >
              <Typography component="dt" sx={supporting}>
                {label}
              </Typography>
              <Typography
                component="dd"
                sx={{
                  fontSize: 24,
                  fontWeight: 650,
                  letterSpacing: "-0.03em",
                  overflowWrap: "anywhere",
                }}
              >
                {number.format(events[key])}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
}

export default function AdminOverviewPage() {
  const processing = useGetProcessingAnalyticsQuery(undefined, refresh);
  const storage = useGetAnalyticsStorageQuery(undefined, refresh);
  return (
    <Stack
      spacing={2}
      sx={{ maxWidth: 1440, mx: "auto", fontVariantNumeric: "tabular-nums" }}
    >
      <Typography variant="h1">Workspace overview</Typography>
      <DocumentStatus
        counts={snapshot(processing)?.status_counts}
        query={processing}
      />
      <Box sx={columns}>
        <ActivityChart />
        <WorkspaceTotals />
      </Box>
      <Storage rows={snapshot(storage)?.by_type} query={storage} />
    </Stack>
  );
}
