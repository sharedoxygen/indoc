import React, { useState } from "react";
import {
  alpha,
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import {
  Close,
  FolderOutlined,
  FormatListBulleted,
  Search,
} from "@mui/icons-material";

import { useGetDocumentsQuery } from "../store/api";
import { DocumentsList } from "../components/DocumentsList";
import DocumentFolderView from "../components/DocumentFolderView";
import { useDebounce } from "../hooks/useDebounce";

const statuses = [
  { value: "indexed", label: "Ready" },
  { value: "processing", label: "Processing" },
  { value: "uploaded", label: "Queued" },
  { value: "failed", label: "Failed" },
  { value: "all", label: "All" },
];

const DocumentsPage: React.FC = () => {
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up(1024));
  const [search, setSearch] = useState("");
  const [fileType, setFileType] = useState("all");
  const [statusFilter, setStatusFilter] = useState("indexed");
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [viewMode, setViewMode] = useState<"folder" | "list">("folder");
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, isFetching, isError, refetch } =
    useGetDocumentsQuery(
      {
        skip: 0,
        limit: 500,
        search: debouncedSearch || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        file_type: fileType === "all" ? undefined : fileType,
        sort_by: sortBy,
        sort_order: sortOrder,
      },
      {
        refetchOnMountOrArgChange: true,
        refetchOnFocus: false,
      },
    );
  const documents = data?.documents ?? [];
  const total = data?.total ?? documents.length;

  return (
    <Box>
      <Paper
        component="section"
        aria-label="Document search and filters"
        variant="outlined"
        sx={{
          p: { xs: 1.5, sm: 2 },
          mb: 2,
          borderRadius: 2,
          "& .MuiOutlinedInput-root": { fontSize: 14, height: 40 },
          "& .MuiSelect-select": { pl: { xs: 1.25, lg: 1.75 } },
          "& input::placeholder": { color: "text.secondary", opacity: 1 },
          "& .MuiToggleButton-root": {
            gap: 0.75,
            minHeight: 36,
            px: { xs: 1.25, sm: 1.75 },
            py: 0.5,
            fontSize: 14,
            textTransform: "none",
            color: "text.secondary",
            fontWeight: 550,
            "&.Mui-selected": { fontWeight: 650 },
          },
        }}
      >
        <Box
          sx={{
            display: "grid",
            gap: 1.5,
            gridTemplateColumns: wide
              ? "minmax(0, 1fr) 136px 144px 152px"
              : {
                  xs: "repeat(2, minmax(0, 1fr))",
                  sm: "repeat(4, minmax(0, 1fr))",
                },
          }}
        >
          <TextField
            size="small"
            variant="outlined"
            placeholder="Search documents"
            inputProps={{ "aria-label": "Search documents" }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ gridColumn: wide ? "auto" : "1 / -1" }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: search && (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    edge="end"
                    aria-label="Clear search"
                    onClick={() => setSearch("")}
                  >
                    <Close fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          {!wide && (
            <TextField
              select
              id="documents-status"
              label="Status"
              size="small"
              variant="outlined"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {statuses.map(({ value, label }) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
          )}
          <TextField
            select
            id="documents-type"
            label="File type"
            size="small"
            variant="outlined"
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
          >
            <MenuItem value="all">All types</MenuItem>
            <MenuItem value="pdf">PDF</MenuItem>
            <MenuItem value="txt">TXT</MenuItem>
            <MenuItem value="docx">DOCX</MenuItem>
            <MenuItem value="pptx">PPTX</MenuItem>
          </TextField>
          <TextField
            select
            id="documents-sort"
            label="Sort by"
            size="small"
            variant="outlined"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <MenuItem value="created_at">Created</MenuItem>
            <MenuItem value="updated_at">Updated</MenuItem>
            <MenuItem value="filename">Filename</MenuItem>
            <MenuItem value="file_type">File type</MenuItem>
            <MenuItem value="file_size">File size</MenuItem>
          </TextField>
          <TextField
            select
            id="documents-order"
            label="Order"
            size="small"
            variant="outlined"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          >
            <MenuItem value="desc">Descending</MenuItem>
            <MenuItem value="asc">Ascending</MenuItem>
          </TextField>
        </Box>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1.5,
            mt: 1.5,
          }}
        >
          {wide && (
            <ToggleButtonGroup
              aria-label="Document status"
              value={statusFilter}
              exclusive
              onChange={(_, value) => value && setStatusFilter(value)}
              sx={{
                gap: 0.5,
                "& .MuiToggleButtonGroup-grouped": {
                  border: 0,
                  "&:not(:first-of-type), &:not(:last-of-type)": {
                    borderRadius: 1,
                    ml: 0,
                  },
                  "&.Mui-selected": {
                    color: "primary.contrastText",
                    bgcolor: "primary.main",
                    "&:hover": { bgcolor: "primary.dark" },
                  },
                },
              }}
            >
              {statuses.map(({ value, label }) => (
                <ToggleButton key={value} value={value}>
                  {label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          )}
          <Typography
            role="status"
            variant="body2"
            color="text.secondary"
            sx={{ ml: wide ? "auto" : 0, mr: wide ? 0.5 : "auto" }}
          >
            {isFetching
              ? "Loading…"
              : !isError &&
                (total > documents.length
                  ? `Showing ${documents.length} of ${total.toLocaleString()} results`
                  : `${total.toLocaleString()} ${total === 1 ? "result" : "results"}`)}
          </Typography>
          <ToggleButtonGroup
            aria-label="Document view"
            exclusive
            value={viewMode}
            onChange={(_, value) => value && setViewMode(value)}
            sx={{
              "& .MuiToggleButton-root": {
                borderColor: "divider",
                "&.Mui-selected": {
                  color: "primary.main",
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                  boxShadow: (theme) =>
                    `inset 0 0 0 1px ${theme.palette.primary.main}`,
                  "&:hover": {
                    bgcolor: (theme) => alpha(theme.palette.primary.main, 0.16),
                  },
                },
              },
            }}
          >
            <ToggleButton value="folder">
              <FolderOutlined sx={{ fontSize: 18 }} />
              Folders
            </ToggleButton>
            <ToggleButton value="list">
              <FormatListBulleted sx={{ fontSize: 18 }} />
              List
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Paper>

      {isLoading || (isFetching && !documents.length) ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress aria-label="Loading documents" size={28} />
        </Box>
      ) : isError ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => refetch()}>
              Retry
            </Button>
          }
        >
          Could not load documents.
        </Alert>
      ) : !documents.length ? (
        <Paper
          variant="outlined"
          sx={{ borderRadius: 2, p: 4, textAlign: "center" }}
        >
          <Typography variant="h6" component="h2">
            No matching documents
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Try another search, status or file type.
          </Typography>
        </Paper>
      ) : viewMode === "folder" ? (
        <DocumentFolderView
          documents={documents}

          onCorpusChanged={() => refetch()}
        />
      ) : (
        <DocumentsList
          documents={documents}
          isLoading={isLoading}
          selectedDocuments={selectedDocuments}
          onDocumentSelect={setSelectedDocuments}
          onCorpusChanged={() => refetch()}
        />
      )}
    </Box>
  );
};

export default DocumentsPage;
