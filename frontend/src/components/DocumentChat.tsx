import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  IconButton,
  List,
  ListItem,
  Paper,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Download as DownloadIcon,
  PictureAsPdf as PdfIcon,
  Send as SendIcon,
} from "@mui/icons-material";
import { format } from "date-fns";
import { jsPDF } from "jspdf";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useWebSocket } from "../hooks/useWebSocket";
import { fetchWithTimeout } from "../services/http";
import ChatLoadingAnimation from "./ChatLoadingAnimation";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  sourceCount?: number;
  scope?: "all_accessible" | "selected";
}

interface Source {
  id?: string;
  document_id?: string;
  document_uuid?: string;
}

interface MessageMetadata {
  scope?: Message["scope"];
  sources?: Source[];
}

interface ChatMessage extends Message {
  message_metadata?: MessageMetadata;
  metadata?: MessageMetadata;
}

interface DocumentChatProps {
  documentIds?: string[];
  conversationId?: string;
  onNewConversation?: (conversationId: string) => void;
  /** Optional banner above the thread (e.g. Research Desk brief context). */
  contextBanner?: string;
  /** Prefill the composer once when the panel opens. */
  initialDraft?: string;
  /** Composer text saved with the research session. Used as the initial value. */
  restoredDraft?: string;
  onDraftChange?: (value: string) => void;
}

const answerUnavailable = "We couldn’t get an answer. Please try again.";

