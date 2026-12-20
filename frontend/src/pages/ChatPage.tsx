import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Drawer,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  Close as CloseIcon,
  History as HistoryIcon,
  LibraryBooksOutlined as LibraryIcon,
} from "@mui/icons-material";

import { useSnackbar } from "notistack";
import { DocumentChat } from "../components/DocumentChat";
import ChatHistory from "../components/ChatHistory";
import {
  WorkspaceDocumentDrawer,
  type DocumentFile as DeskDocument,
} from "../components/DocumentsList";
import ResearchSources, {
  availableSources,
  sourceQuery,
} from "../components/agent/ResearchSources";
import AgentModePanel, {
  type AgentRunRecord,
} from "../components/agent/AgentModePanel";
import { AGENT_HELP } from "../components/agent/agentHelp";
import { numberedBrief } from "../components/agent/briefAnswer";
import { useAppSelector } from "../hooks/redux";
import { useResearchDesk } from "../hooks/useAgentStream";

import {
  acknowledgeBriefNotice,
  getResearchDeskState,
  setConversationId,
  setCorpus,
  setFollowUpBrief,
  setFollowUpDraft,
  setFollowUpOpen,
} from "../research/researchDeskSession";
import {
  useBulkDeleteDocumentsMutation,
  useGetDocumentsQuery,
} from "../store/api";

