import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useTheme,
} from "@mui/material";
import { OpenInNew, Refresh } from "@mui/icons-material";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useGetMonitoringSnapshotQuery } from "../store/api";
import {
  PrecisionDial,
  scaleLimit,
  type InstrumentStatus,
} from "../components/instruments";
import {
  DependencyRows,
  dependencyHealth,
  parseDependencyStatus,
} from "../components/instruments/DependencyStatus";

const POLL_MS = 5_000;
const STALE_MS = 3 * POLL_MS;
const CHART_HEIGHT = 212;
const panel = { minWidth: 0, p: 2, borderRadius: 2 };
const pair = {
  display: "grid",
  gap: 2,
  gridTemplateColumns: "minmax(0, 1fr)",
  "@container (min-width: 760px)": {
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  },
};
const axisTick = { fontSize: 13 };
const chartTime = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const formatTime = (seconds: number) =>
  measured(seconds) ? chartTime.format(seconds * 1000) : "";

interface Gauges {
  backend_up?: boolean | null;
  cpu_pct?: number | null;
  memory_pct?: number | null;
  memory_used_bytes?: number | null;
  memory_total_bytes?: number | null;
  disk_pct?: number | null;
  disk_used_bytes?: number | null;
  disk_total_bytes?: number | null;
  process_rss_bytes?: number | null;
  request_rate_rps?: number | null;
  error_rate_rps?: number | null;
  latency_avg_ms?: number | null;
  latency_p95_ms?: number | null;
  success_rate_pct?: number | null;
  websockets?: number | null;
  celery_workers_online?: number | null;
  celery_tasks_running?: number | null;
}

type Sample = { t: number; v: number | null };
type Series = Partial<
  Record<"request_rate" | "error_rate" | "latency_s" | "cpu", Sample[]>
>;
type Endpoint = { method: string; endpoint: string; value: number | null };
interface Snapshot {
  generated_at?: string;
  overall?: string;
  grafana_url?: string;
  warnings?: string[];
  gauges?: Gauges;
  series?: Series;
  dependencies?: { dependencies?: Record<string, unknown> };
  status_codes?: { status: string; value: number | null }[];
  top_endpoints?: Endpoint[];
}

