import React from "react";
import {
  Box,
  Paper,
  Typography,
  Grid,
  Chip,
  Stack,
  Button,
  TextField,
  Switch,
  FormControlLabel,
} from "@mui/material";
import { Refresh } from "@mui/icons-material";
import {
  useGetSettingsQuery,
  useGetAdminSettingsQuery,
  useGetFeatureFlagsQuery,
  useGetDependenciesHealthQuery,
  useGetMcpStatusQuery,
  useExecuteToolMutation,
} from "../store/api";
import { useAppSelector } from "../hooks/redux";
import {
  DependencyRows,
  dependencyHealth,
} from "../components/instruments/DependencyStatus";

function SettingRow({
  label,
  value,
}: {
  label: string;
  value?: React.ReactNode;
}) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ fontWeight: 550, mb: 0.25 }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          fontSize: 15,
          lineHeight: 1.45,
          wordBreak: "break-word",
          color:
            value == null || value === "" ? "text.disabled" : "text.primary",
        }}
      >
        {value == null || value === "" ? "—" : value}
      </Typography>
    </Box>
  );
}

const SettingsPage: React.FC = () => {
  const { data: settings } = useGetSettingsQuery(undefined);

  const { data: features } = useGetFeatureFlagsQuery(undefined);
  const {
    data: health,
    isFetching,
    isError,
    refetch,
  } = useGetDependenciesHealthQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const { data: mcp } = useGetMcpStatusQuery(undefined);
  const [executeTool, { data: execResult, isLoading: isExecLoading }] =
    useExecuteToolMutation();
  const [command, setCommand] = React.useState("{}");
  const user = useAppSelector((s) => s.auth.user);
  const isAdmin = user?.role === "Admin";

  const [showAdmin, setShowAdmin] = React.useState(false);
  const {
    data: admin,
    isFetching: loadingAdmin,
    isError: adminError,
  } = useGetAdminSettingsQuery(undefined, {
    skip: !isAdmin || !showAdmin,
  });
  const { rows, healthy, total } = dependencyHealth(
    isError ? undefined : health?.dependencies,
  );

  return (
    <Box
      sx={{
        "& .MuiButton-root": { fontSize: 14 },
        "& .MuiChip-root": { fontSize: 13 },
      }}
    >
      <Typography variant="h1" sx={{ fontSize: 26, mb: 2 }}>
        Settings
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, height: "100%" }}>
            <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
              Application
            </Typography>
            <Stack spacing={1.5}>
              <SettingRow label="Name" value={settings?.app_name} />
              <SettingRow label="Version" value={settings?.app_version} />
              <SettingRow
                label="Max upload size"
                value={
                  typeof settings?.max_upload_size === "number"
                    ? `${settings.max_upload_size / 1024 ** 2} MB`
                    : null
                }
              />
              <SettingRow
                label="Allowed extensions"
                value={(settings?.allowed_extensions || []).join(", ")}
              />
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, height: "100%" }}>
            <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
              Feature Flags
            </Typography>
            <Stack spacing={0.75}>
              {features &&
                Object.entries(features).map(([k, v]) => (
                  <FormControlLabel
                    key={k}
                    control={
                      <Switch
                        checked={Boolean(v)}
                        disabled
                        size="small"
                        color="success"
                      />
                    }
                    label={
                      <Typography
                        variant="body2"
                        sx={{
                          "&::first-letter": { textTransform: "uppercase" },
                        }}
                      >
                        {k.replace(/_enabled$/, "").replace(/_/g, " ")}
                      </Typography>
                    }
                    sx={{ m: 0, alignItems: "center" }}
                  />
                ))}
              {!features && <Chip label="No flags loaded" size="small" />}
            </Stack>
          </Paper>
        </Grid>

        {isAdmin && (
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Stack
                direction="row"
                flexWrap="wrap"
                alignItems="center"
                justifyContent="space-between"
                gap={1}
              >
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Admin Settings
                </Typography>
                <Button
                  aria-expanded={showAdmin}
                  onClick={() => setShowAdmin(!showAdmin)}
                  sx={{ p: 0.5 }}
                >
                  {showAdmin ? "Hide details" : "Show details"}
                </Button>
              </Stack>
              {showAdmin && loadingAdmin && (
                <Typography role="status">Loading settings…</Typography>
              )}
              {showAdmin && adminError && (
                <Typography role="alert">
                  Connection details unavailable.
                </Typography>
              )}
              {showAdmin && admin && !adminError && (
                <Grid container spacing={3} sx={{ pt: 2 }}>
                  <Grid item xs={12} sm={6} lg={3}>
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 750, mb: 1.25 }}
                    >
                      Database
                    </Typography>
                    <Stack spacing={1.25}>
                      <SettingRow label="Host" value={admin?.database?.host} />
                      <SettingRow label="Port" value={admin?.database?.port} />
                      <SettingRow
                        label="DB"
                        value={admin?.database?.database}
                      />
                      <SettingRow label="User" value={admin?.database?.user} />
                    </Stack>
                  </Grid>
                  <Grid item xs={12} sm={6} lg={3}>
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 750, mb: 1.25 }}
                    >
                      Elasticsearch
                    </Typography>
                    <Stack spacing={1.25}>
                      <SettingRow
                        label="URL"
                        value={admin?.elasticsearch?.url}
                      />
                      <SettingRow
                        label="Index"
                        value={admin?.elasticsearch?.index}
                      />
                    </Stack>
                  </Grid>
                  <Grid item xs={12} sm={6} lg={3}>
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 750, mb: 1.25 }}
                    >
                      Qdrant
                    </Typography>
                    <Stack spacing={1.25}>
                      <SettingRow label="URL" value={admin?.qdrant?.url} />
                      <SettingRow
                        label="Collection"
                        value={admin?.qdrant?.collection}
                      />
                    </Stack>
                  </Grid>
                  <Grid item xs={12} sm={6} lg={3}>
                    <Typography
                      variant="subtitle2"
                      sx={{ fontWeight: 750, mb: 1.25 }}
                    >
                      Storage
                    </Typography>
                    <SettingRow
                      label="Path"
                      value={admin?.storage?.storage_path}
                    />
                  </Grid>
                </Grid>
              )}
            </Paper>
          </Grid>
        )}

        <Grid item xs={12}>
          <Paper
            component="section"
            aria-labelledby="dependency-health"
            sx={{ p: 3 }}
          >
            <Stack
              direction="row"
              flexWrap="wrap"
              alignItems="center"
              justifyContent="space-between"
              gap={1}
              sx={{ mb: 1.5 }}
            >
              <Box>
                <Typography id="dependency-health" component="h2" variant="h5">
                  Dependency health
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.5 }}
                  role="status"
                >
                  {total > 0
                    ? `${healthy} of ${total} healthy`
                    : isError
                      ? "Dependency checks unavailable"
                      : isFetching
                        ? "Checking dependencies…"
                        : "No dependency checks available"}
                </Typography>
              </Box>
              <Button
                startIcon={<Refresh />}
                disabled={isFetching}
                onClick={() => refetch()}
                sx={{ p: 0.5 }}
              >
                Refresh
              </Button>
            </Stack>
            {total > 0 && <DependencyRows rows={rows} />}
          </Paper>
        </Grid>

        <Grid item xs={12}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="h6" gutterBottom sx={{ fontWeight: 700 }}>
              MCP
            </Typography>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={4}>
                <SettingRow label="Status" value={mcp?.status} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <SettingRow label="Version" value={mcp?.version} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <SettingRow
                  label="Capabilities"
                  value={(mcp?.capabilities || []).join(", ")}
                />
              </Grid>
            </Grid>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              alignItems={{ xs: "stretch", sm: "flex-start" }}
            >
              <TextField
                label="Execute Command (JSON)"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                minRows={2}
                maxRows={8}
                multiline
                fullWidth
                sx={{
                  "& .MuiInputBase-root": {
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: "0.9rem",
                  },
                }}
              />
              <Button
                variant="contained"
                onClick={() => {
                  try {
                    const payload = JSON.parse(command);
                    executeTool(payload);
                  } catch {
                    // ignore parse errors in this minimal UI
                  }
                }}
                disabled={isExecLoading}
                sx={{
                  flexShrink: 0,
                  alignSelf: { sm: "flex-start" },
                  mt: { sm: 1 },
                }}
              >
                Execute
              </Button>
            </Stack>
            {execResult && (
              <Box sx={{ mt: 2 }}>
                <Typography
                  variant="subtitle2"
                  sx={{ mb: 0.75, fontWeight: 700 }}
                >
                  Result
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2,
                    fontFamily:
                      "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                    fontSize: "0.85rem",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    maxHeight: 280,
                    overflow: "auto",
                  }}
                >
                  {JSON.stringify(execResult, null, 2)}
                </Paper>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default SettingsPage;