const ChatPage: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar();
  const desk = useResearchDesk();
  const selectedDocuments = desk.documentIds;
  const selectedConversationId = desk.conversationId ?? undefined;
  const { followUpOpen, followUpBrief } = desk;
  const [historyOpen, setHistoryOpen] = useState(false);
  const [details, setDetails] = useState<DeskDocument | null>(null);
  const [refineOpen, setRefineOpen] = useState(false);
  const [draftSelection, setDraftSelection] = useState<string[]>([]);
  const admin = useAppSelector((state) => state.auth.user?.role === "Admin");
  const [deleteTargets, setDeleteTargets] = useState<DeskDocument[]>([]);
  const [bulkDelete, { isLoading: deleting }] =
    useBulkDeleteDocumentsMutation();
  const requestDelete = admin ? setDeleteTargets : undefined;
  const smallDialog = useMediaQuery("(max-width: 599px), (max-height: 520px)");
  const { currentData, isLoading, refetch } = useGetDocumentsQuery(sourceQuery);
  const availableDocuments = useMemo(
    () => availableSources(currentData),
    [currentData],
  );
  const sourceNames = useMemo(
    () =>
      new Map(
        availableDocuments.map((doc) => [
          doc.uuid.toLowerCase(),
          doc.title || doc.filename,
        ]),
      ),
    [availableDocuments],
  );
  const allIndexedIds = useMemo(
    () => availableDocuments.map((d) => d.uuid),
    [availableDocuments],
  );

  useEffect(() => {
    const notice = desk.pendingBriefNotice;
    if (notice && acknowledgeBriefNotice(notice.id)) {
      enqueueSnackbar("Brief ready", { variant: "success" });
    }
  }, [desk.pendingBriefNotice, enqueueSnackbar]);

  useEffect(() => {
    if (desk.scopeMode !== "all" || refineOpen) return;
    if (!currentData) return;
    if (
      desk.stream.status === "running" ||
      desk.stream.status === "connecting"
    ) {
      return;
    }
    setCorpus(allIndexedIds, "all");
  }, [
    allIndexedIds,
    desk.scopeMode,
    desk.stream.status,
    currentData,
    refineOpen,
  ]);

  const openRefine = () => {
    setDraftSelection(selectedDocuments);
    setRefineOpen(true);
  };

  const selectSources = (ids: string[]) => {
    const all =
      ids.length > 0 &&
      ids.length === allIndexedIds.length &&
      allIndexedIds.every((id) => ids.includes(id));
    setCorpus(ids, all ? "all" : "custom");
  };

  const applyRefine = () => {
    selectSources(draftSelection);
    setRefineOpen(false);
  };

  const deleteSelected = async () => {
    if (!admin || deleting || !deleteTargets.length) return;
    try {
      const { deleted } = await bulkDelete(
        deleteTargets.map((doc) => doc.uuid),
      ).unwrap();
      if (!deleted.length) {
        enqueueSnackbar("Could not delete the selected documents.", {
          variant: "error",
        });
        return;
      }
      const removed = new Set(deleted);
      const remaining = (ids: string[]) => ids.filter((id) => !removed.has(id));
      // Cancelling the scope editor must not restore a deleted document or
      // apply unrelated edits to the active research selection.
      const { documentIds, scopeMode } = getResearchDeskState();
      setCorpus(remaining(documentIds), scopeMode);
      setDraftSelection(remaining);

      const failed = deleteTargets.length - removed.size;
      const message = failed
        ? `Deleted ${removed.size} of ${deleteTargets.length} documents. ${failed} failed.`
        : removed.size === 1
          ? "Document deleted"
          : `${removed.size} documents deleted`;
      enqueueSnackbar(message, { variant: failed ? "warning" : "success" });
    } catch {
      enqueueSnackbar(
        "Could not confirm deletion. Check the document list before retrying.",
        { variant: "error" },
      );
    } finally {
      setDeleteTargets([]);
    }
  };

  const openFollowUp = (run: AgentRunRecord) => {
    setFollowUpBrief(run);
    setConversationId(null);
    setFollowUpDraft("");
    setFollowUpOpen(true);
    setHistoryOpen(false);
  };

  const count = selectedDocuments.length;
  const scopeLabel = isLoading
    ? "Loading…"
    : !count
      ? "Choose documents"
      : `${count} document${count === 1 ? "" : "s"} selected`;

  return (
    <Box
      sx={{
        maxWidth: 1440,
        mx: "auto",
        // MainLayout already supplies the header offset and both vertical gutters.
        height: { xs: "calc(100vh - 96px)", md: "calc(100vh - 112px)" },
        "@supports (height: 100dvh)": {
          height: { xs: "calc(100dvh - 96px)", md: "calc(100dvh - 112px)" },
        },
        minWidth: 0,
        "@media (max-width: 359px)": { mx: -1.25 },
      }}
    >
      <AgentModePanel
        sourceNames={sourceNames}
        onAskFollowUp={openFollowUp}
        onOpenHistory={() => setHistoryOpen(true)}
        sourcePicker={
          <ResearchSources
            selection={selectedDocuments}
            onChange={selectSources}
            onDetails={setDetails}
            onDelete={requestDelete}
          />
        }
        scopeControls={
          <Tooltip title={AGENT_HELP.scope} describeChild disableInteractive>
            <Button
              startIcon={<LibraryIcon />}
              onClick={openRefine}
              aria-haspopup="dialog"
              sx={{ color: "text.primary" }}
            >
              {scopeLabel}
            </Button>
          </Tooltip>
        }
      />

      <Dialog
        open={refineOpen && !details}
        onClose={() => setRefineOpen(false)}
        fullWidth
        fullScreen={smallDialog}
        maxWidth="md"
        aria-labelledby="scope-title"
        PaperProps={{ sx: { borderRadius: smallDialog ? 0 : 2 } }}
      >
        <DialogTitle component="div" sx={{ px: 2.5 }}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
          >
            <Typography id="scope-title" variant="h3" component="h2">
              Choose documents
            </Typography>
            <IconButton
              onClick={() => setRefineOpen(false)}
              aria-label="Close scope"
            >
              <CloseIcon />
            </IconButton>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Select the documents to use as evidence for your brief.
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ px: 2.5, py: 2 }}>
          <ResearchSources
            selection={draftSelection}
            onChange={setDraftSelection}
            onDetails={setDetails}
            onDelete={requestDelete}
          />
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1.5, flexWrap: "wrap" }}>
          <Button onClick={() => setRefineOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={applyRefine}
            disabled={!draftSelection.length}
          >
            Use selected ({draftSelection.length})
          </Button>
        </DialogActions>
      </Dialog>

      {admin && deleteTargets.length > 0 && (
        <Dialog
          open
          onClose={deleting ? undefined : () => setDeleteTargets([])}
          maxWidth="sm"
          fullWidth
          aria-describedby="delete-sources-description"
        >
          <DialogTitle>
            Delete {deleteTargets.length}{" "}
            {deleteTargets.length === 1 ? "document" : "documents"}?
          </DialogTitle>
          <DialogContent>
            <DialogContentText id="delete-sources-description">
              This deletes the listed documents from inDoc for everyone, not
              just from this brief. This cannot be undone.
            </DialogContentText>
            <Box component="ul" sx={{ mb: 0, pl: 3, overflowWrap: "anywhere" }}>
              {deleteTargets.map((doc) => (
                <li key={doc.uuid}>
                  {doc.title && doc.title !== doc.filename
                    ? `${doc.title} (${doc.filename})`
                    : doc.filename}
                </li>
              ))}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button
              autoFocus
              disabled={deleting}
              onClick={() => setDeleteTargets([])}
            >
              Cancel
            </Button>
            <Button
              color="error"
              variant="contained"
              disabled={deleting}
              onClick={deleteSelected}
            >
              {deleting ? "Deleting…" : "Delete"}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Drawer
        anchor="right"
        open={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        PaperProps={{
          role: "dialog",
          "aria-label": "Ask follow-up",
          sx: { width: "min(100%, 520px)", overflowWrap: "anywhere" },
        }}
      >
        <Stack direction="row" alignItems="center" sx={{ px: 2, py: 1 }}>
          <Typography variant="h4" component="h2" sx={{ flex: 1 }}>
            Ask follow-up
          </Typography>
          <Tooltip title={AGENT_HELP.followUpHistory}>
            <IconButton
              aria-label="Follow-up history"
              onClick={() => setHistoryOpen(true)}
            >
              <HistoryIcon />
            </IconButton>
          </Tooltip>
          <IconButton
            aria-label="Close follow-up"
            onClick={() => setFollowUpOpen(false)}
          >
            <CloseIcon />
          </IconButton>
        </Stack>
        {followUpBrief && (
          <Box
            component="details"
            sx={{
              px: 2,
              pb: 1.5,
              flexShrink: 0,
              maxHeight: "30%",
              overflow: "auto",
              "& summary": {
                fontSize: 14,
                fontWeight: 600,
                color: "primary.main",
                cursor: "pointer",
              },
            }}
          >
            <summary>Brief context</summary>
            <Typography sx={{ mt: 1, fontWeight: 600 }}>
              {followUpBrief.goal}
            </Typography>
            <Typography sx={{ mt: 0.5, whiteSpace: "pre-wrap" }}>
              {numberedBrief(followUpBrief.answer).slice(0, 420)}
              {followUpBrief.answer.length > 420 ? "…" : ""}
            </Typography>
          </Box>
        )}
        <Box
          sx={{
            flex: 1,
            minHeight: 440,
            px: { xs: 1, sm: 2 },
            pb: 2,
            "& > .MuiPaper-root": {
              borderRadius: 2,
              backgroundImage: "none",
              boxShadow: "none",
              overflow: "auto",
              "& > :first-child": {
                backgroundImage: "none",
                maxHeight: "42%",
                overflow: "auto",
                flexShrink: 0,
              },
              "& .MuiFormControl-root": { maxWidth: "100%" },
              "& .MuiList-root": { minHeight: 100 },
            },
          }}
        >
          <DocumentChat
            documentIds={selectedDocuments}
            conversationId={selectedConversationId}
            onNewConversation={(id) => setConversationId(id)}
            restoredDraft={desk.followUpDraft}
            onDraftChange={setFollowUpDraft}
            contextBanner={followUpBrief ? followUpBrief.goal : undefined}
            initialDraft={
              followUpBrief
                ? `Regarding the research brief on “${followUpBrief.goal}”: `
                : undefined
            }
          />
        </Box>
      </Drawer>

      <Drawer
        anchor="right"
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        PaperProps={{
          role: "dialog",
          "aria-label": "Follow-up history",
          sx: { width: "min(100%, 480px)", p: 2 },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          mb={2}
        >
          <Typography variant="h4" component="h2">
            Follow-up history
          </Typography>
          <IconButton
            aria-label="Close history"
            onClick={() => setHistoryOpen(false)}
          >
            <CloseIcon />
          </IconButton>
        </Stack>
        <Box
          sx={{
            flex: 1,
            minHeight: 440,
            overflowWrap: "anywhere",
            "& .MuiToolbar-root": { flexWrap: "wrap" },
            "& .MuiListItemSecondaryAction-root .MuiIconButton-edgeEnd": {
              mr: 0,
            },
          }}
        >
          <ChatHistory
            onConversationSelect={(id: string) => {
              setConversationId(id);
              setFollowUpOpen(true);
              setHistoryOpen(false);
            }}
            selectedConversationId={selectedConversationId}
          />
        </Box>
      </Drawer>

      <WorkspaceDocumentDrawer
        document={details}
        onClose={() => setDetails(null)}
        onEdited={() => refetch()}
      />
    </Box>
  );
};

export default ChatPage;
