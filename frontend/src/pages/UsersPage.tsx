import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
  alpha,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import {
  Add,
  DeleteOutline,
  EditOutlined,
  PersonAddAltOutlined,
  PersonOffOutlined,
  Refresh,
  Search,
} from "@mui/icons-material";
import { isAxiosError } from "axios";
import { useSnackbar } from "notistack";
import { useAppSelector } from "../hooks/redux";
import { http } from "../services/http";

interface User {
  id: number;
  email: string;
  username: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  department?: string | null;
  phone?: string | null;
  location?: string | null;
  manager_id?: number | null;
}

type UserFormData = Omit<User, "id" | "full_name"> & {
  full_name: string;
  password?: string;
};
const roles = ["Admin", "Manager", "Analyst"];
const nameOrder = new Intl.Collator(undefined, {
  sensitivity: "base",
  numeric: true,
});
const displayName = (user: User) => user.full_name || user.username;
const secondary = { fontSize: 13, color: "text.secondary" };
const wideColumn = { display: { xs: "none", lg: "table-cell" } };

function errorMessage(error: unknown, fallback: string) {
  if (!isAxiosError(error)) return fallback;
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return (
      detail
        .map((item) => item.msg)
        .filter(Boolean)
        .join(". ") || fallback
    );
  return typeof detail?.error === "string" ? detail.error : fallback;
}

interface UserDialogProps {
  user: User | null;
  managers: User[];
  onClose: () => void;
  onSaved: () => void;
}

