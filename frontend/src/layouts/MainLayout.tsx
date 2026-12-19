import React, { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Avatar,
  Menu,
  MenuItem,
  ButtonBase,
  Collapse,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import {
  Menu as MenuIcon,
  DashboardOutlined as DashboardIcon,
  DescriptionOutlined as DocumentIcon,
  PeopleOutline as PeopleIcon,
  SettingsOutlined as SettingsIcon,
  History as HistoryIcon,
  Logout as LogoutIcon,
  Timeline as TimelineIcon,
  ShieldOutlined as SecurityIcon,
  Terminal as TerminalIcon,
  Search as SearchInspectorIcon,
  ChevronRight,
  ExpandMore,
  AutoAwesomeOutlined as InsightIcon,
} from "@mui/icons-material";
import { useAppSelector, useAppDispatch } from "../hooks/redux";
import { logout } from "../store/slices/authSlice";
import ColorModeButton from "../components/ColorModeButton";
import Logo, { SharedOxygen } from "../components/Logo";
import { TokenExpiryIndicator } from "../components/TokenExpiryIndicator";

const drawerWidth = 248;

type NavItem = {
  text: string;
  icon: React.ReactNode;
  path: string;
  roles: string[];
};

type NavCategory = {
  id: string;
  label: string;
  items: NavItem[];
};

const NAV_STORAGE_KEY = "indoc.nav.collapsed";

const MainLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const desktop = useMediaQuery((theme: Theme) => theme.breakpoints.up("md"));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(NAV_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(collapsed));
  }, [collapsed]);

  const handleDrawerToggle = () => setMobileOpen(!mobileOpen);
  const handleProfileMenuOpen = (event: React.MouseEvent<HTMLElement>) =>
    setAnchorEl(event.currentTarget);
  const handleProfileMenuClose = () => setAnchorEl(null);

  const handleLogout = async () => {
    try {
      await dispatch(logout()).unwrap();
    } catch {
      /* proceed */
    }
    navigate("/login");
  };

  const categories: NavCategory[] = useMemo(
    () => [
      {
        id: "workspace",
        label: "Workspace",

        items: [
          {
            text: "Dashboard",
            icon: <DashboardIcon />,
            path: "/dashboard",
            roles: ["all"],
          },
          {
            text: "Research Desk",
            icon: <InsightIcon />,
            path: "/chat",
            roles: ["all"],
          },
          {
            text: "Documents",
            icon: <DocumentIcon />,
            path: "/documents",
            roles: ["all"],
          },
        ],
      },
      {
        id: "governance",
        label: "Governance",

        items: [
          {
            text: "Identity",
            icon: <SecurityIcon />,
            path: "/identity",
            roles: ["Admin", "Manager"],
          },
          {
            text: "Team",
            icon: <PeopleIcon />,
            path: "/team",
            roles: ["Manager"],
          },
          {
            text: "Audit Trail",
            icon: <HistoryIcon />,
            path: "/audit",
            roles: ["Admin", "Manager", "Compliance"],
          },
        ],
      },
      {
        id: "system",
        label: "System",

        items: [
          {
            text: "Search Inspector",
            icon: <SearchInspectorIcon />,
            path: "/search-inspector",
            roles: ["Admin", "Manager"],
          },
          {
            text: "System Logs",
            icon: <TerminalIcon />,
            path: "/logs",
            roles: ["Admin"],
          },
          {
            text: "Monitoring",
            icon: <TimelineIcon />,
            path: "/monitoring",
            roles: ["Admin", "Manager"],
          },
          {
            text: "Settings",
            icon: <SettingsIcon />,
            path: "/settings",
            roles: ["Admin"],
          },
        ],
      },
    ],
    [],
  );

  const roleOk = (roles: string[]) =>
    roles.includes("all") || (user && roles.includes(user.role));

  const visibleCategories = categories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => roleOk(item.roles)),
    }))
    .filter((cat) => cat.items.length > 0);

  const activeCategory = visibleCategories.find((cat) =>
    cat.items.some((item) => item.path === location.pathname),
  );
  const activeTitle =
    activeCategory?.items.find((item) => item.path === location.pathname)
      ?.text ?? (location.pathname === "/upload" ? "Upload" : "Document");

  // Auto-expand category containing the active route
  useEffect(() => {
    if (activeCategory && collapsed[activeCategory.id]) {
      setCollapsed((prev) => ({ ...prev, [activeCategory.id]: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const toggleCategory = (id: string) => {
    setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const drawer = (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "background.paper",
      }}
    >
      <Toolbar sx={{ minHeight: 64 }}>
        <Box
          component={Link}
          to="/dashboard"
          onClick={() => setMobileOpen(false)}
          aria-label="inDoc home"
          sx={{ display: "flex", color: "inherit", textDecoration: "none" }}
        >
          <Logo />
        </Box>
      </Toolbar>
      <Divider />

      <Box sx={{ flexGrow: 1, overflow: "auto", px: 1.5, py: 2 }}>
        {visibleCategories.map((cat) => {
          const isOpen = !collapsed[cat.id];
          const hasActive = cat.items.some((i) => location.pathname === i.path);
          return (
            <Box key={cat.id} sx={{ mb: 2 }}>
              <ListItemButton
                onClick={() => toggleCategory(cat.id)}
                aria-expanded={isOpen}
                sx={{
                  py: 0.6,
                  px: 1.5,
                  m: 0,
                  color:
                    hasActive && !isOpen ? "primary.main" : "text.secondary",
                }}
              >
                <ListItemText
                  primary={cat.label}
                  primaryTypographyProps={{
                    fontSize: "0.68rem",
                    fontWeight: 660,
                    letterSpacing: 1.2,
                    textTransform: "uppercase",
                  }}
                />
                <ExpandMore
                  sx={{
                    fontSize: 17,
                    transform: isOpen ? "none" : "rotate(-90deg)",
                  }}
                />
              </ListItemButton>

              <Collapse in={isOpen} timeout="auto" unmountOnExit>
                <List dense disablePadding sx={{ mt: 0.25 }}>
                  {cat.items.map((item) => {
                    const selected = location.pathname === item.path;
                    return (
                      <ListItem key={item.path} disablePadding>
                        <ListItemButton
                          component={Link}
                          to={item.path}
                          selected={selected}
                          aria-current={selected ? "page" : undefined}
                          onClick={() => setMobileOpen(false)}
                          sx={{ mx: 0, my: 0.2, px: 1.5, minHeight: 42 }}
                        >
                          <ListItemIcon
                            sx={{
                              minWidth: 33,
                              color: selected ? "inherit" : "text.secondary",
                              "& svg": { fontSize: 20 },
                            }}
                          >
                            {item.icon}
                          </ListItemIcon>
                          <ListItemText
                            primary={item.text}
                            primaryTypographyProps={{
                              fontWeight: selected ? 620 : 490,
                              fontSize: "0.875rem",
                            }}
                          />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                </List>
              </Collapse>
            </Box>
          );
        })}
      </Box>

      <Box
        sx={{
          px: 3,
          py: 2.25,
          borderTop: 1,
          borderColor: "divider",
          display: "flex",
        }}
      >
        <SharedOxygen compact />
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", width: "100%" }}>
      <TokenExpiryIndicator />

      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
          color: "text.primary",
        }}
      >
        <Toolbar sx={{ minHeight: 64, gap: 1, color: "text.secondary" }}>
          {!desktop ? (
            <>
              <IconButton
                color="inherit"
                aria-label="Open drawer"
                edge="start"
                onClick={handleDrawerToggle}
              >
                <MenuIcon />
              </IconButton>
              <Logo variant="icon" size="small" />
            </>
          ) : (
            <>
              <Typography variant="body2">
                {activeCategory?.label ?? "Workspace"}
              </Typography>
              <ChevronRight sx={{ fontSize: 16 }} />
            </>
          )}
          <Typography
            variant="h6"
            noWrap
            component={location.pathname === "/dashboard" ? "h1" : "div"}
            sx={{ flexGrow: 1, color: "text.primary" }}
          >
            {activeTitle}
          </Typography>
          <ColorModeButton />
          <Divider
            orientation="vertical"
            sx={{ height: 24, mx: 0.5, display: { xs: "none", sm: "block" } }}
          />
          <ButtonBase
            onClick={handleProfileMenuOpen}
            aria-label="Profile menu"
            aria-haspopup="menu"
            aria-expanded={Boolean(anchorEl)}
            sx={{
              gap: 1.25,
              p: 0.5,
              borderRadius: 1.5,
              "&:hover": { bgcolor: "action.hover" },
            }}
          >
            <Avatar
              sx={{
                width: 34,
                height: 34,
                fontSize: 14,
                fontWeight: 650,
                color: "primary.main",
                bgcolor: "action.selected",
              }}
            >
              {user?.full_name?.charAt(0) || user?.email?.charAt(0) || "U"}
            </Avatar>
            <Box
              sx={{
                display: { xs: "none", sm: "block" },
                textAlign: "left",
                maxWidth: 190,
              }}
            >
              <Typography
                component="span"
                display="block"
                noWrap
                variant="body2"
                fontWeight={610}
                color="text.primary"
              >
                {user?.full_name || user?.email}
              </Typography>
              <Typography component="span" display="block" variant="caption">
                {user?.role}
              </Typography>
            </Box>
            <ExpandMore
              sx={{ display: { xs: "none", sm: "block" }, fontSize: 18 }}
            />
          </ButtonBase>

          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleProfileMenuClose}
          >
            <MenuItem disabled>
              <Typography variant="body2">{user?.email}</Typography>
            </MenuItem>
            <MenuItem disabled>
              <Typography variant="caption" color="text.secondary">
                Role: {user?.role}
              </Typography>
            </MenuItem>
            <Divider />
            <MenuItem onClick={handleLogout}>
              <ListItemIcon>
                <LogoutIcon fontSize="small" />
              </ListItemIcon>
              Logout
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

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
            borderRight: 1,
            borderColor: "divider",
          },
        }}
      >
        {drawer}
      </Drawer>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, md: 3 },
          minWidth: 0,
          width: { md: `calc(100% - ${drawerWidth}px)` },
          mt: 8,
          bgcolor: "background.default",
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
};

export default MainLayout;
