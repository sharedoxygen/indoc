import { Box, Tab, Tabs } from "@mui/material";
import { useSearchParams } from "react-router-dom";

import UsersPage from "./UsersPage";
import RoleManagement from "./RoleManagement";

// Keep the standalone RBAC view inside the hub's spacing and surface theme.
const rolePanel = {
  "& > .MuiBox-root": { p: 0, minHeight: 0 },
  "& > .MuiBox-root > .MuiBox-root:first-child": {
    mb: 2,
    "& .MuiTypography-h4": { fontSize: 26 },
  },
  "& .MuiCardContent-root:last-child": { p: 2 },
  "& .MuiPaper-root:not(.MuiAlert-root)": {
    bgcolor: "background.paper",
    backgroundImage: "none",
    backdropFilter: "none",
    border: 1,
    borderColor: "divider",
    borderRadius: "12px",
    boxShadow: "none",
  },
  "& .MuiTabs-indicator": {
    height: 2,
    backgroundImage: "none",
    bgcolor: "primary.main",
  },
  "& .MuiTabs-root .MuiTab-root": {
    minWidth: 0,
    minHeight: 48,
    p: 1,
    fontSize: 14,
    "& .MuiTab-iconWrapper": {
      color: "inherit",
      fontSize: 18,
      display: { xs: "none", sm: "block" },
    },
  },
  "& .MuiAvatar-root": {
    width: 32,
    height: 32,
    bgcolor: "action.hover",
    color: "primary.main",
    boxShadow: "none",
  },
  "& .MuiAvatar-root .MuiSvgIcon-root": { fontSize: 18 },
  "& .MuiCard-root > .MuiBox-root, & .MuiCard-root .MuiBox-root::before": {
    backgroundImage: "none",
  },
  "& .MuiCard-root .MuiButton-contained": {
    backgroundImage: "none",
    bgcolor: "primary.main",
    color: "primary.contrastText",
    fontSize: 14,
    "&:hover": { backgroundImage: "none", bgcolor: "primary.dark" },
  },
  "& .MuiCard-root .MuiChip-filledDefault": {
    backgroundImage: "none",
    bgcolor: "action.hover",
    color: "text.primary",
  },
  "& .interactive-card::before": { display: "none" },
  "& .interactive-card:hover": { transform: "none" },
};

export default function IdentityHubPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab");
  const current = tab === "roles" || tab === "permissions" ? "roles" : "users";

  return (
    <Box sx={{ minWidth: 0 }}>
      <Tabs
        aria-label="Identity"
        value={current}
        onChange={(_, value) => {
          const next = new URLSearchParams(params);
          next.set("tab", value);
          setParams(next, { replace: true });
        }}
        sx={{
          minHeight: 40,
          mb: 2.5,
          borderBottom: 1,
          borderColor: "divider",
          "& .MuiTab-root": {
            minHeight: 40,
            minWidth: 0,
            px: 1.5,
            py: 1,
            mr: 1,
            fontSize: 14,
          },
        }}
      >
        <Tab
          value="users"
          label="Users"
          id="identity-users"
          aria-controls="users-panel"
        />
        <Tab
          value="roles"
          label="Roles & Permissions"
          id="identity-roles"
          aria-controls="roles-panel"
        />
      </Tabs>
      <Box
        role="tabpanel"
        id="users-panel"
        aria-labelledby="identity-users"
        hidden={current !== "users"}
      >
        {current === "users" && <UsersPage />}
      </Box>
      <Box
        role="tabpanel"
        id="roles-panel"
        aria-labelledby="identity-roles"
        hidden={current !== "roles"}
        sx={rolePanel}
      >
        {current === "roles" && <RoleManagement />}
      </Box>
    </Box>
  );
}
