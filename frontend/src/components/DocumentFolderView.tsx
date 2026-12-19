import React, { useMemo, useState } from "react";
import {
  alpha,
  Box,
  Breadcrumbs,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Link,
  Paper,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  DeleteOutline,
  DeleteSweepOutlined,
  Folder,
  NavigateNext,
} from "@mui/icons-material";
import { useSnackbar } from "notistack";
import { useAppSelector } from "../hooks/redux";
import { formatFileSize } from "../services/documentFiles";
import {
  DocumentRows,
  WorkspaceDocumentDrawer,
  type DocumentFile,
} from "./DocumentsList";

interface FolderNode {
  name: string;
  path: string;
  files: DocumentFile[];
  subfolders: Map<string, FolderNode>;
  totalSize: number;
  fileCount: number;
}

interface DocumentFolderViewProps {
  documents: DocumentFile[];
  onCorpusChanged: () => void;
}

const DocumentFolderView: React.FC<DocumentFolderViewProps> = ({
  documents,
  onCorpusChanged,
}) => {
  const { enqueueSnackbar } = useSnackbar();
  const admin = useAppSelector((state) => state.auth.user?.role === "Admin");
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<DocumentFile | null>(
    null,
  );
  const [folderToDelete, setFolderToDelete] = useState<FolderNode | null>(null);
  const [deletingFolder, setDeletingFolder] = useState(false);

  const folderTree = useMemo(() => {
    const root: FolderNode = {
      name: "root",
      path: "",
      files: [],
      subfolders: new Map(),
      totalSize: 0,
      fileCount: 0,
    };

    documents.forEach((doc) => {
      const parts = (doc.folder_path || "").split("/").filter(Boolean);
      let current = root;
      parts.forEach((part, index) => {
        if (!current.subfolders.has(part)) {
          current.subfolders.set(part, {
            name: part,
            path: parts.slice(0, index + 1).join("/"),
            files: [],
            subfolders: new Map(),
            totalSize: 0,
            fileCount: 0,
          });
        }
        current = current.subfolders.get(part)!;
        current.totalSize += doc.file_size;
        current.fileCount += 1;
      });
      current.files.push(doc);
    });

    return root;
  }, [documents]);

  // A server-side filter can remove part of the open path. Only show ancestors still in the result.
  let currentFolder = folderTree;
  for (const part of currentPath) {
    const child = currentFolder.subfolders.get(part);
    if (!child) break;
    currentFolder = child;
  }
  const path = currentFolder.path.split("/").filter(Boolean);
  const folders = Array.from(currentFolder.subfolders.values());
  const files = currentFolder.files;

  const handleDeleteFolder = async () => {
    if (!folderToDelete) return;
    setDeletingFolder(true);
    try {
      const form = new FormData();
      form.append("folder_path", folderToDelete.path);
      const response = await fetch("/api/v1/files/folder/delete", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        },
        body: form,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error("Folder delete failed");
      }
      enqueueSnackbar(
        `Removed ${body.deleted_count} document(s) from “${folderToDelete.name}”.` +
          (body.failed_count
            ? ` ${body.failed_count} could not be removed.`
            : ""),
        {
          variant: body.failed_count ? "warning" : "success",
          autoHideDuration: 7000,
        },
      );
      // If we deleted the current folder (or an ancestor), step up
      if (
        currentPath.join("/") === folderToDelete.path ||
        currentPath.join("/").startsWith(`${folderToDelete.path}/`)
      ) {
        const parts = folderToDelete.path.split("/").filter(Boolean);
        setCurrentPath(parts.slice(0, -1));
      }
      setFolderToDelete(null);
      onCorpusChanged();
    } catch {
      enqueueSnackbar("Could not remove the folder. Please try again.", {
        variant: "error",
      });
    } finally {
      setDeletingFolder(false);
    }
  };

  return (
    <Box>
      {path.length > 0 && (
        <Breadcrumbs
          aria-label="Folder path"
          separator={<NavigateNext sx={{ fontSize: 18 }} />}
          sx={{
            fontSize: 14,
            mb: 1.5,
            overflowWrap: "anywhere",
            "& .MuiBreadcrumbs-li": { maxWidth: "100%" },
            "& .MuiLink-root": {
              fontWeight: 550,
              py: 0.5,
              verticalAlign: "middle",
            },
          }}
        >
          <Link
            component="button"
            underline="hover"
            onClick={() => setCurrentPath([])}
          >
            All documents
          </Link>
          {path.map((part, index) =>
            index === path.length - 1 ? (
              <Typography
                key={index}
                aria-current="page"
                color="text.primary"
                sx={{ fontSize: 14, fontWeight: 600 }}
              >
                {part}
                <Typography
                  component="span"
                  variant="body2"
                  color="text.secondary"
                  sx={{ ml: 1 }}
                >
                  {currentFolder.fileCount}{" "}
                  {currentFolder.fileCount === 1 ? "file" : "files"}
                </Typography>
              </Typography>
            ) : (
              <Link
                key={index}
                component="button"
                underline="hover"
                onClick={() => setCurrentPath(path.slice(0, index + 1))}
              >
                {part}
              </Link>
            ),
          )}
        </Breadcrumbs>
      )}

      {folders.length > 0 && (
        <Box
          component="ul"
          aria-label="Folders"
          sx={{
            display: "grid",
            gap: 1.5,
            p: 0,
            m: 0,
            mb: 2,
            listStyle: "none",
            gridTemplateColumns:
              "repeat(auto-fill, minmax(min(100%, 244px), 1fr))",
          }}
        >
          {folders.map((folder) => (
            <Paper
              key={folder.path}
              component="li"
              variant="outlined"
              sx={{
                display: "flex",
                alignItems: "center",
                borderRadius: 2,
                pr: 0.75,
                minWidth: 0,
              }}
            >
              <ButtonBase
                aria-label={`Open folder ${folder.name}`}
                onClick={() => setCurrentPath([...path, folder.name])}
                sx={{
                  minWidth: 0,
                  flex: 1,
                  p: 1.5,
                  gap: 1.5,
                  textAlign: "left",
                  borderRadius: 2,
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <Folder color="primary" sx={{ fontSize: 22 }} />
                <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    component="span"
                    noWrap
                    title={folder.name}
                    sx={{ display: "block", fontSize: 14, fontWeight: 600 }}
                  >
                    {folder.name}
                  </Typography>
                  <Typography
                    component="span"
                    variant="body2"
                    color="text.secondary"
                  >
                    {folder.fileCount}{" "}
                    {folder.fileCount === 1 ? "file" : "files"} ·{" "}
                    {formatFileSize(folder.totalSize)}
                  </Typography>
                </Box>
              </ButtonBase>
              {admin && (
                <Tooltip
                  describeChild
                  title="Remove folder from inDoc (keeps original files)"
                >
                  <IconButton
                    aria-label={`Remove ${folder.name} from inDoc`}
                    onClick={() => setFolderToDelete(folder)}
                    sx={{
                      color: "text.secondary",
                      "&:hover": { color: "error.main" },
                    }}
                  >
                    <DeleteSweepOutlined fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
            </Paper>
          ))}
        </Box>
      )}

      {files.length > 0 && (
        <DocumentRows documents={files} onOpen={setSelectedDocument} />
      )}

      <WorkspaceDocumentDrawer
        document={selectedDocument}
        onClose={() => setSelectedDocument(null)}
        onEdited={onCorpusChanged}
        allowDelete
      />

      <Dialog
        open={admin && Boolean(folderToDelete)}
        onClose={() => !deletingFolder && setFolderToDelete(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2, overflowWrap: "anywhere" } }}
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          Remove folder from inDoc?
        </DialogTitle>
        <DialogContent>
          <DialogContentText component="div">
            Remove <strong>{folderToDelete?.path}</strong> and all its documents
            from inDoc? This includes subfolders and files hidden by your
            filters.
            <Box
              sx={{
                mt: 2,
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
                border: 1,
                borderColor: "divider",
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 650 }}>
                Your original files on disk are not deleted.
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.5 }}
              >
                You can upload the folder again later.
              </Typography>
            </Box>
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => setFolderToDelete(null)}
            disabled={deletingFolder}
          >
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={handleDeleteFolder}
            disabled={deletingFolder}
            startIcon={
              deletingFolder ? (
                <CircularProgress size={16} color="inherit" />
              ) : (
                <DeleteOutline />
              )
            }
          >
            {deletingFolder ? "Removing…" : "Remove from inDoc"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default DocumentFolderView;
