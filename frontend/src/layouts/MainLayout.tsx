import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  AppBar,
  Avatar,
  Box,
  Button,
  ButtonBase,
  Divider,
  Drawer,
  IconButton,
  ListItemButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import {
  AdminPanelSettingsOutlined,
  ArrowBack,
  DashboardOutlined,
  ExpandMore,
  FolderOpenOutlined,
  History,
  HomeOutlined,
  Logout,
  ManageSearchOutlined,
  Menu as MenuIcon,
  MenuOpen,
  PeopleOutline,
  Search,
  SettingsOutlined,
  ShieldOutlined,
  Terminal,
  Timeline,
} from "@mui/icons-material";
import { useAppSelector, useAppDispatch } from "../hooks/redux";
import { logout } from "../store/slices/authSlice";
import ColorModeButton from "../components/ColorModeButton";
import Logo, { SharedOxygen } from "../components/Logo";
import { TokenExpiryIndicator } from "../components/TokenExpiryIndicator";

function readCompact(key: string) {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}
const workspace = [
  { label: "Home", path: "/dashboard", Icon: HomeOutlined },
  { label: "Research Desk", path: "/chat", Icon: ManageSearchOutlined },
  { label: "Documents", path: "/documents", Icon: FolderOpenOutlined },
];
const management = [
  {
    label: "Overview",
    path: "/admin",
    Icon: DashboardOutlined,
    roles: ["Admin"],
  },
  {
    label: "Identity",
    path: "/identity",
    Icon: ShieldOutlined,
    roles: ["Admin", "Manager"],
  },
  {
    label: "Team",
    path: "/team",
    Icon: PeopleOutline,
    roles: ["Admin", "Manager"],
  },
  {
    label: "Audit Trail",
    path: "/audit",
    Icon: History,
    roles: ["Admin", "Manager", "Compliance"],
  },
  {
    label: "Search Inspector",
    path: "/search-inspector",
    Icon: Search,
    roles: ["Admin"],
  },
  { label: "System Logs", path: "/logs", Icon: Terminal, roles: ["Admin"] },
  {
    label: "Monitoring",
    path: "/monitoring",
    Icon: Timeline,
    roles: ["Admin"],
  },
  {
    label: "Settings",
    path: "/settings",
    Icon: SettingsOutlined,
    roles: ["Admin"],
  },
];

