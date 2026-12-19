import type { ReactNode } from "react";
import {
  Box,
  Chip,
  CircularProgress,
  Typography,
  type ChipProps,
} from "@mui/material";

type ProcessingSteps = Partial<
  Record<
    | "virus_scan"
    | "text_extraction"
    | "elasticsearch_indexing"
    | "qdrant_vector_index",
    "processing" | "completed" | "failed"
  >
>;

export interface UploadResult {
  status:
    "pending" | "uploading" | "success" | "duplicate" | "skipped" | "error";
  documentId?: string;
  documentStatus?: string;
  scanStatus?: string;
  steps?: ProcessingSteps;
  note?: string;
}

interface Status {
  label: string;
  color?: ChipProps["color"];
  busy?: boolean;
  hint?: string;
}

export function documentStatus(status: unknown): Status {
  switch (status) {
    case "pending":
    case "uploaded":
      return { label: "Queued for processing" };
    case "processing":
      return { label: "Processing", busy: true };
    case "text_extracted":
      return { label: "Preparing for search", busy: true };
    case "processed":
      return { label: "Processed", color: "success" };
    case "indexed":
      return { label: "Ready for search", color: "success" };
    case "stored":
      return {
        label: "Saved",
        hint: "Search by file name or document details.",
      };
    case "partially_indexed":
      return {
        label: "Limited search",
        color: "warning",
        hint: "Some content may not appear in search results.",
      };
    case "failed":
      return {
        label: "Processing failed",
        color: "error",
        hint: "Check that the original file opens. If it does, contact support.",
      };
    default:
      return { label: "Status unavailable" };
  }
}

export function scanStatus(status: unknown): Status {
  switch (status) {
    case "pending":
      return { label: "Safety check pending" };
    case "scanning":
      return { label: "Checking file safety", busy: true };
    case "clean":
      return { label: "No threats found", color: "success" };
    case "infected":
      return {
        label: "Threat detected",
        color: "error",
        hint: "Do not open this file. Contact your security team.",
      };
    case "skipped":
      return { label: "Safety check skipped", color: "warning" };
    case "error":
      return { label: "Safety check incomplete", color: "warning" };
    default:
      return { label: "Safety check unavailable" };
  }
}

function uploadStatus(file: UploadResult): Status {
  switch (file.status) {
    case "pending":
      return { label: "Waiting to upload" };
    case "uploading":
      return { label: "Uploading", busy: true };
    case "duplicate":
      return {
        label: "Duplicate",
        color: "warning",
        hint: "Already in Documents. No new copy was added.",
      };
    case "skipped":
      return {
        label: "Skipped",
        color: "warning",
        hint: "Choose a supported file type.",
      };
    case "error":
      return { label: "Upload issue", color: "error" };
  }

  const { steps, scanStatus: scan } = file;
  if (scan === "infected") return scanStatus(scan);
  if (steps?.virus_scan === "failed") {
    return {
      label: "Safety check failed",
      color: "error",
      hint: "Review the safety check in Documents before downloading.",
    };
  }
  if (steps?.text_extraction === "failed") return documentStatus("failed");
  if (
    steps?.elasticsearch_indexing === "failed" ||
    steps?.qdrant_vector_index === "failed"
  ) {
    return {
      label: "Search unavailable or limited",
      color: "warning",
      hint: "Open the document to check its current status.",
    };
  }
  if (
    steps?.elasticsearch_indexing === "completed" &&
    steps.qdrant_vector_index === "completed"
  ) {
    return documentStatus("processed");
  }
  if (steps?.elasticsearch_indexing || steps?.qdrant_vector_index)
    return documentStatus("text_extracted");
  if (steps?.text_extraction === "completed")
    return documentStatus("processing");
  if (steps?.text_extraction === "processing")
    return { label: "Reading document", busy: true };
  if (steps?.virus_scan === "processing") return scanStatus("scanning");
  if (file.note) return { label: "Uploaded", color: "warning" };
  return documentStatus(file.documentStatus);
}

interface DocumentProcessingProgressProps {
  filename: string;
  file: UploadResult;
  children?: ReactNode;
}

export function DocumentProcessingProgress({
  filename,
  file,
  children,
}: DocumentProcessingProgressProps) {
  const { label, color, busy, hint } = uploadStatus(file);
  const note = file.note || hint;
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        flexWrap: "wrap",
        py: 1.5,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Box sx={{ flex: "1 1 180px", minWidth: 0, overflowWrap: "anywhere" }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {filename}
        </Typography>
        {note && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {note}
          </Typography>
        )}
      </Box>
      <Box
        sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}
      >
        <Chip
          size="small"
          variant="outlined"
          color={busy ? "primary" : color}
          icon={
            busy ? (
              <CircularProgress size={13} color="inherit" aria-hidden />
            ) : undefined
          }
          label={label}
        />
        {children}
      </Box>
    </Box>
  );
}

export default DocumentProcessingProgress;
