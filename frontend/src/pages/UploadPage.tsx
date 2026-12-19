import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  Box,
  Paper,
  Typography,
  Button,
  TextField,
  Chip,
  Alert,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from "@mui/material";
import {
  CloudUpload as UploadIcon,
  Delete as DeleteIcon,
  Close as CloseIcon,
  ExpandMore as ExpandMoreIcon,
  Refresh as RetryIcon,
  InfoOutlined as InfoIcon,
} from "@mui/icons-material";
import axios from "axios";
import {
  useDropzone,
  type FileRejection,
  type FileWithPath,
} from "react-dropzone";
import { useSnackbar } from "notistack";
import { useNavigate } from "react-router-dom";
import {
  useProcessingWebSocket,
  type ProcessingUpdate,
} from "../hooks/useProcessingWebSocket";
import { PrecisionDial } from "../components/instruments";
import DocumentProcessingProgress, {
  scanStatus,
  type UploadResult,
} from "../components/DocumentProcessingProgress";

interface UploadFile extends UploadResult {
  file: File;
  id: string;
  relativePath?: string;
}

interface UploadResponse {
  filename?: string;
  uuid?: string;
  document_uuid?: string;
  document_id?: string;
  existing_document?: { uuid?: string };
  status?: string;
  virus_scan_status?: string;
  error?: unknown;
}

const INDEXABLE_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "xlsx",
  "pptx",
  "txt",
  "html",
  "htm",
  "xml",
  "json",
  "eml",
  "png",
  "jpg",
  "jpeg",
  "tiff",
  "tif",
]);
const MAX_FILE_SIZE = 100 * 1024 * 1024;

function isIndexableFile(file: File): boolean {
  const i = file.name.lastIndexOf(".");
  return (
    i >= 0 && INDEXABLE_EXTENSIONS.has(file.name.slice(i + 1).toLowerCase())
  );
}

function documentId(value: unknown) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]+$/.test(value)
    ? value
    : undefined;
}

function uploadError(reason: unknown, count = 1): UploadResult {
  const status = axios.isAxiosError(reason)
    ? reason.response?.status
    : undefined;
  let note = "Could not confirm the upload. Check Documents before retrying.";
  if (status === 401) note = "Sign in again to upload files.";
  else if (status === 403) note = "You do not have permission to upload files.";
  else if (status === 413)
    note =
      count > 1 ? "Upload fewer files at a time." : "Choose a smaller file.";
  else if (status === 400 && count > 100)
    note = "Select up to 100 files at a time.";
  else if (status === 400 || status === 422)
    note = "Check the file and document details, then try again.";
  else if (status === 429) note = "Wait a moment before trying again.";
  else if (reason === "Empty file")
    note = "This file is empty. Choose a file with content.";
  else if (reason === "File read failed" || reason === "Invalid file")
    note = "Check that the file opens, then try again.";
  else if (reason === "Invalid file type" || reason === "Unsupported file type")
    note = "Choose a supported file type.";
  else if (reason === "Storage failed")
    note = "Could not save the file. Try again later.";
  return { status: "error", note };
}

// A successful HTTP response can still describe a rejected file or a saved file that could not start processing.
function uploadResult(
  data: UploadResponse | undefined,
  bulk: boolean,
): UploadResult {
  if (!data) return uploadError(undefined);
  if (data.status === "duplicate" || data.error === "Duplicate file") {
    return {
      status: "duplicate",
      documentId: documentId(
        data.existing_document?.uuid ?? data.document_uuid,
      ),
    };
  }
  if (data.status === "skipped") return { status: "skipped" };
  if (data.error === "Processing queue failed" && data.status === "uploaded") {
    return {
      status: "success",
      documentId: documentId(data.document_id),
      note: "File saved, but processing could not start. Contact support if it stays queued.",
    };
  }
  const id = documentId(data.document_uuid ?? data.uuid);
  if (data.error || data.status === "failed" || data.status === "error")
    return uploadError(data.error);
  if (bulk ? data.status !== "success" : !id || data.status !== "uploaded")
    return uploadError(undefined);
  return {
    status: "success",
    documentId: id,
    documentStatus: bulk ? "pending" : data.status,
    scanStatus: data.virus_scan_status,
  };
}

