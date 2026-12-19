import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import {
  Close,
  DeleteOutline,
  DownloadOutlined,
  EditOutlined,
  LinkOutlined,
} from "@mui/icons-material";
import { Link } from "react-router-dom";
import { documentStatus, scanStatus } from "./DocumentProcessingProgress";
import DocumentEditModal from "./DocumentEditModal";
import { formatFileSize } from "../services/documentFiles";

interface Document {
  id?: number;
  uuid: string;
  filename: string;
  file_type: string;
  file_size: number;
  folder_path?: string;
  title?: string;
  description?: string;
  tags?: string[];
  document_set_id?: string;
  status?: string;
  virus_scan_status?: string;
  created_at: string;
  updated_at?: string;
  can_edit?: boolean;
  uploaded_by?: number | string;
  custom_metadata?: unknown;
}

interface DocumentDetailsDrawerProps {
  open: boolean;
  document: Document | null;
  onClose: () => void;
  onEdit?: (document: Document) => void;
  onDownload?: (document: Document) => void;
  onShare?: (document: Document) => void;
  onDelete?: (document: Document) => Promise<void>;
}

function formatDate(value?: string) {
  return value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : undefined;
}

export default function DocumentDetailsDrawer({
  open,
  document,
  onClose,
  onEdit,
  onDownload,
  onShare,
  onDelete,
}: DocumentDetailsDrawerProps) {
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!document) return null;

  const status = documentStatus(document.status);
  const safety = scanStatus(document.virus_scan_status);
  const details = [
    ["File type", document.file_type?.toUpperCase()],
    ["Size", formatFileSize(document.file_size)],
    ["Folder", document.folder_path],
    ["Uploaded", formatDate(document.created_at)],
    [
      "Modified",
      document.updated_at !== document.created_at
        ? formatDate(document.updated_at)
        : undefined,
    ],
  ];
  const close = () => {
    if (deleting) return;
    setEditing(false);
    setConfirming(false);
    onClose();
  };
  const remove = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(document);
      onClose();
    } catch {
      // The caller provides feedback without disclosing the server response.
    } finally {
      setConfirming(false);
      setDeleting(false);
    }
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={close}
      PaperProps={{
        role: "dialog",
        "aria-label": "Document details",
        sx: { width: "min(100%, 480px)", overflowWrap: "anywhere" },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ p: 2, pl: 3 }}
      >
        <Typography variant="h4" component="h2">
          Document details
        </Typography>
        <IconButton aria-label="Close document details" onClick={close}>
          <Close />
        </IconButton>
      </Stack>
      <Divider />
      <Stack spacing={2.5} sx={{ p: { xs: 2, sm: 3 } }}>
        <Box>
          <Typography variant="h3" component="h3">
            {document.title || document.filename}
          </Typography>
          {document.title && document.title !== document.filename && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {document.filename}
            </Typography>
          )}
        </Box>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Chip
            size="small"
            variant="outlined"
            label={status.label}
            color={status.color}
          />
          {document.virus_scan_status && (
            <Chip
              size="small"
              variant="outlined"
              label={safety.label}
              color={safety.color}
            />
          )}
        </Stack>
        {(safety.hint || status.hint) && (
          <Alert
            severity={
              safety.color === "error" || status.color === "error"
                ? "error"
                : "info"
            }
          >
            {safety.hint || status.hint}
          </Alert>
        )}
        <Stack direction="row" flexWrap="wrap" gap={1}>
          <Button
            component={Link}
            to={`/document/${document.uuid}`}
            variant="contained"
          >
            Open document
          </Button>
          {onDownload && document.virus_scan_status !== "infected" && (
            <Button
              variant="outlined"
              startIcon={<DownloadOutlined />}
              onClick={() => onDownload(document)}
            >
              Download
            </Button>
          )}
        </Stack>
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: "auto minmax(0, 1fr)",
            rowGap: 1.5,
            columnGap: 3,
          }}
        >
          {details.map(
            ([label, value]) =>
              value && (
                <Box key={label} sx={{ display: "contents" }}>
                  <Typography
                    component="dt"
                    variant="body2"
                    color="text.secondary"
                  >
                    {label}
                  </Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0 }}>
                    {value}
                  </Typography>
                </Box>
              ),
          )}
        </Box>
        {document.description && (
          <Typography>{document.description}</Typography>
        )}
        {!!document.tags?.length && (
          <Stack direction="row" gap={1} flexWrap="wrap">
            {document.tags.map((tag) => (
              <Chip key={tag} label={tag} size="small" />
            ))}
          </Stack>
        )}
        {(onEdit || onShare || onDelete) && <Divider />}
        <Stack
          direction="row"
          gap={1}
          flexWrap="wrap"
          sx={{ "& button": { px: 1 } }}
        >
          {onEdit && (
            <Button
              startIcon={<EditOutlined />}
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
          )}
          {onShare && (
            <Button
              startIcon={<LinkOutlined />}
              onClick={() => onShare(document)}
            >
              Copy link
            </Button>
          )}
          {onDelete && (
            <Button
              startIcon={<DeleteOutline />}
              color="error"
              sx={{ ml: "auto" }}
              onClick={() => setConfirming(true)}
            >
              Delete
            </Button>
          )}
        </Stack>
      </Stack>
      <Dialog
        open={confirming}
        onClose={() => !deleting && setConfirming(false)}
      >
        <DialogTitle>Delete document?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ overflowWrap: "anywhere" }}>
            Remove “{document.filename}” from inDoc? This cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleting}
            onClick={remove}
          >
            {deleting ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
      {editing && (
        <DocumentEditModal
          open
          document={document}
          onClose={() => setEditing(false)}
          onSaved={() => {
            onEdit?.(document);
            close();
          }}
        />
      )}
    </Drawer>
  );
}