function UserDialog({ user, managers, onClose, onSaved }: UserDialogProps) {
  const { enqueueSnackbar } = useSnackbar();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<UserFormData>(() =>
    user
      ? {
          email: user.email,
          username: user.username,
          full_name: user.full_name || "",
          role: user.role,
          is_active: user.is_active,
          department: user.department,
          phone: user.phone,
          location: user.location,
          manager_id: user.manager_id,
        }
      : {
          email: "",
          username: "",
          full_name: "",
          role: "Analyst",
          is_active: true,
          password: "",
        },
  );

  const submit = async () => {
    if (form.role === "Analyst" && !form.manager_id) {
      enqueueSnackbar("Analysts must be assigned to a manager", {
        variant: "error",
      });
      return;
    }
    setSubmitting(true);
    try {
      if (user) await http.put(`/users/${user.id}`, form);
      else await http.post("/users/", form);
      enqueueSnackbar(
        user ? "User updated successfully" : "User created successfully",
        { variant: "success" },
      );
      onSaved();
    } catch (error) {
      enqueueSnackbar(
        errorMessage(
          error,
          user ? "Failed to update user" : "Failed to create user",
        ),
        { variant: "error" },
      );
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="user-dialog-title"
      PaperProps={{ sx: { borderRadius: "12px" } }}
    >
      <DialogTitle id="user-dialog-title">
        {user ? "Edit user" : "Create new user"}
      </DialogTitle>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <DialogContent sx={{ pt: 1 }}>
          <Stack spacing={2}>
            <TextField
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
            />
            <TextField
              label="Username"
              required
              value={form.username}
              onChange={(event) =>
                setForm({ ...form, username: event.target.value })
              }
            />
            <TextField
              label="Full name"
              required
              value={form.full_name}
              onChange={(event) =>
                setForm({ ...form, full_name: event.target.value })
              }
            />
            <TextField
              select
              variant="outlined"
              label="Role"
              value={form.role}
              onChange={(event) =>
                setForm({ ...form, role: event.target.value })
              }
            >
              {roles.map((role) => (
                <MenuItem key={role} value={role}>
                  {role}
                </MenuItem>
              ))}
              {user && !roles.includes(user.role) && (
                <MenuItem value={user.role}>{user.role}</MenuItem>
              )}
            </TextField>
            {form.role === "Analyst" && (
              <TextField
                select
                variant="outlined"
                label="Manager"
                required
                value={form.manager_id ?? ""}
                helperText="Required for analysts"
                onChange={(event) =>
                  setForm({
                    ...form,
                    manager_id: Number(event.target.value) || undefined,
                  })
                }
              >
                {managers.map((manager) => (
                  <MenuItem key={manager.id} value={manager.id}>
                    {displayName(manager)} ({manager.email})
                  </MenuItem>
                ))}
              </TextField>
            )}
            {!user && (
              <TextField
                label="Password"
                type="password"
                autoComplete="new-password"
                required
                value={form.password}
                onChange={(event) =>
                  setForm({ ...form, password: event.target.value })
                }
                helperText="At least 8 characters, with uppercase, lowercase and a number."
              />
            )}
            <TextField
              label="Department (optional)"
              value={form.department || ""}
              onChange={(event) =>
                setForm({ ...form, department: event.target.value })
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {submitting ? "Saving…" : user ? "Update" : "Create"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function AccountStatus({ active }: { active: boolean }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        gap: 0.75,
        alignItems: "center",
        fontSize: 13,
      }}
    >
      <Box
        component="span"
        sx={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          bgcolor: active ? "success.main" : "text.disabled",
        }}
      />
      {active ? "Active" : "Inactive"}
    </Box>
  );
}

interface DirectoryRowsProps {
  users: User[];
  viewerId: number;
  busy: boolean;
  ascending: boolean;
  onSort: () => void;
  onEdit: (user: User) => void;
  onToggle: (user: User) => void;
  onDelete: (user: User) => void;
}

function DirectoryRows({
  users,
  viewerId,
  busy,
  ascending,
  onSort,
  onEdit,
  onToggle,
  onDelete,
}: DirectoryRowsProps) {
  const compact = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const direction = ascending ? "asc" : "desc";
  const sort = (
    <TableSortLabel active direction={direction} onClick={onSort}>
      User
    </TableSortLabel>
  );
  const rows = users.map((user) => {
    const account = (
      <>
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
          {displayName(user)}
        </Typography>
        <Typography sx={secondary}>{user.email}</Typography>
        <Typography sx={{ ...secondary, display: { lg: "none" } }}>
          {user.username}
          {user.department && ` · ${user.department}`}
        </Typography>
      </>
    );
    const self = user.id === viewerId;
    const actions = [
      { label: "Edit", icon: <EditOutlined />, click: onEdit },
      {
        label: user.is_active ? "Deactivate" : "Activate",
        hidden: self,
        click: onToggle,
        icon: user.is_active ? <PersonOffOutlined /> : <PersonAddAltOutlined />,
      },
      {
        label: "Delete",
        icon: <DeleteOutline />,
        click: onDelete,
        hidden: self,
        destructive: true,
      },
    ];
    const controls = (
      <Stack direction="row" justifyContent="flex-end">
        {actions.map(({ label, icon, click, hidden, destructive }) => {
          if (hidden) return null;
          return (
            <Tooltip key={label} title={`${label} user`} describeChild>
              <span>
                <IconButton
                  size="small"
                  aria-label={`${label} user ${user.email}`}
                  disabled={busy}
                  onClick={() => click(user)}
                  sx={{
                    p: { xs: 1, sm: 0.75 },
                    "& svg": { fontSize: 20 },
                    "&:hover": {
                      color: destructive ? "error.main" : "primary.main",
                    },
                  }}
                >
                  {icon}
                </IconButton>
              </span>
            </Tooltip>
          );
        })}
      </Stack>
    );
    if (compact)
      return (
        <Box
          component="li"
          key={user.id}
          sx={{
            px: 2,
            py: 1.25,
            borderBottom: 1,
            borderColor: "divider",
            overflowWrap: "anywhere",
          }}
        >
          {account}
          <Stack
            direction="row"
            gap={1}
            flexWrap="wrap"
            alignItems="center"
            justifyContent="space-between"
            mt={0.5}
          >
            <Stack direction="row" gap={1.5} sx={{ fontSize: 14 }}>
              {user.role}
              <AccountStatus active={user.is_active} />
            </Stack>
            {controls}
          </Stack>
        </Box>
      );
    return (
      <TableRow key={user.id} hover>
        <TableCell component="th" scope="row">
          {account}
        </TableCell>
        <TableCell sx={wideColumn}>{user.username}</TableCell>
        <TableCell sx={wideColumn}>{user.department || "—"}</TableCell>
        <TableCell>{user.role}</TableCell>
        <TableCell>
          <AccountStatus active={user.is_active} />
        </TableCell>
        <TableCell align="right">{controls}</TableCell>
      </TableRow>
    );
  });

  if (compact)
    return (
      <>
        <Box sx={{ ...secondary, bgcolor: "action.hover", px: 2, py: 1 }}>
          {sort}
        </Box>
        <Box
          component="ul"
          aria-label="User directory"
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          {rows}
        </Box>
      </>
    );
  return (
    <Table
      size="small"
      aria-label="User directory"
      sx={{
        tableLayout: "fixed",
        "& .MuiTableCell-root": {
          borderColor: "divider",
          px: { sm: 1.5, lg: 2 },
          py: 1.25,
          fontSize: 14,
          overflowWrap: "anywhere",
        },
        "& .MuiTableCell-head": {
          ...secondary,
          fontWeight: 600,
          bgcolor: "action.hover",
          borderTop: 1,
          borderColor: "divider",
          py: 1,
        },
      }}
    >
      <TableHead>
        <TableRow>
          <TableCell sortDirection={direction} sx={{ width: { lg: "29%" } }}>
            {sort}
          </TableCell>
          <TableCell sx={wideColumn}>Username</TableCell>
          <TableCell sx={wideColumn}>Department</TableCell>
          <TableCell sx={{ width: { sm: 124, lg: "13%" } }}>Role</TableCell>
          <TableCell sx={{ width: 108 }}>Status</TableCell>
          <TableCell align="right" sx={{ width: 136 }}>
            Actions
          </TableCell>
        </TableRow>
      </TableHead>
      <TableBody>{rows}</TableBody>
    </Table>
  );
}

export default function UsersPage() {
  const viewer = useAppSelector((state) => state.auth.user);
  const admin = viewer?.role === "Admin";
  const { enqueueSnackbar } = useSnackbar();
  const [users, setUsers] = useState<User[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("all");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    if (!admin) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    http
      .get<User[]>("/users/", {
        params: { limit: 500 },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error("Invalid directory response");
        if (!controller.signal.aborted) setUsers(data);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setUsers(null);
        setError(
          errorMessage(
            error,
            "Could not load users. Try refreshing the directory.",
          ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [admin, revision]);

  const changeAccount = async (user: User, action: "delete" | "status") => {
    setSubmitting(true);
    try {
      if (action === "delete") {
        await http.delete(`/users/${user.id}`);
        setDeleting(null);
        enqueueSnackbar("User deleted successfully", { variant: "success" });
      } else {
        await http.patch(`/users/${user.id}/status`, {
          is_active: !user.is_active,
        });
        enqueueSnackbar(
          `User ${user.is_active ? "deactivated" : "activated"} successfully`,
          { variant: "success" },
        );
      }
      refresh();
    } catch (error) {
      const fallback =
        action === "delete"
          ? "Failed to delete user"
          : "Failed to update user status";
      enqueueSnackbar(errorMessage(error, fallback), { variant: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  const directory = users ?? [];
  const active = directory.filter((user) => user.is_active).length;
  const search = query.trim().toLowerCase();
  const matches = directory.filter(
    (user) =>
      (status === "all" || user.is_active === (status === "active")) &&
      (!search ||
        [user.full_name, user.username, user.email, user.department].some(
          (value) => value?.toLowerCase().includes(search),
        )),
  );
  const roleOptions = Array.from(
    new Set(["", ...roles, ...directory.map((user) => user.role), role]),
    (value) => ({
      value,
      label: value || "All roles",
      count: value
        ? matches.filter((user) => user.role === value).length
        : matches.length,
    }),
  );
  const narrow = useMediaQuery((theme: Theme) => theme.breakpoints.down("lg"));
  const compactRoles = narrow || roleOptions.length > roles.length + 1;
  const filtered = matches
    .filter((user) => !role || user.role === role)
    .sort(
      (a, b) =>
        nameOrder.compare(displayName(a), displayName(b)) *
        (ascending ? 1 : -1),
    );
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  const visible = filtered.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const busy = loading || submitting;

  return (
    <Stack gap={2} sx={{ minWidth: 0, "& .MuiButton-root": { fontSize: 14 } }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
        gap={1.5}
      >
        <Box>
          <Typography variant="h1" sx={{ fontSize: 26 }}>
            User directory
          </Typography>
          {admin && users && (
            <Typography
              sx={{ ...secondary, mt: 0.5, fontVariantNumeric: "tabular-nums" }}
            >
              {users.length} {users.length === 1 ? "user" : "users"} · {active}{" "}
              active · {users.length - active} inactive
            </Typography>
          )}
        </Box>
        {admin && (
          <Stack direction="row" gap={1}>
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={refresh}
              disabled={busy}
            >
              Refresh
            </Button>
            {users && (
              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={() => setEditing("new")}
                disabled={busy}
              >
                Add user
              </Button>
            )}
          </Stack>
        )}
      </Stack>
      {!admin && (
        <Alert severity="info">
          Only administrators can view and manage the user directory.
        </Alert>
      )}
      {admin && error && <Alert severity="error">{error}</Alert>}
      {admin && (loading || users) && (
        <Paper
          variant="outlined"
          aria-busy={loading}
          sx={{ borderRadius: "12px", overflow: "hidden" }}
        >
          {loading && <LinearProgress aria-label="Loading users" />}
          {loading && !users && (
            <Typography role="status" sx={{ p: 2 }}>
              Loading users…
            </Typography>
          )}
          {users && (
            <>
              <Stack
                direction="row"
                alignItems="center"
                flexWrap="wrap"
                gap={1.5}
                sx={{ p: 2 }}
              >
                <TextField
                  type="search"
                  variant="outlined"
                  size="small"
                  placeholder={
                    narrow
                      ? "Search users"
                      : "Name, email, username or department"
                  }
                  inputProps={{ "aria-label": "Search users" }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                  sx={{
                    flex: { xs: "1 1 100%", sm: "1 1 210px" },
                    minWidth: 0,
                    "& input": { fontSize: 14, textOverflow: "ellipsis" },
                  }}
                />
                <TextField
                  select
                  size="small"
                  label="Status"
                  variant="outlined"
                  value={status}
                  sx={{
                    flex: { xs: "1 1 0", sm: "0 0 145px" },
                    minWidth: 0,
                    "& .MuiSelect-select": { fontSize: 14 },
                  }}
                  onChange={(event) => {
                    setStatus(event.target.value);
                    setPage(0);
                  }}
                >
                  <MenuItem value="all">
                    {narrow ? "All" : "All statuses"}
                  </MenuItem>
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="inactive">Inactive</MenuItem>
                </TextField>
                {compactRoles ? (
                  <TextField
                    select
                    size="small"
                    label="Role"
                    variant="outlined"
                    value={role}
                    InputLabelProps={{ shrink: true }}
                    SelectProps={{
                      displayEmpty: true,
                      renderValue: (value) => String(value || "All roles"),
                    }}
                    sx={{
                      flex: { xs: "1 1 0", sm: "0 0 164px" },
                      minWidth: 0,
                      "& .MuiSelect-select": { fontSize: 14 },
                    }}
                    onChange={(event) => {
                      setRole(event.target.value);
                      setPage(0);
                    }}
                  >
                    {roleOptions.map(({ value, label, count }) => (
                      <MenuItem key={value} value={value}>
                        {label} ({count})
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  <Stack
                    role="group"
                    aria-label="Filter by role"
                    direction="row"
                    gap={0.5}
                  >
                    {roleOptions.map(({ value, label, count }) => (
                      <Button
                        key={value}
                        aria-pressed={role === value}
                        onClick={() => {
                          setRole(value);
                          setPage(0);
                        }}
                        sx={{
                          minWidth: 0,
                          px: 1.25,
                          py: 0.75,
                          gap: 0.75,
                          color: "text.secondary",
                          '&[aria-pressed="true"]': {
                            color: "primary.main",
                            bgcolor: (theme) =>
                              alpha(theme.palette.primary.main, 0.1),
                          },
                        }}
                      >
                        {label}
                        <Box
                          component="span"
                          sx={{
                            fontSize: 13,
                            fontWeight: 500,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {count}
                        </Box>
                      </Button>
                    ))}
                  </Stack>
                )}
              </Stack>
              {visible.length ? (
                <>
                  <DirectoryRows
                    users={visible}
                    viewerId={viewer.id}
                    busy={busy}
                    ascending={ascending}
                    onSort={() => {
                      setAscending(!ascending);
                      setPage(0);
                    }}
                    onEdit={setEditing}
                    onDelete={setDeleting}
                    onToggle={(user) => changeAccount(user, "status")}
                  />
                  <TablePagination
                    component="div"
                    count={filtered.length}
                    page={currentPage}
                    rowsPerPage={pageSize}
                    rowsPerPageOptions={[10, 25, 50, 100]}
                    onPageChange={(_, next) => setPage(next)}
                    onRowsPerPageChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(0);
                    }}
                    sx={{
                      "& .MuiTablePagination-toolbar": {
                        flexWrap: "wrap",
                        px: 1,
                      },
                      "& .MuiTablePagination-selectLabel": {
                        display: { xs: "none", sm: "block" },
                      },
                      "& .MuiTablePagination-input, & .MuiTablePagination-actions":
                        { mx: 1 },
                    }}
                  />
                </>
              ) : (
                <Box
                  role="status"
                  sx={{
                    textAlign: "center",
                    p: 3,
                    borderTop: 1,
                    borderColor: "divider",
                  }}
                >
                  <Typography>
                    {users.length
                      ? "No users match these filters."
                      : "No users found."}
                  </Typography>
                  {users.length > 0 && (
                    <Button
                      onClick={() => {
                        setQuery("");
                        setStatus("all");
                        setRole("");
                        setPage(0);
                      }}
                    >
                      Clear filters
                    </Button>
                  )}
                </Box>
              )}
            </>
          )}
        </Paper>
      )}
      {admin && editing && (
        <UserDialog
          user={editing === "new" ? null : editing}
          managers={directory.filter(
            (user) => user.role.toLowerCase() === "manager",
          )}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      <Dialog
        open={admin && !!deleting}
        onClose={submitting ? undefined : () => setDeleting(null)}
        aria-labelledby="delete-user-title"
        PaperProps={{ sx: { borderRadius: "12px" } }}
      >
        <DialogTitle id="delete-user-title">Delete user?</DialogTitle>
        <DialogContent sx={{ overflowWrap: "anywhere" }}>
          Delete <strong>{deleting?.email}</strong>? This action cannot be
          undone.
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button disabled={submitting} onClick={() => setDeleting(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={submitting}
            onClick={() => deleting && changeAccount(deleting, "delete")}
          >
            {submitting ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
