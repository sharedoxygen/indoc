import React from "react";
import {
  Alert,
  Box,
  Paper,
  Typography,
  Button,
  Chip,
  Stack,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
} from "@mui/material";
import {
  ArrowBack,
  DeleteOutline,
  DownloadOutlined,
  EditOutlined,
} from "@mui/icons-material";
import { useNavigate, useParams } from "react-router-dom";
import {
  useGetDocumentQuery,
  useDeleteDocumentMutation,
  useScanVirusDocumentMutation,
} from "../store/api";
import { useAppSelector } from "../hooks/redux";
import DocumentEditModal from "../components/DocumentEditModal";
import { useSnackbar } from "notistack";
import {
  documentStatus,
  scanStatus,
} from "../components/DocumentProcessingProgress";
import {
  downloadFile,
  fetchFile,
  formatFileSize,
} from "../services/documentFiles";

interface ViewerDocument {
  uuid: string;
  can_edit: boolean;
  filename: string;
  title?: string;
  description?: string;
  tags?: string[];
  file_type: string;
  file_size: number;
  status: string;
  virus_scan_status: string;
  full_text?: string | null;
}

function actionError(error: unknown, fallback: string) {
  const status =
    error && typeof error === "object" && "status" in error
      ? error.status
      : undefined;
  switch (status) {
    case 401:
      return "Sign in again to continue.";
    case 403:
      return "You do not have permission to do this.";
    case 404:
      return "This file is no longer available.";
    case 422:
      return "Check the document details and try again.";
    case 429:
      return "Wait a moment before trying again.";
    default:
      return fallback;
  }
}

