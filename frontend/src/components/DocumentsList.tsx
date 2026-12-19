import React, { useState } from "react";
import {
  alpha,
  Box,
  Checkbox,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useMediaQuery,
  type Theme,
} from "@mui/material";
import {
  AudioFileOutlined,
  Code,
  DescriptionOutlined,
  DownloadOutlined,
  ImageOutlined,
  InsertDriveFileOutlined,
  PictureAsPdfOutlined,
  TableChartOutlined,
  VideoLibraryOutlined,
  VisibilityOutlined,
} from "@mui/icons-material";
import { format, isValid } from "date-fns";
import { enqueueSnackbar } from "notistack";
import { downloadFile, formatFileSize } from "../services/documentFiles";
import { useAppSelector } from "../hooks/redux";
import { useDeleteDocumentMutation } from "../store/api";
import { documentStatus } from "./DocumentProcessingProgress";
import DocumentDetailsDrawer from "./DocumentDetailsDrawer";

export type DocumentFile = NonNullable<
  React.ComponentProps<typeof DocumentDetailsDrawer>["document"]
>;

interface DocumentsListProps {
  documents: DocumentFile[];
  isLoading: boolean;
  selectedDocuments: string[];
  onDocumentSelect: (selected: string[]) => void;
  onCorpusChanged: () => void;
}

function downloadDocument(doc: DocumentFile) {
  if (doc.virus_scan_status === "infected") return;
  void downloadFile(doc.uuid, doc.filename).catch(() => {
    enqueueSnackbar("Could not download the file. Please try again.", {
      variant: "error",
    });
  });
}

async function copyDocumentLink(doc: DocumentFile) {
  try {
    await navigator.clipboard.writeText(
      `${window.location.origin}/document/${doc.uuid}`,
    );
    enqueueSnackbar("Document link copied", { variant: "success" });
  } catch {
    enqueueSnackbar(
      "Could not copy the link. Open the document and copy its address instead.",
      { variant: "warning" },
    );
  }
}

interface WorkspaceDocumentDrawerProps {
  document: DocumentFile | null;
  onClose: () => void;
  onEdited: () => void;
  allowDelete?: boolean;
}

export function WorkspaceDocumentDrawer({
  document,
  onClose,
  onEdited,
  allowDelete,
}: WorkspaceDocumentDrawerProps) {
  const admin = useAppSelector((state) => state.auth.user?.role === "Admin");
  const [deleteDocument] = useDeleteDocumentMutation();
  const remove = async (doc: DocumentFile) => {
    try {
      await deleteDocument(doc.uuid).unwrap();
      enqueueSnackbar("Document deleted", { variant: "success" });
    } catch (error) {
      enqueueSnackbar("Could not delete the document. Please try again.", {
        variant: "error",
      });
      throw error;
    }
  };
  return (
    <DocumentDetailsDrawer
      open={Boolean(document)}
      document={document}
      onClose={onClose}
      onEdit={document?.can_edit ? onEdited : undefined}
      onDownload={downloadDocument}
      onShare={copyDocumentLink}
      onDelete={allowDelete && admin ? remove : undefined}
    />
  );
}

function fileIcon(fileType: string) {
  const type = fileType.toLowerCase();
  if (type === "pdf")
    return <PictureAsPdfOutlined fontSize="small" color="error" />;
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(type))
    return <ImageOutlined fontSize="small" color="primary" />;
  if (["doc", "docx"].includes(type))
    return <DescriptionOutlined fontSize="small" color="primary" />;
  if (["xls", "xlsx", "csv"].includes(type))
    return <TableChartOutlined fontSize="small" color="success" />;
  if (["mp4", "avi", "mov"].includes(type))
    return <VideoLibraryOutlined fontSize="small" color="secondary" />;
  if (["mp3", "wav"].includes(type))
    return <AudioFileOutlined fontSize="small" color="warning" />;
  if (["js", "ts", "py", "java"].includes(type))
    return <Code fontSize="small" color="action" />;
  return <InsertDriveFileOutlined fontSize="small" color="action" />;
}