function readMessage(raw: ChatMessage, citations: Source[] = []): Message {
  const { id, role, content, created_at } = raw;
  if (
    (role !== "user" && role !== "assistant") ||
    typeof content !== "string" ||
    !content.trim() ||
    !Number.isFinite(Date.parse(created_at))
  ) {
    throw new Error("Invalid chat message");
  }
  if (role === "user") return { id, role, content, created_at };

  // The backend also persists its availability notices as assistant messages.
  if (
    content.startsWith(
      "I apologize, but the AI service is temporarily unavailable.",
    ) ||
    content.startsWith("I encountered an error while generating a response.")
  ) {
    return { id, role, content: answerUnavailable, created_at };
  }

  // HTTP and history use the schema alias; socket replies use metadata.
  const metadata = raw.message_metadata ?? raw.metadata;
  const sources = metadata?.sources?.length ? metadata.sources : citations;
  const sourceIds = sources.map((source) =>
    (source.id || source.document_uuid || source.document_id)?.toLowerCase(),
  );
  // Keep Markdown link destinations intact; only relabel visible references.
  const answer = content.replace(
    /\]\(\s*[^)\s]+|(?:document[_ ]?id\s*[:=]\s*)?\b([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\b/gi,
    (match, value?: string) => {
      if (!value) return match;
      const index = sourceIds.indexOf(value.toLowerCase());
      return index < 0 ? "Reference" : `Source ${index + 1}`;
    },
  );
  return {
    id,
    role,
    content: answer,
    created_at,
    sourceCount: sources.length,
    scope: metadata?.scope,
  };
}

export const DocumentChat: React.FC<DocumentChatProps> = ({
  documentIds,
  conversationId: initialConversationId,
  onNewConversation,
  contextBanner,
  initialDraft,
  restoredDraft,
  onDraftChange,
}) => {
  const theme = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState(
    () => restoredDraft || initialDraft || "",
  );
  const draftAppliedRef = useRef<string>();
  const restoredDraftRef = useRef(Boolean(restoredDraft));
  const [conversationId, setConversationId] = useState(initialConversationId);
  const createdConversation = useRef<string>();
  const [waiting, setWaiting] = useState<"history" | "answer" | null>(
    initialConversationId ? "history" : null,
  );
  const pendingReply = useRef<{ socket: boolean } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastAssistantRef = useRef<HTMLDivElement>(null);
  const { sendMessage, lastMessage, readyState } = useWebSocket(
    conversationId ? `/api/v1/chat/ws/chat/${conversationId}` : null,
  );

  useEffect(() => {
    onDraftChange?.(inputMessage);
  }, [inputMessage, onDraftChange]);

  useEffect(() => {
    if (!initialDraft || draftAppliedRef.current === initialDraft) return;
    draftAppliedRef.current = initialDraft;
    if (restoredDraftRef.current) {
      restoredDraftRef.current = false;
      return;
    }
    setInputMessage(initialDraft);
  }, [initialDraft]);

  useEffect(() => {
    let active = true;
    const loadHistory = async (id: string) => {
      try {
        const response = await fetchWithTimeout(
          `/api/v1/chat/conversations/${id}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`,
            },
            timeoutMs: 8000,
          },
        );
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (active) {
          setMessages(
            data.messages.map((item: ChatMessage) => readMessage(item)),
          );
        }
      } catch {
        if (active) {
          setErrorMessage(
            "We couldn’t load this conversation. Please reopen it.",
          );
        }
      } finally {
        if (active) setWaiting(null);
      }
    };

    // The first reply already contains the new conversation. Don't replace it
    // with a second history request when Research Desk adopts its ID.
    if (
      !initialConversationId ||
      initialConversationId !== createdConversation.current
    ) {
      setConversationId(initialConversationId);
      setMessages([]);
      setErrorMessage(null);
      setWaiting(initialConversationId ? "history" : null);
      if (initialConversationId) void loadHistory(initialConversationId);
    }
    createdConversation.current = undefined;
    return () => {
      active = false;
      pendingReply.current = null;
    };
  }, [initialConversationId]);

  useEffect(() => {
    if (!lastMessage || !pendingReply.current?.socket) return;
    try {
      const data = JSON.parse(lastMessage.data);
      if (data.conversation_id && data.conversation_id !== conversationId)
        return;
      if (data.type === "error") throw new Error();
      if (data.type !== "message") return;
      const answer = readMessage(data.message);
      setMessages((prev) => [...prev, answer]);
    } catch {
      setErrorMessage(answerUnavailable);
    }
    pendingReply.current = null;
    setWaiting(null);
  }, [conversationId, lastMessage]);

  useEffect(() => {
    if (readyState === WebSocket.CLOSED && pendingReply.current?.socket) {
      pendingReply.current = null;
      setWaiting(null);
      setErrorMessage(answerUnavailable);
    }
  }, [readyState]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  const handleSendMessage = async () => {
    if (waiting || pendingReply.current || !inputMessage.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: inputMessage,
      created_at: new Date().toISOString(),
    };
    const request = {
      socket: Boolean(conversationId && readyState === WebSocket.OPEN),
    };
    pendingReply.current = request;
    setMessages((prev) => [...prev, userMessage]);
    setInputMessage("");
    setWaiting("answer");
    setErrorMessage(null);

    const context = {
      document_ids: documentIds?.length ? documentIds : null,
      context_data: {
        selected_documents_count: documentIds?.length || 0,
        scope: documentIds?.length ? "selected" : "all_accessible",
        conversation_context: {
          message_count: messages.length,
          last_message_type: messages[messages.length - 1]?.role || "none",
        },
      },
    };
    try {
      if (request.socket) {
        sendMessage(
          JSON.stringify({
            type: "message",
            content: inputMessage,
            ...context,
          }),
        );
        return;
      }
      const response = await fetchWithTimeout("/api/v1/chat/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          message: inputMessage,
          conversation_id: conversationId,
          stream: false,
          ...context,
        }),
        timeoutMs: 60000,
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (pendingReply.current !== request) return;
      const answer = readMessage(data.response, data.sources);
      setMessages((prev) => [...prev, answer]);
      if (!conversationId && data.conversation_id) {
        createdConversation.current = data.conversation_id;
        setConversationId(data.conversation_id);
        onNewConversation?.(data.conversation_id);
      }
    } catch {
      if (pendingReply.current !== request) return;
      setErrorMessage(answerUnavailable);
    }
    pendingReply.current = null;
    setWaiting(null);
  };

  const lastAssistant = messages
    .slice()
    .reverse()
    .find((item) => item.role === "assistant");
  const downloadLastAssistantAsMarkdown = () => {
    if (!lastAssistant) return;
    const blob = new Blob([lastAssistant.content], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-response-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadLastAssistantAsPdf = async () => {
    if (!lastAssistantRef.current) return;
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    await pdf.html(lastAssistantRef.current, {
      margin: 40,
      autoPaging: "text",
      html2canvas: {
        scale: 2,
        useCORS: true,
        backgroundColor: theme.palette.background.paper,
      },
      callback: (doc) => doc.save(`chat-response-${Date.now()}.pdf`),
    });
  };

  return (
    <Paper
      elevation={0}
      sx={{
        height: "100%",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 2,
        bgcolor: "background.paper",
      }}
    >
      <Box
        sx={{
          p: 1.5,
          borderBottom: 1,
          borderColor: "divider",
          overflowWrap: "anywhere",
        }}
      >
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {documentIds?.length
            ? `${documentIds.length} document${documentIds.length === 1 ? "" : "s"} in scope`
            : lastAssistant?.scope === "selected"
              ? "Selected documents"
              : "All accessible documents"}
        </Typography>
        {contextBanner && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {contextBanner}
          </Typography>
        )}
      </Box>

      <Box
        sx={{ flex: 1, minHeight: 0, overflow: "auto", px: { xs: 1.5, sm: 2 } }}
      >
        <List aria-label="Conversation" aria-busy={Boolean(waiting)}>
          {messages.map((message) => (
            <ListItem
              key={message.id}
              disableGutters
              sx={{
                display: "block",
                overflowWrap: "anywhere",
                bgcolor:
                  message.role === "user" ? "action.hover" : "transparent",
                borderRadius: 1.5,
                px: { xs: 1, sm: 1.5 },
                py: 1.25,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {message.role === "user" ? "You" : "Research Desk"}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {format(new Date(message.created_at), "MMM dd, yyyy HH:mm")}
                </Typography>
              </Box>
              <Box
                ref={message === lastAssistant ? lastAssistantRef : undefined}
                sx={{
                  typography: "body1",
                  color: "text.primary",
                  overflowX: "auto",
                  "& a": { color: "primary.main" },
                  "& img": { maxWidth: "100%" },
                  "& p, & ul, & ol": { my: 0.75 },
                  "& h1, & h2, & h3": { mt: 1.5, mb: 0.75, lineHeight: 1.4 },
                  "& h1": { typography: "h3" },
                  "& h2": { typography: "h4" },
                  "& h3": { typography: "h5" },
                  "& ul, & ol": { pl: 2.5 },
                  "& li": { mb: 0.5 },
                  "& table": {
                    width: "100%",
                    borderCollapse: "collapse",
                    my: 1,
                  },
                  "& th, & td": {
                    border: 1,
                    borderColor: "divider",
                    p: 1,
                    verticalAlign: "top",
                    typography: "body2",
                  },
                  "& pre": {
                    p: 1.5,
                    overflowX: "auto",
                    bgcolor: "background.default",
                    borderRadius: 1,
                    border: 1,
                    borderColor: "divider",
                  },
                  "& code": { fontSize: "0.9em" },
                }}
              >
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {message.content}
                </ReactMarkdown>
              </Box>
              {Boolean(message.sourceCount) && (
                <Typography variant="caption" color="text.secondary">
                  {message.sourceCount}{" "}
                  {message.sourceCount === 1 ? "source" : "sources"}
                </Typography>
              )}
            </ListItem>
          ))}
        </List>
        <div ref={messagesEndRef} />
      </Box>

      {waiting && (
        <ChatLoadingAnimation
          label={
            waiting === "history"
              ? "Loading conversation"
              : "Waiting for an answer"
          }
        />
      )}
      <Box sx={{ flexShrink: 0, p: 1.5, borderTop: 1, borderColor: "divider" }}>
        {errorMessage && (
          <Typography role="alert" variant="body2" color="error" sx={{ mb: 1 }}>
            {errorMessage}
          </Typography>
        )}
        <TextField
          fullWidth
          multiline
          maxRows={4}
          variant="outlined"
          size="small"
          placeholder="Ask a follow-up question…"
          inputProps={{ "aria-label": "Follow-up question" }}
          value={inputMessage}
          onChange={(event) => setInputMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void handleSendMessage();
            } else if (event.key === "Escape") {
              (event.target as HTMLTextAreaElement).blur();
            }
          }}
          disabled={Boolean(waiting)}
        />
        <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 0.5 }}>
          {lastAssistant && (
            <>
              <Tooltip title="Download last answer as Markdown">
                <IconButton
                  aria-label="Download last answer as Markdown"
                  onClick={downloadLastAssistantAsMarkdown}
                >
                  <DownloadIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Download last answer as PDF">
                <IconButton
                  aria-label="Download last answer as PDF"
                  onClick={downloadLastAssistantAsPdf}
                >
                  <PdfIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
          <Tooltip title="Send message (Enter)">
            <Box component="span" sx={{ ml: "auto" }}>
              <IconButton
                aria-label="Send message"
                onClick={handleSendMessage}
                disabled={Boolean(waiting) || !inputMessage.trim()}
                sx={{
                  bgcolor: "primary.main",
                  color: "primary.contrastText",
                  "&:hover": { bgcolor: "primary.dark" },
                  "&.Mui-disabled": { bgcolor: "action.disabledBackground" },
                }}
              >
                <SendIcon fontSize="small" />
              </IconButton>
            </Box>
          </Tooltip>
        </Box>
      </Box>
    </Paper>
  );
};