const DocumentViewer: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { currentData, error, isError, refetch } = useGetDocumentQuery(
    id as string,
    { skip: !id },
  );
  const doc = currentData as ViewerDocument | undefined;
  const admin = useAppSelector((state) => state.auth.user?.role === "Admin");
  const [deleteDocument, { isLoading: isDeleting }] =
    useDeleteDocumentMutation();
  const [scanVirus, { isLoading: isScanning }] = useScanVirusDocumentMutation();

  const [editing, setEditing] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [isDownloading, setIsDownloading] = React.useState(false);
  const [preview, setPreview] = React.useState<{
    id: string;
    url?: string;
    error?: string;
  }>();

  const filename =
    typeof doc?.filename === "string"
      ? doc.filename.split(/[\\/]/).pop() || "Document"
      : "Document";
  const fileType =
    typeof doc?.file_type === "string" ? doc.file_type.toLowerCase() : "";
  const isPdf = fileType === "pdf";
  const isImage = ["png", "jpg", "jpeg", "gif", "bmp", "webp"].includes(
    fileType,
  );
  const unsafe = doc?.virus_scan_status === "infected";
  const showFile = (isPdf || isImage) && !unsafe;

  React.useEffect(() => {
    if (!id || !showFile) return;
    let active = true;
    let url: string | undefined;
    setPreview(undefined);
    fetchFile(id, "preview", isPdf)
      .then((blob) => {
        if (!active) return;
        url = URL.createObjectURL(blob);
        setPreview({ id, url });
      })
      .catch((reason) => {
        if (active)
          setPreview({
            id,
            error: actionError(
              reason,
              "Preview unavailable. Try downloading the file.",
            ),
          });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, showFile, isPdf]);

  const handleDownload = async () => {
    if (!id || !doc) return;
    setIsDownloading(true);
    try {
      await downloadFile(id, filename);
    } catch (reason) {
      enqueueSnackbar(
        actionError(reason, "Could not download the file. Try again."),
        { variant: "error" },
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    try {
      await deleteDocument(id).unwrap();
      navigate("/documents");
    } catch (reason) {
      enqueueSnackbar(
        actionError(reason, "Could not delete the document. Try again."),
        { variant: "error" },
      );
    }
  };

  const handleVirusScan = async () => {
    if (!id) return;
    try {
      await scanVirus(id).unwrap();
      await refetch();
    } catch (reason) {
      enqueueSnackbar(
        actionError(
          reason,
          "Could not check the file for threats. Try again later.",
        ),
        { variant: "error" },
      );
    }
  };

  if (isError || !id) {
    return (
      <Stack spacing={2} alignItems="flex-start">
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate("/documents")}
        >
          Back to Documents
        </Button>
        <Alert
          severity="error"
          action={
            id && (
              <Button color="inherit" onClick={() => refetch()}>
                Retry
              </Button>
            )
          }
        >
          {actionError(error, "Could not load this document. Try again.")}
        </Alert>
      </Stack>
    );
  }
  if (!doc) {
    return (
      <Box sx={{ textAlign: "center", p: 4 }}>
        <CircularProgress aria-label="Loading document" size={28} />
      </Box>
    );
  }

  const status = documentStatus(doc.status);
  const scan = scanStatus(doc.virus_scan_status);
  const text =
    (doc.status === "indexed" || doc.status === "partially_indexed") &&
    typeof doc.full_text === "string"
      ? doc.full_text
      : "";
  const canScan =
    doc.can_edit &&
    (doc.virus_scan_status === "pending" || doc.virus_scan_status === "error");
  const knownType =
    isPdf ||
    isImage ||
    [
      "docx",
      "xlsx",
      "pptx",
      "txt",
      "html",
      "htm",
      "xml",
      "json",
      "eml",
      "tiff",
      "tif",
    ].includes(fileType);

  return (
    <Box>
      <Stack
        direction="row"
        alignItems="center"
        flexWrap="wrap"
        gap={1}
        sx={{ mb: 2 }}
      >
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate("/documents")}
          sx={{ mr: "auto" }}
        >
          Back to Documents
        </Button>
        {doc.can_edit && (
          <Button startIcon={<EditOutlined />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {admin && (
          <Button
            color="error"
            startIcon={<DeleteOutline />}
            onClick={() => setConfirmOpen(true)}
            disabled={isDeleting}
          >
            Delete
          </Button>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography
          variant="h1"
          sx={{ fontSize: 26, overflowWrap: "anywhere", mb: 1 }}
        >
          {doc.title || filename}
        </Typography>
        {doc.title && doc.title !== filename && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mb: 1.5, overflowWrap: "anywhere" }}
          >
            {filename}
          </Typography>
        )}

        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          alignItems="center"
          sx={{ mb: 2 }}
        >
          {knownType && <Chip label={fileType.toUpperCase()} size="small" />}
          {Number.isFinite(doc.file_size) && (
            <Chip label={formatFileSize(doc.file_size)} size="small" />
          )}
          <Chip
            label={status.label}
            size="small"
            variant="outlined"
            color={status.color}
          />
          <Chip
            label={isScanning ? "Checking file safety" : scan.label}
            size="small"
            variant="outlined"
            color={scan.color}
          />
          {canScan && (
            <Button
              size="small"
              variant="outlined"
              onClick={handleVirusScan}
              disabled={isScanning}
            >
              {isScanning ? "Scanning…" : "Scan Now"}
            </Button>
          )}
        </Stack>

        {doc.description && (
          <Typography sx={{ overflowWrap: "anywhere" }}>
            {doc.description}
          </Typography>
        )}
        {!!doc.tags?.length && (
          <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1.5 }}>
            {doc.tags.map((tag) => (
              <Chip key={tag} label={tag} size="small" />
            ))}
          </Stack>
        )}

        <Divider sx={{ my: 2 }} />
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          sx={{ mb: 2 }}
        >
          <Typography variant="h6" component="h2">
            Preview
          </Typography>
          {!unsafe && (
            <Button
              size="small"
              startIcon={<DownloadOutlined />}
              onClick={handleDownload}
              disabled={isDownloading}
            >
              {isDownloading ? "Downloading…" : "Download file"}
            </Button>
          )}
        </Stack>
        <Stack spacing={2}>
          {unsafe ? (
            <Alert severity="error" variant="outlined">
              {scan.hint}
            </Alert>
          ) : (
            <>
              {status.hint && (
                <Alert
                  severity={
                    status.color === "error"
                      ? "error"
                      : status.color === "warning"
                        ? "warning"
                        : "info"
                  }
                  variant="outlined"
                >
                  {status.hint}
                </Alert>
              )}
              {showFile &&
                (preview?.id !== id ? (
                  <Stack
                    direction="row"
                    alignItems="center"
                    spacing={1}
                    role="status"
                  >
                    <CircularProgress size={18} aria-hidden />
                    <Typography variant="body2">Loading preview…</Typography>
                  </Stack>
                ) : preview.error ? (
                  <Typography variant="body2" color="text.secondary">
                    {preview.error}
                  </Typography>
                ) : isPdf ? (
                  <object
                    data={preview.url}
                    type="application/pdf"
                    width="100%"
                    height="600"
                    aria-label="PDF preview"
                  >
                    <Typography variant="body2">
                      PDF preview unavailable. Download the file to view it.
                    </Typography>
                  </object>
                ) : (
                  <Box
                    component="img"
                    src={preview.url}
                    alt="Document preview"
                    sx={{
                      width: "100%",
                      maxHeight: 600,
                      objectFit: "contain",
                      borderRadius: 1,
                    }}
                    onError={() =>
                      setPreview({
                        id,
                        error:
                          "Image preview unavailable. Try downloading the file.",
                      })
                    }
                  />
                ))}
              {text && !isImage ? (
                <Box
                  sx={{
                    maxHeight: isPdf ? 600 : 300,
                    overflow: "auto",
                    p: 2,
                    bgcolor: "background.default",
                    borderRadius: 1,
                  }}
                >
                  <Typography
                    variant="body1"
                    sx={{
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                      lineHeight: 1.7,
                    }}
                  >
                    {text.length > 1000 ? `${text.slice(0, 1000)}…` : text}
                  </Typography>
                </Box>
              ) : (
                !showFile &&
                doc.status !== "failed" && (
                  <Typography variant="body2" color="text.secondary">
                    {status.busy ||
                    doc.status === "uploaded" ||
                    doc.status === "pending"
                      ? "Check back after processing for a text preview."
                      : "No text preview available. Download the file to view it."}
                  </Typography>
                )
              )}
            </>
          )}
        </Stack>
      </Paper>

      {editing && doc.can_edit && (
        <DocumentEditModal
          open
          document={doc}
          onClose={() => setEditing(false)}
        />
      )}
      <Dialog open={admin && confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Delete Document</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete this document?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button color="error" onClick={handleDelete} disabled={isDeleting}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default DocumentViewer;