const UploadPage: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [metadata, setMetadata] = useState({
    title: "",
    description: "",
    tags: "",
    documentSetId: "",
  });
  const [showProcessingModal, setShowProcessingModal] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const selectedResult = files.find((f) => f.id === selectedId);
  const selectedScan = selectedResult?.scanStatus
    ? scanStatus(selectedResult.scanStatus)
    : undefined;
  const [transferPercent, setTransferPercent] = useState<number | null>(null);
  const [shouldAutoUpload, setShouldAutoUpload] = useState(false);
  const uploadingLock = useRef(false);

  const handleProcessingUpdate = useCallback(
    (update: ProcessingUpdate & { success?: boolean }) => {
      if (!update?.documentId) return;
      const { type, step, status } = update;
      if (type === "processing_update") {
        if (
          step !== "virus_scan" &&
          step !== "text_extraction" &&
          step !== "elasticsearch_indexing" &&
          step !== "qdrant_vector_index"
        )
          return;
        if (
          status !== "processing" &&
          status !== "completed" &&
          status !== "failed"
        )
          return;
      } else if (
        type !== "processing_started" &&
        !(
          type === "processing_completed" && typeof update.success === "boolean"
        )
      ) {
        return;
      }

      setFiles((prev) =>
        prev.map((f) => {
          if (f.status !== "success" || f.documentId !== update.documentId)
            return f;
          if (type === "processing_completed") {
            return {
              ...f,
              documentStatus: update.success ? "processed" : "failed",
              steps: undefined,
              note: undefined,
            };
          }
          if (type === "processing_started") {
            return {
              ...f,
              documentStatus: "processing",
              steps: undefined,
              note: undefined,
            };
          }
          // Worker progress numbers are stage markers, not measurements. A finished check is not a clean verdict.
          return {
            ...f,
            documentStatus: "processing",
            note: undefined,
            scanStatus: step === "virus_scan" ? undefined : f.scanStatus,
            steps: { ...f.steps, [step]: status },
          };
        }),
      );
    },
    [],
  );
  useProcessingWebSocket(handleProcessingUpdate);

  const onDrop = useCallback(
    (incoming: FileWithPath[], rejected: FileRejection[] = []) => {
      const accepted: FileWithPath[] = [];
      const skipped: File[] = rejected.map((item) => item.file);
      for (const file of incoming) {
        if (isIndexableFile(file) && file.size <= MAX_FILE_SIZE)
          accepted.push(file);
        else skipped.push(file);
      }
      if (skipped.length > 0) {
        const samples = skipped
          .slice(0, 3)
          .map((f) => f.name)
          .join(", ");
        const more = skipped.length > 3 ? ` (+${skipped.length - 3} more)` : "";
        enqueueSnackbar(
          `Skipped ${skipped.length} unsupported or oversized file${skipped.length === 1 ? "" : "s"}: ${samples}${more}. Choose a supported format up to 100 MB.`,
          { variant: "warning", autoHideDuration: 6000 },
        );
      }
      if (accepted.length === 0) return;
      const newFiles = accepted.map((file) => ({
        file,
        id: Math.random().toString(36).slice(2, 11),
        status: "pending" as const,
        relativePath:
          file.webkitRelativePath ||
          file.path?.replace(/^\/+/, "") ||
          undefined,
      }));
      setFiles((prev) => [...prev, ...newFiles]);
      setShouldAutoUpload(true);
    },
    [enqueueSnackbar],
  );

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open: openFileDialog,
  } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        [".docx"],
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
        ".xlsx",
      ],
      "application/vnd.openxmlformats-officedocument.presentationml.presentation":
        [".pptx"],
      "text/plain": [".txt"],
      "text/html": [".html", ".htm"],
      "text/xml": [".xml"],
      "application/json": [".json"],
      "message/rfc822": [".eml"],
      "image/png": [".png"],
      "image/jpeg": [".jpg", ".jpeg"],
      "image/tiff": [".tiff", ".tif"],
    },
    maxSize: MAX_FILE_SIZE,
  });

  const handleFolderSelect = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.style.display = "none";
    input.multiple = true;
    input.setAttribute("directory", "");
    input.setAttribute("webkitdirectory", "");
    document.body.appendChild(input);
    input.onchange = () => {
      onDrop(Array.from(input.files || []));
      input.remove();
    };
    input.oncancel = () => input.remove();
    input.click();
  };

  const postUpload = useCallback(
    async <T,>(url: string, formData: FormData, firstFile: File) => {
      const autoTitle =
        metadata.title || firstFile.name.replace(/\.[^.]+$/, "");
      if (autoTitle) formData.append("title", autoTitle);
      if (metadata.description)
        formData.append("description", metadata.description);
      if (metadata.tags) formData.append("tags", metadata.tags);
      if (metadata.documentSetId)
        formData.append("document_set_id", metadata.documentSetId);

      try {
        const response = await axios.post<T>(url, formData, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
            Accept: "application/json",
          },
          onUploadProgress: ({ loaded, total, lengthComputable }) => {
            // This measures the entire request, never a file inside a batch or the work after transfer.
            setTransferPercent(
              lengthComputable &&
                total &&
                Number.isFinite(total) &&
                Number.isFinite(loaded) &&
                loaded > 0 &&
                loaded < total
                ? Math.floor((loaded / total) * 100)
                : null,
            );
          },
        });
        return response.data;
      } finally {
        setTransferPercent(null);
      }
    },
    [metadata],
  );

  const handleBulkUpload = useCallback(
    async (pendingFiles: UploadFile[]) => {
      const formData = new FormData();
      const folderMapping: Record<string, string> = {};
      pendingFiles.forEach(({ file, relativePath }) => {
        formData.append("files", file);
        if (relativePath) folderMapping[file.name] = relativePath;
      });
      formData.append("folder_mapping", JSON.stringify(folderMapping));
      const ids = new Set(pendingFiles.map((f) => f.id));
      setFiles((prev) =>
        prev.map((f) => (ids.has(f.id) ? { ...f, status: "uploading" } : f)),
      );

      try {
        const data = await postUpload<{ files: UploadResponse[] }>(
          "/api/v1/files/upload/bulk",
          formData,
          pendingFiles[0].file,
        );
        const rows = Array.isArray(data?.files) ? data.files : [];
        // The bulk endpoint returns one row per input, in order. Equal filenames can occur in different folders.
        const results = new Map(
          pendingFiles.map(({ id, file }, index) => {
            const row = rows[index];
            return [
              id,
              uploadResult(row?.filename === file.name ? row : undefined, true),
            ];
          }),
        );
        setFiles((prev) =>
          prev.map((f) =>
            results.has(f.id) ? { ...f, ...results.get(f.id) } : f,
          ),
        );

        const outcomes = Array.from(results.values());
        const count = (status: UploadResult["status"]) =>
          outcomes.filter((result) => result.status === status).length;
        const uploaded = count("success");
        const duplicates = count("duplicate");
        const skipped = count("skipped");
        const failed = count("error");
        const summary = [
          uploaded && `${uploaded} uploaded`,
          duplicates && `${duplicates} duplicate${duplicates === 1 ? "" : "s"}`,
          skipped && `${skipped} skipped`,
          failed && `${failed} ${failed === 1 ? "needs" : "need"} attention`,
        ]
          .filter(Boolean)
          .join(" · ");
        enqueueSnackbar(summary, {
          variant: failed ? "warning" : uploaded ? "success" : "info",
          autoHideDuration: 6000,
          action: () => (
            <Button
              size="small"
              color="inherit"
              onClick={() => navigate("/documents")}
            >
              View Documents
            </Button>
          ),
        });
      } catch (error) {
        const result = uploadError(error, pendingFiles.length);
        setFiles((prev) =>
          prev.map((f) => (ids.has(f.id) ? { ...f, ...result } : f)),
        );
        enqueueSnackbar(result.note, { variant: "error" });
      }
    },
    [postUpload, enqueueSnackbar, navigate],
  );

  const handleSingleFileUpload = useCallback(
    async (pendingFiles: UploadFile[]) => {
      for (const { id, file, relativePath } of pendingFiles) {
        setFiles((prev) =>
          prev.map((f) => (f.id === id ? { ...f, status: "uploading" } : f)),
        );
        const formData = new FormData();
        formData.append("file", file);
        if (relativePath) formData.append("folder_path", relativePath);

        let result: UploadResult;
        try {
          const data = await postUpload<UploadResponse>(
            "/api/v1/files/upload",
            formData,
            file,
          );
          result = uploadResult(data, false);
        } catch (error) {
          result = uploadError(error);
        }
        setFiles((prev) =>
          prev.map((f) => (f.id === id ? { ...f, ...result } : f)),
        );

        if (result.status === "duplicate" && result.documentId) {
          enqueueSnackbar("Duplicate file. Opening the existing document.", {
            variant: "info",
          });
          navigate(`/document/${result.documentId}`);
        } else if (result.note) {
          enqueueSnackbar(`${file.name}: ${result.note}`, {
            variant: result.status === "error" ? "error" : "warning",
          });
        } else if (result.status === "success") {
          enqueueSnackbar(`${file.name} uploaded.`, { variant: "success" });
        }
      }
    },
    [postUpload, enqueueSnackbar, navigate],
  );

  const handleUpload = useCallback(async () => {
    const pendingFiles = files.filter((f) => f.status === "pending");
    if (!pendingFiles.length || uploadingLock.current) return;
    uploadingLock.current = true;
    setShowProcessingModal(true);
    try {
      if (pendingFiles.some((f) => f.relativePath)) {
        await handleBulkUpload(pendingFiles);
      } else {
        await handleSingleFileUpload(pendingFiles);
      }
    } finally {
      uploadingLock.current = false;
    }
  }, [files, handleBulkUpload, handleSingleFileUpload]);

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleRetryFile = (fileId: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === fileId ? { ...f, status: "pending", note: undefined } : f,
      ),
    );
    setShouldAutoUpload(true);
  };

  useEffect(() => {
    if (!shouldAutoUpload || uploadingLock.current) return;
    setShouldAutoUpload(false);
    void handleUpload();
  }, [shouldAutoUpload, handleUpload]);

  const isUploading = files.some((f) => f.status === "uploading");
  const pendingCount = files.filter((f) => f.status === "pending").length;
  const transfer = transferPercent !== null && isUploading && (
    <PrecisionDial
      label="Transfer"
      layout="inline"
      size={88}
      value={transferPercent}
      precision={0}
      status="active"
    />
  );

  const renderFile = (file: UploadFile) => (
    <DocumentProcessingProgress
      key={file.id}
      filename={file.relativePath?.replace(/^\.\//, "") || file.file.name}
      file={file}
    >
      {(file.status === "pending" ||
        file.status === "error" ||
        file.status === "skipped") && (
        <IconButton
          aria-label="Remove file"
          size="small"
          onClick={() => handleRemoveFile(file.id)}
          disabled={isUploading}
        >
          <DeleteIcon fontSize="small" />
        </IconButton>
      )}
      {file.status === "error" && (
        <Button
          size="small"
          startIcon={<RetryIcon />}
          disabled={isUploading}
          onClick={() => handleRetryFile(file.id)}
        >
          Retry
        </Button>
      )}
      {(file.status === "success" || file.status === "duplicate") && (
        <IconButton
          title="View details"
          size="small"
          onClick={() => {
            setShowProcessingModal(false);
            setSelectedId(file.id);
          }}
        >
          <InfoIcon fontSize="small" />
        </IconButton>
      )}
    </DocumentProcessingProgress>
  );

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" component="h2" sx={{ fontWeight: 600, mb: 2 }}>
        Upload Documents
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={8}>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
            <Box
              {...getRootProps()}
              sx={{
                border: "1px dashed",
                borderColor: isDragActive ? "primary.main" : "divider",
                borderRadius: 2,
                p: { xs: 2, sm: 4 },
                textAlign: "center",
                cursor: "pointer",
                bgcolor: isDragActive ? "action.hover" : "background.paper",
                "&:hover, &:focus-visible": {
                  borderColor: "primary.main",
                  bgcolor: "action.hover",
                },
              }}
            >
              <input {...getInputProps()} />
              <UploadIcon sx={{ fontSize: 40, color: "primary.main", mb: 1 }} />
              <Typography variant="h6" gutterBottom sx={{ fontWeight: 600 }}>
                {isDragActive
                  ? "Release to upload"
                  : "Drop files or folders here"}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Uploads start automatically. You can check processing status in
                Documents.
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 1.5,
                  mb: 3,
                  flexWrap: "wrap",
                }}
              >
                <Button
                  variant="contained"
                  onClick={(e) => {
                    e.stopPropagation();
                    openFileDialog();
                  }}
                >
                  Choose Files
                </Button>
                <Button
                  variant="outlined"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleFolderSelect();
                  }}
                >
                  Choose Folder
                </Button>
              </Box>
              <Box sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  PDF, DOCX, XLSX, PPTX, TXT, HTML, XML, JSON, EML, PNG, JPEG or
                  TIFF
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Up to 100 MB per file
                </Typography>
              </Box>
            </Box>

            {files.length > 0 && (
              <Box sx={{ mt: 3 }}>
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Files ({files.length})
                  </Typography>
                  <Button
                    size="small"
                    onClick={() => setShowProcessingModal(true)}
                  >
                    View processing
                  </Button>
                </Box>
                {!showProcessingModal && transfer}
                {files.map(renderFile)}
              </Box>
            )}
          </Paper>
        </Grid>

        <Grid item xs={12} md={4}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
              Document details
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              File names become titles by default. Add details before selecting
              files to apply them to the upload.
            </Typography>
            <Accordion
              disableGutters
              elevation={0}
              sx={{ bgcolor: "transparent", "&:before": { display: "none" } }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Advanced metadata
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TextField
                  fullWidth
                  label="Title"
                  value={metadata.title}
                  onChange={(e) =>
                    setMetadata({ ...metadata, title: e.target.value })
                  }
                  margin="normal"
                  helperText="Leave blank to use the file name"
                />
                <TextField
                  fullWidth
                  label="Description"
                  value={metadata.description}
                  onChange={(e) =>
                    setMetadata({ ...metadata, description: e.target.value })
                  }
                  margin="normal"
                  multiline
                  rows={3}
                />
                <TextField
                  fullWidth
                  label="Tags"
                  value={metadata.tags}
                  onChange={(e) =>
                    setMetadata({ ...metadata, tags: e.target.value })
                  }
                  margin="normal"
                  helperText="Comma-separated tags"
                />
                {metadata.tags && (
                  <Box sx={{ mt: 1 }}>
                    {metadata.tags.split(",").map((tag, index) => (
                      <Chip
                        key={index}
                        label={tag.trim()}
                        size="small"
                        sx={{ mr: 0.5, mb: 0.5 }}
                      />
                    ))}
                  </Box>
                )}
                <TextField
                  fullWidth
                  label="Document set"
                  value={metadata.documentSetId}
                  onChange={(e) =>
                    setMetadata({ ...metadata, documentSetId: e.target.value })
                  }
                  margin="normal"
                  placeholder="my-document-set"
                />
              </AccordionDetails>
            </Accordion>
          </Paper>

          {pendingCount > 0 && (
            <Button
              variant="contained"
              fullWidth
              onClick={handleUpload}
              disabled={isUploading}
              startIcon={<UploadIcon />}
              sx={{ mt: 2 }}
            >
              Upload {pendingCount} file{pendingCount === 1 ? "" : "s"}
            </Button>
          )}

          <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
            Folders include subfolders. Choose up to 100 files at a time.
            Duplicates and unsupported files are skipped.
          </Alert>
        </Grid>
      </Grid>

      <Dialog
        open={Boolean(selectedResult)}
        onClose={() => setSelectedId(undefined)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Upload details</DialogTitle>
        <DialogContent>
          {selectedResult && (
            <>
              <DocumentProcessingProgress
                filename={selectedResult.file.name}
                file={selectedResult}
              />
              <Box
                sx={{
                  mt: 2,
                  display: "flex",
                  gap: 1.5,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <Typography variant="body2" color="text.secondary">
                  {(selectedResult.file.size / 1024).toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  })}{" "}
                  KB
                </Typography>
                {selectedScan && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={selectedScan.label}
                    color={selectedScan.color}
                  />
                )}
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: "wrap" }}>
          <Button onClick={() => setSelectedId(undefined)}>Close</Button>
          <Button
            onClick={() => {
              setSelectedId(undefined);
              setShowProcessingModal(true);
            }}
          >
            View processing
          </Button>
          <Button
            variant="contained"
            onClick={() =>
              navigate(
                selectedResult?.documentId
                  ? `/document/${selectedResult.documentId}`
                  : "/documents",
              )
            }
          >
            {selectedResult?.documentId ? "View document" : "View Documents"}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={showProcessingModal}
        onClose={() => setShowProcessingModal(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          Upload and processing
          <IconButton
            aria-label="Close"
            onClick={() => setShowProcessingModal(false)}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {transfer}
          {files.map(renderFile)}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowProcessingModal(false)}>Close</Button>
          <Button variant="outlined" onClick={() => navigate("/documents")}>
            View Documents
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default UploadPage;
