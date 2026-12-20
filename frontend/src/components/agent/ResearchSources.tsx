import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DeleteOutline, Search } from "@mui/icons-material";
import { useDebounce } from "../../hooks/useDebounce";
import { useGetDocumentsQuery } from "../../store/api";
import type { DocumentFile } from "../DocumentsList";
import FileTypeIcon, { getFileColor } from "../FileTypeIcon";

export const sourceQuery = {
  skip: 0,
  limit: 100,
  file_type: "all",
  sort_by: "created_at",
  sort_order: "desc",
  status: "indexed",
};

export function availableSources(data?: { documents?: DocumentFile[] }) {
  return (data?.documents || []).filter(
    (doc) => doc.status === "indexed" && doc.uuid,
  );
}

interface ResearchSourcesProps {
  selection: string[];
  onChange: (ids: string[]) => void;
  onDetails: (doc: DocumentFile) => void;
  onDelete?: (documents: DocumentFile[]) => void;
}

export default function ResearchSources({
  selection,
  onChange,
  onDetails,
  onDelete,
}: ResearchSourcesProps) {
  const [search, setSearch] = useState("");
  const [fileType, setFileType] = useState("all");
  const [sortBy, setSortBy] = useState("created_at");
  const term = useDebounce(search.trim());
  // Unfiltered results share the desk query. Filtering the picker must not change the selected set or citation labels.
  const { currentData, isFetching, error, refetch } = useGetDocumentsQuery({
    ...sourceQuery,
    search: term || undefined,
    file_type: fileType,
    sort_by: sortBy,
  });
  const documents = availableSources(currentData);
  const shown = new Set(documents.map((doc) => doc.uuid));
  const selected = new Set(selection);
  // Research selects all sources by default, including rows hidden by a filter.
  const checkedHere = documents.filter((doc) => selected.has(doc.uuid));
  const hasHiddenSelection = selected.size > checkedHere.length;
  const allShown =
    documents.length > 0 && checkedHere.length === documents.length;
  const toggle = (id: string) =>
    onChange(
      selected.has(id)
        ? selection.filter((item) => item !== id)
        : [...selection, id],
    );
  const toggleShown = () =>
    onChange(
      allShown
        ? selection.filter((id) => !shown.has(id))
        : Array.from(new Set([...selection, ...shown])),
    );
  const filtered = Boolean(term || fileType !== "all");
  const partial = filtered || currentData?.total > documents.length;

  return (
    <>
      <Stack direction="row" flexWrap="wrap" gap={1.5}>
        <TextField
          size="small"
          variant="outlined"
          type="search"
          placeholder="Search documents"
          inputProps={{ "aria-label": "Search documents" }}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          sx={{ flex: "2 1 260px", minWidth: 0 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
        <TextField
          size="small"
          variant="outlined"
          select
          label="File type"
          value={fileType}
          onChange={(event) => setFileType(event.target.value)}
          sx={{ flex: "1 0 100px" }}
        >
          <MenuItem value="all">All types</MenuItem>
          {["pdf", "txt", "docx", "xlsx", "pptx"].map((type) => (
            <MenuItem key={type} value={type}>
              {type.toUpperCase()}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          variant="outlined"
          select
          label="Sort by"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value)}
          sx={{ flex: "1 0 110px" }}
        >
          <MenuItem value="created_at">Created</MenuItem>
          <MenuItem value="updated_at">Updated</MenuItem>
          <MenuItem value="filename">Filename</MenuItem>
          <MenuItem value="file_type">File type</MenuItem>
          <MenuItem value="file_size">Size</MenuItem>
        </TextField>
      </Stack>
      {error ? (
        <Alert
          severity="error"
          sx={{ mt: 2 }}
          action={<Button onClick={refetch}>Retry</Button>}
        >
          Could not load documents.
        </Alert>
      ) : isFetching && !currentData ? (
        <Typography role="status" sx={{ py: 3 }}>
          Loading documents…
        </Typography>
      ) : !documents.length ? (
        <Box sx={{ py: 3 }}>
          <Typography color="text.secondary">
            {filtered
              ? "No matching documents. Try a different search or file type."
              : "No documents are ready for research yet."}
          </Typography>
          {!filtered && (
            <Button component={Link} to="/documents" sx={{ px: 0 }}>
              Open documents
            </Button>
          )}
        </Box>
      ) : (
        <>
          <Stack
            direction="row"
            flexWrap="wrap"
            alignItems="center"
            gap={0.5}
            sx={{ my: 1 }}
          >
            <Typography
              variant="body2"
              sx={{ flex: "1 1 auto", fontWeight: 600 }}
            >
              {selection.length} selected · {documents.length}
              {currentData?.total > documents.length
                ? ` of ${currentData.total}`
                : ""}{" "}
              shown
            </Typography>
            <Button size="small" onClick={toggleShown}>
              {allShown
                ? partial
                  ? "Clear shown"
                  : "Clear selection"
                : partial
                  ? "Select shown"
                  : "Select all"}
            </Button>
            {hasHiddenSelection && (
              <Button size="small" onClick={() => onChange([])}>
                Clear all
              </Button>
            )}
            {onDelete && (
              <Button
                size="small"
                color="error"
                startIcon={<DeleteOutline />}
                aria-haspopup="dialog"
                disabled={
                  !checkedHere.length || isFetching || search.trim() !== term
                }
                onClick={() => onDelete(checkedHere)}
              >
                {hasHiddenSelection
                  ? "Delete selected here"
                  : "Delete selected"}{" "}
                ({checkedHere.length})
              </Button>
            )}
          </Stack>
          {documents.map((doc) => {
            const checked = selected.has(doc.uuid);
            const name = doc.title || doc.filename;
            return (
              <Stack
                key={doc.uuid}
                direction="row"
                gap={1}
                alignItems="center"
                sx={{
                  minHeight: 55,
                  borderTop: 1,
                  borderColor: "divider",
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <Stack
                  component="label"
                  direction="row"
                  alignItems="center"
                  gap={{ xs: 1, sm: 1.5 }}
                  sx={{ flex: 1, minWidth: 0, cursor: "pointer", py: 0.75 }}
                >
                  <Checkbox
                    size="small"
                    checked={checked}
                    inputProps={{ "aria-label": name }}
                    onChange={() => toggle(doc.uuid)}
                    sx={{ p: 0.5 }}
                  />
                  <FileTypeIcon
                    fileType={doc.file_type}
                    iconProps={{
                      sx: { fontSize: 21, color: getFileColor(doc.file_type) },
                    }}
                  />
                  <Typography
                    sx={{ flex: 1, fontWeight: 550, overflowWrap: "anywhere" }}
                  >
                    {name}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: { xs: "none", sm: "block" }, minWidth: 50 }}
                  >
                    {doc.file_type?.toUpperCase()}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: { xs: "none", sm: "block" }, minWidth: 105 }}
                  >
                    {Number.isFinite(Date.parse(doc.created_at)) &&
                      new Date(doc.created_at).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                  </Typography>
                </Stack>
                <Button
                  size="small"
                  sx={{ minWidth: 0, px: 0.5 }}
                  onClick={() => onDetails(doc)}
                >
                  Details
                </Button>
              </Stack>
            );
          })}
        </>
      )}
    </>
  );
}
