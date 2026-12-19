import React from "react";
import { Box, Tab, Tabs, Typography } from "@mui/material";
import {
  AccountTreeOutlined,
  CloudUploadOutlined,
  FolderOpenOutlined,
} from "@mui/icons-material";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppSelector } from "../hooks/redux";
import DocumentsPage from "./DocumentsPage";
import UploadPage from "./UploadPage";
import DocumentOwnership from "./DocumentOwnership";

const documentSections = [
  {
    value: "browse",
    label: "Browse",
    icon: FolderOpenOutlined,
    page: DocumentsPage,
  },
  {
    value: "work",
    label: "Upload & Processing",
    icon: CloudUploadOutlined,
    page: UploadPage,
  },
  {
    value: "ownership",
    label: "Ownership",
    icon: AccountTreeOutlined,
    page: DocumentOwnership,
  },
];

const DocumentsHubPage: React.FC = () => {
  const role = useAppSelector((state) => state.auth.user?.role);
  const sections = documentSections.filter(
    (section) =>
      section.value !== "ownership" || role === "Admin" || role === "Manager",
  );
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const tab = params.get("tab");
  const current =
    tab === "processing"
      ? "work"
      : (sections.find((section) => section.value === tab)?.value ?? "browse");

  const setTab = (value: string) => {
    params.set("tab", value);
    navigate(
      { pathname: location.pathname, search: params.toString() },
      { replace: true },
    );
  };

  return (
    <Box>
      <Box
        sx={{
          display: "flex",
          alignItems: { sm: "center" },
          justifyContent: "space-between",
          flexDirection: { xs: "column", sm: "row" },
          gap: 1,
          borderBottom: 1,
          borderColor: "divider",
          mb: { xs: 2, lg: 2.5 },
        }}
      >
        <Typography variant="h1" sx={{ fontSize: 26 }}>
          Documents
        </Typography>
        <Tabs
          aria-label="Document sections"
          value={current}
          onChange={(_, value) => setTab(value)}
          sx={{
            "& .MuiTabs-indicator": { height: 3, borderRadius: "3px 3px 0 0" },
            "& .MuiTab-root": {
              minWidth: 0,
              minHeight: 48,
              px: { xs: 0.5, sm: 1.25, lg: 2 },
              py: 1,
              flex: { xs: "1 1 auto", sm: "0 0 auto" },
              fontSize: 14,
              fontWeight: 550,
              textTransform: "none",
              color: "text.secondary",
              "&:hover": { color: "primary.main", bgcolor: "action.hover" },
              "&.Mui-selected": { color: "primary.main", fontWeight: 650 },
              "&.Mui-focusVisible": { outlineOffset: -3 },
            },
          }}
        >
          {sections.map(({ value, label, icon: Icon }) => (
            <Tab
              key={value}
              id={`documents-tab-${value}`}
              aria-controls={`documents-panel-${value}`}
              value={value}
              label={label}
              icon={
                <Icon
                  sx={{ fontSize: 18, display: { xs: "none", lg: "block" } }}
                />
              }
              iconPosition="start"
            />
          ))}
        </Tabs>
      </Box>

      {sections.map(({ value, page: Page }) => (
        <Box
          key={value}
          role="tabpanel"
          id={`documents-panel-${value}`}
          aria-labelledby={`documents-tab-${value}`}
          hidden={current !== value}
          sx={value === "work" ? { "& > .MuiBox-root": { p: 0 } } : undefined}
        >
          {current === value && <Page />}
        </Box>
      ))}
    </Box>
  );
};

export default DocumentsHubPage;