function FileStatus({ doc }: { doc: DocumentFile }) {
  const { status } = doc;
  if (!status) return null;

  const label =
    status === "indexed"
      ? "Ready"
      : status === "uploaded" || status === "pending"
        ? "Queued"
        : documentStatus(status).label;
  const color =
    status === "indexed"
      ? "success.main"
      : status === "failed"
        ? "error.main"
        : status === "processing"
          ? "primary.main"
          : "text.secondary";
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.875,
        color: "text.primary",
      }}
    >
      <Box
        component="span"
        sx={{
          width: 7,
          height: 7,
          flexShrink: 0,
          borderRadius: "50%",
          bgcolor: color,
        }}
      />
      {label}
    </Box>
  );
}

interface DocumentRowsProps {
  documents: DocumentFile[];
  onOpen: (doc: DocumentFile) => void;
  selection?: Pick<
    DocumentsListProps,
    "selectedDocuments" | "onDocumentSelect"
  >;
}

export const DocumentRows = React.memo(function DocumentRows({
  documents,
  onOpen,
  selection,
}: DocumentRowsProps) {
  const mobile = useMediaQuery((theme: Theme) => theme.breakpoints.down("sm"));
  const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up("lg"));

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Table
        size="small"
        aria-label="Document files"
        sx={{
          tableLayout: "fixed",
          borderCollapse: "separate",
          "& .MuiTableCell-root": {
            fontSize: 13,
            color: "text.secondary",
            borderColor: "divider",
            fontVariantNumeric: "tabular-nums",
            px: { xs: 0.5, sm: 1, lg: 2 },
            py: 0.875,
            "&:first-of-type": { pl: { xs: 1.5, sm: 2 } },
            "&:last-of-type": { pr: { xs: 0.5, sm: 1, lg: 1.5 } },
          },
          "& .MuiTableCell-head": {
            bgcolor: "background.default",
            fontWeight: 600,
            whiteSpace: "nowrap",
            position: { sm: "sticky" },
            top: (theme) => theme.spacing(8),
            zIndex: 1,
            "&:first-of-type": { borderTopLeftRadius: 11 },
            "&:last-of-type": { borderTopRightRadius: 11 },
          },
          "& .MuiTableRow-root:last-child .MuiTableCell-body": {
            borderBottom: 0,
          },
          "& .MuiTableCell-paddingCheckbox:first-of-type": {
            width: 44,
            p: 0,
            textAlign: "center",
            "& .MuiCheckbox-root": { p: 1.25 },
          },
          "& .MuiIconButton-root": {
            p: { xs: 1.25, sm: 0.875 },
            "&:hover": { color: "primary.main" },
          },
        }}
      >
        <TableHead>
          <TableRow>
            {selection && (
              <TableCell padding="checkbox" aria-label="Selection" />
            )}
            <TableCell>File name</TableCell>
            {wide && <TableCell sx={{ width: 92 }}>Type</TableCell>}
            {wide && (
              <TableCell align="right" sx={{ width: 122 }}>
                Size
              </TableCell>
            )}
            {!mobile && (
              <TableCell sx={{ width: { sm: 112, lg: 150 } }}>
                Created
              </TableCell>
            )}
            {!mobile && (
              <TableCell sx={{ width: { sm: 108, lg: 146 } }}>Status</TableCell>
            )}
            <TableCell
              align="right"
              sx={{ width: { xs: 88, sm: 92, lg: 112 } }}
            >
              <Box component="span" sx={{ pr: 1 }}>
                Actions
              </Box>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {documents.map((doc) => {
            const selected =
              selection?.selectedDocuments.includes(doc.uuid) ?? false;
            const name = selection && doc.title ? doc.title : doc.filename;
            const description =
              selection &&
              [
                doc.folder_path,
                name !== doc.filename && doc.filename,
                doc.description,
              ]
                .filter(Boolean)
                .join(" · ");
            const type = doc.file_type.toUpperCase();
            const size = formatFileSize(doc.file_size);
            const date = new Date(doc.created_at);
            const created =
              doc.created_at && isValid(date)
                ? format(date, "MMM d, yyyy")
                : "—";
            const status = <FileStatus doc={doc} />;
            return (
              <TableRow
                key={doc.uuid}
                hover
                selected={selected}
                onClick={() => onOpen(doc)}
                sx={{
                  cursor: "pointer",
                  overflowWrap: "anywhere",
                  "&.Mui-selected": {
                    bgcolor: (theme) => alpha(theme.palette.primary.main, 0.09),
                  },
                  "&:not(.Mui-selected):focus-within": {
                    bgcolor: "action.hover",
                  },
                }}
              >
                {selection && (
                  <TableCell
                    padding="checkbox"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      size="small"
                      inputProps={{ "aria-label": `Select ${doc.filename}` }}
                      checked={selected}
                      onChange={() =>
                        selection.onDocumentSelect(
                          selected
                            ? selection.selectedDocuments.filter(
                                (id) => id !== doc.uuid,
                              )
                            : [...selection.selectedDocuments, doc.uuid],
                        )
                      }
                    />
                  </TableCell>
                )}
                <TableCell>
                  <Box
                    sx={{ display: "flex", alignItems: "center", gap: 1.25 }}
                  >
                    {!mobile && fileIcon(doc.file_type)}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        title={name}
                        noWrap={!mobile}
                        sx={{
                          fontSize: 14,
                          fontWeight: 550,
                          lineHeight: 1.5,
                          color: "text.primary",
                          display: { xs: "-webkit-box", sm: "block" },
                          overflow: "hidden",
                          WebkitBoxOrient: "vertical",
                          WebkitLineClamp: 2,
                        }}
                      >
                        {name}
                      </Typography>
                      {description && (
                        <Typography variant="body2" noWrap title={description}>
                          {description}
                        </Typography>
                      )}
                      {!wide && (
                        <Typography variant="body2">
                          {type} · {size}
                          {mobile && ` · ${created}`}
                        </Typography>
                      )}
                      {mobile && status}
                    </Box>
                  </Box>
                </TableCell>
                {wide && <TableCell>{type}</TableCell>}
                {wide && <TableCell align="right">{size}</TableCell>}
                {!mobile && <TableCell>{created}</TableCell>}
                {!mobile && <TableCell>{status}</TableCell>}
                <TableCell
                  align="right"
                  onClick={(event) => event.stopPropagation()}
                  sx={{ whiteSpace: "nowrap" }}
                >
                  <Tooltip describeChild title="View details">
                    <IconButton
                      size="small"
                      aria-label={`View details for ${doc.filename}`}
                      onClick={() => onOpen(doc)}
                    >
                      <VisibilityOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip describeChild title="Download">
                    <IconButton
                      size="small"
                      aria-label={`Download ${doc.filename}`}
                      disabled={doc.virus_scan_status === "infected"}
                      onClick={() => downloadDocument(doc)}
                    >
                      <DownloadOutlined fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Paper>
  );
});

export const DocumentsList: React.FC<DocumentsListProps> = ({
  documents,
  isLoading,
  selectedDocuments,
  onDocumentSelect,
  onCorpusChanged,
}) => {
  const [selectedDocument, setSelectedDocument] = useState<DocumentFile | null>(
    null,
  );
  const selection = React.useMemo(
    () => ({ selectedDocuments, onDocumentSelect }),
    [selectedDocuments, onDocumentSelect],
  );

  return (
    <>
      {isLoading ? (
        <Typography role="status">Loading…</Typography>
      ) : (
        <DocumentRows
          documents={documents}
          onOpen={setSelectedDocument}
          selection={selection}
        />
      )}
      <WorkspaceDocumentDrawer
        document={selectedDocument}
        onClose={() => setSelectedDocument(null)}
        onEdited={onCorpusChanged}
        allowDelete
      />
    </>
  );
};