export default function MainLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const desktop = useMediaQuery((theme: Theme) => theme.breakpoints.up("md"));
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up("lg"));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [compactWorkspace, setCompactWorkspace] = useState(() =>
    readCompact("indoc.workspace.compact"),
  );
  const [compactSidebar, setCompactSidebar] = useState(() =>
    readCompact("indoc.nav.compact"),
  );
  const tools = management.filter(
    ({ roles }) => user && roles.includes(user.role),
  );
  const managing = tools.some(({ path }) => path === pathname);
  const area = user?.role === "Admin" ? "Administration" : "Governance";
  const active =
    pathname.startsWith("/document/") || pathname === "/upload"
      ? "/documents"
      : pathname;
  const compact = managing ? compactSidebar : compactWorkspace;
  const rail = desktop && compact;
  const drawerWidth = rail ? 72 : 244;
  const closeMenu = () => setAnchor(null);
  const toggleCompact = () => {
    if (managing) setCompactSidebar(!compact);
    else setCompactWorkspace(!compact);
    try {
      localStorage.setItem(
        managing ? "indoc.nav.compact" : "indoc.workspace.compact",
        String(!compact),
      );
    } catch {
      // The current window can still use compact navigation.
    }
  };

  useEffect(() => {
    setMobileOpen(false);
    closeMenu();
    window.scrollTo(0, 0);
  }, [pathname]);

  const signOut = async () => {
    closeMenu();
    await dispatch(logout());
    navigate("/login");
  };

  return (
    <Box sx={{ display: "flex", width: "100%" }}>
      <TokenExpiryIndicator />
      <AppBar
        position="fixed"
        elevation={0}
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Toolbar
          disableGutters
          sx={{
            height: 64,
            minHeight: "64px !important",
            maxWidth: 1520,
            mx: "auto",
            width: "100%",
            px: { xs: 1.5, sm: 3, lg: 5 },
            gap: { xs: 0.5, sm: 1.5 },
            color: "text.secondary",
          }}
        >
          {!desktop && (
            <IconButton
              aria-label="Open drawer"
              onClick={() => setMobileOpen(true)}
              edge="start"
              color="inherit"
            >
              <MenuIcon />
            </IconButton>
          )}
          <Stack
            direction="row"
            alignItems="center"
            gap={2}
            sx={{ flex: 1, color: "text.primary" }}
          >
            <Stack
              direction="row"
              gap={2}
              alignItems="center"
              display={{ xs: managing ? "none" : "flex", sm: "flex" }}
            >
              <SharedOxygen compact iconOnly={!wide} />
              <Divider orientation="vertical" sx={{ height: 24 }} />
            </Stack>
            <Box
              component={Link}
              to="/dashboard"
              aria-label="inDoc home"
              sx={{ display: "flex", color: "inherit", textDecoration: "none" }}
            >
              <Logo size={desktop ? "medium" : "small"} />
            </Box>
          </Stack>
          {managing ? (
            <Button
              component={Link}
              to="/dashboard"
              aria-label="Back to workspace"
              startIcon={<ArrowBack />}
              sx={{
                color: "text.primary",
                px: 0.5,
                minWidth: 0,
                "& .MuiButton-startIcon": { mr: { xs: 0, sm: 1 } },
              }}
            >
              <Box component="span" display={{ xs: "none", sm: "inline" }}>
                Back to workspace
              </Box>
            </Button>
          ) : (
            desktop && (
              <Stack
                component="nav"
                aria-label="Main navigation"
                direction="row"
                sx={{ height: "100%", gap: rail ? 1 : 2.5 }}
              >
                {workspace.map(({ label, path, Icon }) => (
                  <Tooltip key={path} title={rail ? label : ""}>
                    <ButtonBase
                      component={Link}
                      to={path}
                      aria-label={label}
                      aria-current={active === path ? "page" : undefined}
                      sx={{
                        px: rail ? 2 : 0.75,
                        gap: 1,
                        fontSize: 15,
                        fontWeight: 580,
                        color: "text.secondary",
                        borderBottom: "3px solid transparent",
                        pt: "3px",
                        "&:hover": { color: "primary.main" },
                        "&[aria-current]": {
                          color: "primary.main",
                          borderColor: "primary.main",
                        },
                        "&.Mui-focusVisible": { outlineOffset: -3 },
                      }}
                    >
                      <Icon sx={{ fontSize: 21 }} />
                      {!rail && label}
                    </ButtonBase>
                  </Tooltip>
                ))}
              </Stack>
            )
          )}
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="flex-end"
            gap={{ xs: 0.25, sm: 1.5 }}
            sx={{ flex: desktop ? 1 : undefined, minWidth: 0 }}
          >
            <ColorModeButton />
            <Divider
              orientation="vertical"
              sx={{ height: 24, display: { xs: "none", sm: "block" } }}
            />
            <ButtonBase
              aria-label="Profile menu"
              aria-haspopup="menu"
              aria-expanded={Boolean(anchor)}
              onClick={(event) => setAnchor(event.currentTarget)}
              sx={{
                p: 0.5,
                gap: 1.25,
                borderRadius: 1.5,
                minWidth: 0,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  fontSize: 14,
                  fontWeight: 650,
                }}
              >
                {(user?.full_name || user?.email || "U")
                  .charAt(0)
                  .toUpperCase()}
              </Avatar>
              <Typography
                noWrap
                variant="body2"
                fontWeight={600}
                color="text.primary"
                sx={{ maxWidth: 165, display: { xs: "none", sm: "block" } }}
              >
                {user?.full_name || "My account"}
              </Typography>
              <ExpandMore
                sx={{ display: { xs: "none", sm: "block" }, fontSize: 18 }}
              />
            </ButtonBase>
          </Stack>
          <Menu
            anchorEl={anchor}
            open={Boolean(anchor)}
            onClose={closeMenu}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
          >
            <Box sx={{ px: 2, py: 1, maxWidth: 280 }}>
              <Typography variant="body2" noWrap>
                {user?.email}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.role}
              </Typography>
            </Box>
            <Divider />
            {!managing && tools.length > 0 && (
              <MenuItem component={Link} to={tools[0].path} onClick={closeMenu}>
                <ListItemIcon>
                  <AdminPanelSettingsOutlined fontSize="small" />
                </ListItemIcon>
                {area}
              </MenuItem>
            )}
            {desktop && !managing && (
              <MenuItem
                onClick={() => {
                  toggleCompact();
                  closeMenu();
                }}
              >
                <ListItemIcon>
                  <MenuOpen fontSize="small" />
                </ListItemIcon>
                {compact ? "Expand navigation" : "Compact navigation"}
              </MenuItem>
            )}
            <MenuItem onClick={signOut}>
              <ListItemIcon>
                <Logout fontSize="small" />
              </ListItemIcon>
              Logout
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>
      {(managing || !desktop) && (
        <Drawer
          variant={desktop ? "permanent" : "temporary"}
          open={desktop || mobileOpen}
          onClose={() => setMobileOpen(false)}
          PaperProps={{ component: "nav", "aria-label": "Main navigation" }}
          sx={{
            width: { md: drawerWidth },
            flexShrink: 0,
            "& .MuiDrawer-paper": {
              width: drawerWidth,
              top: desktop ? 64 : 0,
              height: desktop ? "calc(100% - 64px)" : "100%",
              p: 1.25,
              borderRight: 1,
              borderColor: "divider",
            },
          }}
        >
          <Stack
            direction="row"
            alignItems="center"
            justifyContent={rail ? "center" : "space-between"}
            sx={{ pl: rail ? 0 : 1.5, height: 56, flexShrink: 0, mb: 1 }}
          >
            {!rail && (
              <Typography variant="h5">
                {managing ? area : "Workspace"}
              </Typography>
            )}
            {desktop && (
              <IconButton
                aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!rail}
                onClick={toggleCompact}
              >
                <MenuOpen
                  sx={{ transform: rail ? "rotate(180deg)" : undefined }}
                />
              </IconButton>
            )}
          </Stack>
          {(managing ? tools : workspace).map(({ label, path, Icon }) => (
            <Tooltip key={path} title={rail ? label : ""} placement="right">
              <ListItemButton
                component={Link}
                to={path}
                aria-label={label}
                selected={path === active}
                aria-current={path === active ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                sx={{
                  flexGrow: 0,
                  mx: 0,
                  minHeight: 46,
                  gap: 1.5,
                  px: rail ? 0 : 1.5,
                  justifyContent: rail ? "center" : "start",
                  fontWeight: 540,
                }}
              >
                <Icon sx={{ fontSize: 21 }} />
                {!rail && label}
              </ListItemButton>
            </Tooltip>
          ))}
          <Box
            sx={{ mt: "auto", p: 1.25, display: { xs: "flex", md: "none" } }}
          >
            <SharedOxygen compact iconOnly={rail} />
          </Box>
        </Drawer>
      )}
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          mt: 8,
          p: pathname === "/dashboard" ? 0 : { xs: 2, md: 3 },
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}