function measured(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function formatBytes(bytes?: number | null) {
  if (!measured(bytes) || bytes < 0) return "—";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const i = Math.min(
    Math.floor(Math.log2(Math.max(bytes, 1)) / 10),
    units.length - 1,
  );
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

function formatRate(value?: number | null) {
  if (!measured(value)) return "—";
  if (value > 0 && value < 0.01) return "<0.01";
  return value.toLocaleString(undefined, {
    maximumFractionDigits: value < 10 ? 2 : 1,
  });
}

function grafanaLink(base: string | undefined, mode: string) {
  if (!base || !/^https?:\/\//i.test(base)) return;
  try {
    const url = new URL(base);
    if (url.username || url.password) return;
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/d/indoc-overview/indoc-enterprise-overview`;
    url.search = new URLSearchParams({ kiosk: "tv", theme: mode }).toString();
    url.hash = "";
    return url.href;
  } catch {
    return;
  }
}

function loadStatus(
  value: number | null | undefined,
  warning: number,
  critical: number,
): InstrumentStatus {
  if (!measured(value)) return "idle";
  return value >= critical ? "error" : value >= warning ? "warn" : "ok";
}

function Instruments({ gauges }: { gauges: Gauges }) {
  const container = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setCompact(entry.contentRect.width < 460),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  const dial = compact
    ? { layout: "inline" as const, size: 128 }
    : { layout: "stack" as const, size: 176 };
  const group = {
    display: "grid",
    alignItems: "start",
    gap: 1,
    mt: 1.5,
    gridTemplateColumns: compact
      ? "minmax(0, 1fr)"
      : "repeat(3, minmax(0, 1fr))",
    ...(compact && { "& > div": { justifyContent: "flex-start", gap: 2 } }),
  };
  const {
    cpu_pct,
    memory_pct,
    disk_pct,
    request_rate_rps,
    latency_p95_ms,
    success_rate_pct,
  } = gauges;
  return (
    <Box
      ref={container}
      sx={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: 2,
        "@container (min-width: 940px)": {
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        },
      }}
    >
      <Paper component="section" aria-labelledby="host-resources" sx={panel}>
        <Stack
          direction="row"
          alignItems="baseline"
          justifyContent="space-between"
          gap={1}
          flexWrap="wrap"
        >
          <Typography id="host-resources" component="h2" variant="h5">
            Host resources
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Latest sample
          </Typography>
        </Stack>
        <Box sx={group}>
          <PrecisionDial
            {...dial}
            label="CPU"
            value={cpu_pct}
            unit="%"
            status={loadStatus(cpu_pct, 80, 95)}
            help={{
              title: "Host CPU",
              body: "CPU utilization. Warning at 80%, critical at 95%.",
            }}
          />
          <PrecisionDial
            {...dial}
            label="Memory"
            value={memory_pct}
            unit="%"
            status={loadStatus(memory_pct, 80, 90)}
            help={{
              title: "Host memory",
              body: "Memory in use. Warning at 80%, critical at 90%.",
              details: [
                { label: "Used", value: formatBytes(gauges.memory_used_bytes) },
                {
                  label: "Total",
                  value: formatBytes(gauges.memory_total_bytes),
                },
              ],
            }}
          />
          <PrecisionDial
            {...dial}
            label="Disk"
            value={disk_pct}
            unit="%"
            status={loadStatus(disk_pct, 80, 90)}
            help={{
              title: "Root volume",
              body: "Disk space in use. Warning at 80%, critical at 90%.",
              details: [
                { label: "Used", value: formatBytes(gauges.disk_used_bytes) },
                { label: "Total", value: formatBytes(gauges.disk_total_bytes) },
              ],
            }}
          />
        </Box>
      </Paper>
      <Paper component="section" aria-labelledby="api-performance" sx={panel}>
        <Stack
          direction="row"
          alignItems="baseline"
          justifyContent="space-between"
          gap={1}
          flexWrap="wrap"
        >
          <Typography id="api-performance" component="h2" variant="h5">
            API performance
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Last 5 min
          </Typography>
        </Stack>
        <Box sx={group}>
          <PrecisionDial
            {...dial}
            label="Requests / sec"
            value={request_rate_rps}
            unit=""
            status="active"
            max={scaleLimit(request_rate_rps, 10)}
            displayValue={formatRate(request_rate_rps)}
            help={{
              title: "Requests per second",
              body: "Average HTTP request rate over 5 minutes, excluding Prometheus scrapes.",
            }}
          />
          <PrecisionDial
            {...dial}
            label="p95 latency"
            value={latency_p95_ms}
            unit=" ms"
            precision={measured(latency_p95_ms) && latency_p95_ms < 10 ? 1 : 0}
            max={scaleLimit(latency_p95_ms, 1000)}
            status={loadStatus(latency_p95_ms, 500, 2000)}
            help={{
              title: "95th percentile",
              body: "95% of requests completed within this duration. Warning at 500 ms, critical at 2,000 ms.",
            }}
          />
          <PrecisionDial
            {...dial}
            label="Success (non-5xx)"
            value={success_rate_pct}
            unit="%"
            status={
              !measured(success_rate_pct)
                ? "idle"
                : success_rate_pct < 95
                  ? "error"
                  : success_rate_pct < 99
                    ? "warn"
                    : "ok"
            }
            help={{
              title: "Non-5xx responses",
              body: "Includes 4xx responses. Warning below 99%, critical below 95%.",
            }}
          />
        </Box>
      </Paper>
    </Box>
  );
}

function OperatingMetrics({
  gauges,
  healthy,
}: {
  gauges: Gauges;
  healthy: string;
}) {
  const up = gauges.backend_up;
  const average = gauges.latency_avg_ms;
  const metrics = [
    {
      label: "API target",
      value: up == null ? "Unknown" : up ? "Up" : "Down",
      color: up == null ? "text.secondary" : up ? "success.main" : "error.main",
    },
    { label: "API RSS", value: formatBytes(gauges.process_rss_bytes) },
    { label: "WebSockets", value: gauges.websockets },
    { label: "Healthy checks", value: healthy },
    { label: "Celery workers", value: gauges.celery_workers_online },
    { label: "Tasks running", value: gauges.celery_tasks_running },
    {
      label: "Avg latency · 5m",
      value: measured(average)
        ? `${average.toFixed(average < 10 ? 1 : 0)} ms`
        : "—",
    },
    { label: "5xx / sec · 5m", value: formatRate(gauges.error_rate_rps) },
  ];
  return (
    <Paper
      component="dl"
      aria-label="Operating metrics"
      sx={{
        display: "grid",
        m: 0,
        borderRadius: 2,
        overflow: "hidden",
        gap: "1px",
        bgcolor: "divider",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        "@container (min-width: 480px)": {
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
        },
        "@container (min-width: 960px)": {
          gridTemplateColumns: "repeat(8, minmax(0, 1fr))",
        },
      }}
    >
      {metrics.map(({ label, value, color }) => (
        <Box
          key={label}
          sx={{ p: 1.5, bgcolor: "background.paper", overflowWrap: "anywhere" }}
        >
          <Typography component="dt" variant="body2" color="text.secondary">
            {label}
          </Typography>
          <Typography
            component="dd"
            variant="h4"
            sx={{ m: 0, mt: 0.5, color, fontVariantNumeric: "tabular-nums" }}
          >
            {value ?? "—"}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
}

type TrendKey = "requests" | "errors" | "ms" | "cpu";
type TrendRow = { t: number } & Partial<Record<TrendKey, number | null>>;

function trendRows(series?: Series) {
  const byTime = new Map<number, TrendRow>();
  function add(key: TrendKey, samples?: Sample[], factor = 1) {
    for (const { t, v } of samples ?? []) {
      if (!measured(t)) continue;
      const row: TrendRow = byTime.get(t) ?? { t };
      row[key] = measured(v) ? v * factor : null;
      byTime.set(t, row);
    }
  }
  add("requests", series?.request_rate);
  add("errors", series?.error_rate);
  add("ms", series?.latency_s, 1000);
  add("cpu", series?.cpu);

  // Prometheus can omit a whole step (30 s in the 30 min query). Break the line there, too.
  const rows: TrendRow[] = [];
  for (const row of [...byTime.values()].sort((a, b) => a.t - b.t)) {
    const previous = rows[rows.length - 1];
    if (previous && row.t - previous.t > 30) rows.push({ t: previous.t + 30 });
    rows.push(row);
  }
  return rows;
}

function ChartCard({
  title,
  subtitle,
  height = CHART_HEIGHT,
  children,
}: {
  title: string;
  subtitle: string;
  height?: number;
  children: ReactElement | null;
}) {
  return (
    <Paper component="section" aria-label={title} sx={panel}>
      <Typography component="h2" variant="h5">
        {title}
      </Typography>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ mt: 0.25, mb: 2 }}
      >
        {subtitle}
      </Typography>
      {children ? (
        <ResponsiveContainer width="100%" height={height}>
          {children}
        </ResponsiveContainer>
      ) : (
        <Box sx={{ height, display: "grid", placeItems: "center" }}>
          <Typography variant="body2" color="text.secondary">
            No samples in this window
          </Typography>
        </Box>
      )}
    </Paper>
  );
}

function Charts({ snapshot }: { snapshot: Snapshot }) {
  const { palette } = useTheme();
  const rows = useMemo(() => trendRows(snapshot.series), [snapshot.series]);
  const statusBars = (snapshot.status_codes ?? []).flatMap(
    ({ status, value }) =>
      measured(value)
        ? [
            {
              status,
              count: value,
              display: Math.round(value).toLocaleString(),
            },
          ]
        : [],
  );
  const tooltip = {
    backgroundColor: palette.background.paper,
    border: `1px solid ${palette.divider}`,
    color: palette.text.primary,
    borderRadius: 8,
    fontSize: 13,
  };
  const axis = {
    tick: axisTick,
    stroke: palette.text.secondary,
    tickLine: false,
    axisLine: false,
  };

  function trend(
    title: string,
    subtitle: string,
    lines: { key: TrendKey; name: string; color: string }[],
  ) {
    const hasSamples = lines.some(({ key }) =>
      rows.some((row) => measured(row[key])),
    );
    return (
      <ChartCard title={title} subtitle={`${subtitle} · Last 30 min`}>
        {hasSamples ? (
          <AreaChart
            data={rows}
            margin={{ top: 6, right: 16, left: 0, bottom: 0 }}
          >
            <CartesianGrid stroke={palette.divider} vertical={false} />
            <XAxis
              {...axis}
              type="number"
              dataKey="t"
              domain={["dataMin", "dataMax"]}
              tickFormatter={formatTime}
              minTickGap={24}
            />
            <YAxis
              {...axis}
              width={50}
              domain={lines[0].key === "cpu" ? [0, 100] : [0, "auto"]}
            />
            <Tooltip
              contentStyle={tooltip}
              labelFormatter={formatTime}
              formatter={(value) =>
                measured(value)
                  ? value.toLocaleString(undefined, {
                      maximumFractionDigits: 3,
                    })
                  : "—"
              }
            />
            {lines.length > 1 && (
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 13 }} />
            )}
            {lines.map(({ key, name, color }) => {
              const available = rows.some((row) => measured(row[key]));
              const isolated = rows.some(
                (row, i) =>
                  measured(row[key]) &&
                  !measured(rows[i - 1]?.[key]) &&
                  !measured(rows[i + 1]?.[key]),
              );
              return (
                <Area
                  key={key}
                  dataKey={key}
                  name={available ? name : `${name} (no samples)`}
                  stroke={color}
                  strokeWidth={2}
                  fill={color}
                  fillOpacity={0.06}
                  dot={isolated ? { r: 2 } : false}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              );
            })}
          </AreaChart>
        ) : null}
      </ChartCard>
    );
  }

  return (
    <Box sx={pair}>
      {trend("Request traffic", "Requests and server errors per second", [
        { key: "requests", name: "Requests/s", color: palette.primary.main },
        { key: "errors", name: "5xx/s", color: palette.error.main },
      ])}
      {trend("Average latency", "Mean request duration in ms", [
        { key: "ms", name: "Average (ms)", color: palette.info.main },
      ])}
      {trend("CPU utilization", "Host CPU usage in %", [
        { key: "cpu", name: "CPU (%)", color: palette.primary.main },
      ])}
      <ChartCard
        title="Status codes · 1h"
        subtitle="Requests by HTTP status"
        height={Math.max(CHART_HEIGHT, statusBars.length * 30 + 36)}
      >
        {statusBars.length ? (
          <BarChart data={statusBars} layout="vertical" margin={{ right: 64 }}>
            <CartesianGrid stroke={palette.divider} horizontal={false} />
            <XAxis {...axis} type="number" allowDecimals={false} />
            <YAxis
              {...axis}
              type="category"
              dataKey="status"
              width={40}
              interval={0}
            />
            <Tooltip
              contentStyle={tooltip}
              cursor={{ fill: palette.action.hover }}
              formatter={(value) =>
                measured(value) ? Math.round(value).toLocaleString() : "—"
              }
            />
            <Bar
              dataKey="count"
              name="Requests"
              maxBarSize={24}
              fill={palette.primary.main}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="display"
                position="right"
                fill={palette.text.primary}
                fontSize={13}
              />
            </Bar>
          </BarChart>
        ) : null}
      </ChartCard>
    </Box>
  );
}

function TopEndpoints({ endpoints }: { endpoints: Endpoint[] }) {
  const [showPaths, setShowPaths] = useState(false);
  return (
    <Paper component="section" aria-labelledby="top-endpoints" sx={panel}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        flexWrap="wrap"
        gap={1}
        sx={{ mb: 1.5 }}
      >
        <Typography id="top-endpoints" component="h2" variant="h5">
          Top endpoints · 1h
        </Typography>
        {endpoints.length > 0 && (
          <Button
            aria-expanded={showPaths}
            onClick={() => setShowPaths(!showPaths)}
            sx={{ fontSize: 14, p: 0.5 }}
          >
            {showPaths ? "Hide paths" : "Show paths"}
          </Button>
        )}
      </Stack>
      {endpoints.length ? (
        <Box sx={{ overflowX: "auto" }}>
          <Table
            size="small"
            aria-label="Top endpoints"
            sx={{
              "& .MuiTableCell-root": {
                px: 0.75,
                py: 1,
                borderColor: "divider",
                fontSize: 13,
              },
              "& .MuiTableCell-head": {
                color: "text.secondary",
                fontWeight: 550,
              },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Method</TableCell>
                {showPaths && <TableCell>Endpoint</TableCell>}
                <TableCell align="right">Requests</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {endpoints.map(({ method, endpoint, value }, index) => (
                <TableRow key={`${method}-${endpoint}`}>
                  <TableCell>{index + 1}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>
                    {method || "—"}
                  </TableCell>
                  {showPaths && (
                    <TableCell
                      sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}
                    >
                      {endpoint?.split(/[?#]/, 1)[0] || "—"}
                    </TableCell>
                  )}
                  <TableCell
                    align="right"
                    sx={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {measured(value) ? Math.round(value).toLocaleString() : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">
          No samples in this window
        </Typography>
      )}
    </Paper>
  );
}

function SnapshotDetails({ snapshot }: { snapshot: Snapshot }) {
  const gauges = snapshot.gauges ?? {};
  const { rows, healthy, total } = dependencyHealth(
    snapshot.dependencies?.dependencies,
  );
  return (
    <>
      <Instruments gauges={gauges} />
      <OperatingMetrics
        gauges={gauges}
        healthy={total ? `${healthy}/${total}` : "—"}
      />
      <Charts snapshot={snapshot} />
      <Box sx={pair}>
        <Paper
          component="section"
          aria-labelledby="dependency-checks"
          sx={panel}
        >
          <Typography
            id="dependency-checks"
            component="h2"
            variant="h5"
            sx={{ mb: 1.5 }}
          >
            Dependencies
          </Typography>
          {total ? (
            <DependencyRows rows={rows} />
          ) : (
            <Typography variant="body2" color="text.secondary">
              No dependency checks available
            </Typography>
          )}
        </Paper>
        <TopEndpoints endpoints={snapshot.top_endpoints ?? []} />
      </Box>
    </>
  );
}

export default function MonitoringPage() {
  const { palette } = useTheme();
  const [denied, setDenied] = useState(false);
  const { data, isFetching, error, refetch, fulfilledTimeStamp } =
    useGetMonitoringSnapshotQuery(undefined, {
      pollingInterval: POLL_MS,
      refetchOnFocus: true,
      refetchOnReconnect: true,
      skip: denied,
    });
  const status =
    error &&
    ("originalStatus" in error
      ? error.originalStatus
      : "status" in error
        ? error.status
        : undefined);
  const forbidden = denied || status === 401 || status === 403;
  // RTK Query retains the previous success across rejections. Stop subscribing on access loss.
  useEffect(() => {
    if (forbidden) setDenied(true);
  }, [forbidden]);

  const snapshot: Snapshot | undefined = forbidden ? undefined : data;
  const generated = Date.parse(snapshot?.generated_at ?? "");
  const timestamp = measured(generated) ? generated : fulfilledTimeStamp;
  // A server clock ahead of the browser must not mask a stalled poll.
  const expiresAt =
    timestamp == null
      ? undefined
      : Math.min(timestamp, fulfilledTimeStamp ?? timestamp) + STALE_MS;
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    if (expiresAt == null || expiresAt <= Date.now()) return;
    const timer = window.setTimeout(
      () => setExpired(expiresAt),
      expiresAt - Date.now(),
    );
    return () => window.clearTimeout(timer);
  }, [expiresAt]);

  const stale =
    !!snapshot &&
    (!!error ||
      expiresAt == null ||
      expiresAt === expired ||
      Date.now() >= expiresAt);
  const health = parseDependencyStatus(snapshot?.overall);
  const grafana = grafanaLink(snapshot?.grafana_url, palette.mode);
  const title = (
    <Typography variant="h1" sx={{ fontSize: 26 }}>
      Monitoring
    </Typography>
  );
  if (forbidden) {
    return (
      <Stack spacing={2}>
        {title}
        <Alert severity="error">
          Access denied. Monitoring requires administrator access.
        </Alert>
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        containerType: "inline-size",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: 2,
        pb: 2,
      }}
    >
      <Stack
        component="header"
        direction="row"
        flexWrap="wrap"
        justifyContent="space-between"
        alignItems="center"
        gap={1.5}
      >
        <Box>
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.25}>
            {title}
            {snapshot && (
              <Chip
                size="small"
                variant="outlined"
                sx={{ fontSize: 13 }}
                label={stale ? `Last health: ${health.label}` : health.label}
                color={stale ? "default" : health.color}
              />
            )}
          </Stack>
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              columnGap: 2,
              rowGap: 0.25,
              mt: 0.75,
              color: "text.secondary",
            }}
          >
            {snapshot && timestamp != null && (
              <Typography
                variant="body2"
                sx={{ fontVariantNumeric: "tabular-nums" }}
              >
                Last successful snapshot:{" "}
                <time dateTime={new Date(timestamp).toISOString()}>
                  {new Date(timestamp).toLocaleString()}
                </time>
              </Typography>
            )}
            <Typography variant="body2">
              Polling every {POLL_MS / 1000}s · Prometheus scrape ~15s
            </Typography>
          </Box>
        </Box>
        <Stack
          direction="row"
          gap={1}
          flexWrap="wrap"
          sx={{ "& .MuiButton-root": { fontSize: 14, px: 1.5, py: 0.75 } }}
        >
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={() => refetch()}
            disabled={isFetching}
          >
            Refresh
          </Button>
          {grafana && (
            <Button
              endIcon={<OpenInNew />}
              href={grafana}
              target="_blank"
              rel="noopener noreferrer"
            >
              Grafana
            </Button>
          )}
        </Stack>
      </Stack>
      {!snapshot &&
        (error || !isFetching ? (
          <Alert severity="error">
            Could not load the monitoring snapshot. Retrying automatically.
          </Alert>
        ) : (
          <LinearProgress aria-label="Loading monitoring snapshot" />
        ))}
      {stale && (
        <Alert severity="warning">
          {error ? "Poll failed." : `No new snapshot in ${STALE_MS / 1000}s.`}{" "}
          Showing stale data from the last successful snapshot.
        </Alert>
      )}
      {!!snapshot?.warnings?.length && (
        <Alert severity="warning">
          Some Prometheus metrics are unavailable. Missing readings are shown as
          —.
        </Alert>
      )}
      {snapshot && <SnapshotDetails snapshot={snapshot} />}
    </Box>
  );
}
