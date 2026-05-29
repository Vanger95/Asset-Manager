import {
  useState,
  useEffect,
  useRef,
  FormEvent,
  KeyboardEvent,
} from "react";
import {
  Send,
  FileText,
  Bot,
  User as UserIcon,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  Sparkles,
  X,
  Info,
} from "lucide-react";
import { documentsApi, chatApi, Document, Source } from "../api/client";
import {
  cn,
  formatRelative,
  statusColor,
  confidenceLabel,
  confidenceColor,
} from "../lib/utils";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  confidence?: number;
  createdAt: Date;
  streaming?: boolean;
  error?: string;
}

function TypingIndicator() {
  return (
    <div className="flex items-end gap-3">
      <div className="w-7 h-7 rounded-full bg-brand-600/20 flex items-center justify-center shrink-0 border border-brand-600/30">
        <Bot className="w-3.5 h-3.5 text-brand-400" />
      </div>
      <div className="card px-4 py-3 flex items-center gap-1.5">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </div>
    </div>
  );
}

function SourceCard({ source }: { source: Source }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-gray-800/60 border border-gray-700/60 rounded-lg overflow-hidden text-xs">
      <button
        onClick={() => setExpanded((e) => !e)}
        className="flex items-center justify-between w-full px-3 py-2 hover:bg-gray-700/40 transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-3 h-3 text-gray-500 shrink-0" />
          <span className="text-gray-300 truncate font-medium">
            {source.document_name}
          </span>
          {source.page_number !== null && (
            <span className="text-gray-600 shrink-0">p.{source.page_number}</span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-2">
          <span
            className={cn(
              "font-semibold tabular-nums",
              confidenceColor(source.relevance_score)
            )}
          >
            {(source.relevance_score * 100).toFixed(0)}%
          </span>
          {expanded ? (
            <ChevronUp className="w-3 h-3 text-gray-600" />
          ) : (
            <ChevronDown className="w-3 h-3 text-gray-600" />
          )}
        </div>
      </button>
      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-gray-700/40">
          <p className="text-gray-400 leading-relaxed">{source.chunk_text}</p>
        </div>
      )}
    </div>
  );
}

function MessageBubble({ msg }: { msg: Message }) {
  const isUser = msg.role === "user";
  const [showSources, setShowSources] = useState(false);

  return (
    <div
      className={cn(
        "flex gap-3 animate-slide-up",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      {/* Avatar */}
      <div
        className={cn(
          "w-7 h-7 rounded-full flex items-center justify-center shrink-0 self-end",
          isUser
            ? "bg-gray-700 border border-gray-600"
            : "bg-brand-600/20 border border-brand-600/30"
        )}
      >
        {isUser ? (
          <UserIcon className="w-3.5 h-3.5 text-gray-300" />
        ) : (
          <Bot className="w-3.5 h-3.5 text-brand-400" />
        )}
      </div>

      {/* Content */}
      <div className={cn("max-w-[75%] flex flex-col gap-2", isUser && "items-end")}>
        {/* Bubble */}
        <div
          className={cn(
            "rounded-2xl px-4 py-3 text-sm leading-relaxed",
            isUser
              ? "bg-brand-600 text-white rounded-br-md"
              : "bg-gray-800 text-gray-200 border border-gray-700/60 rounded-bl-md"
          )}
        >
          {msg.error ? (
            <span className="flex items-center gap-2 text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {msg.error}
            </span>
          ) : (
            <span className="whitespace-pre-wrap">
              {msg.content}
              {msg.streaming && (
                <span className="inline-block w-1.5 h-4 bg-brand-400 rounded-sm ml-0.5 animate-pulse align-middle" />
              )}
            </span>
          )}
        </div>

        {/* Meta row */}
        <div
          className={cn(
            "flex items-center gap-3 text-xs text-gray-600 px-1",
            isUser && "flex-row-reverse"
          )}
        >
          <span>{formatRelative(msg.createdAt.toISOString())}</span>

          {!isUser && msg.confidence !== undefined && (
            <span className={cn("font-medium", confidenceColor(msg.confidence))}>
              {confidenceLabel(msg.confidence)} confidence
            </span>
          )}

          {!isUser && msg.sources && msg.sources.length > 0 && (
            <button
              onClick={() => setShowSources((s) => !s)}
              className="flex items-center gap-1 text-gray-500 hover:text-gray-300 transition-colors"
            >
              <Info className="w-3 h-3" />
              {msg.sources.length} source{msg.sources.length !== 1 ? "s" : ""}
            </button>
          )}
        </div>

        {/* Source cards */}
        {showSources && msg.sources && msg.sources.length > 0 && (
          <div className="w-full space-y-1.5 animate-slide-up">
            {msg.sources.map((src, i) => (
              <SourceCard key={`${src.document_id}-${src.chunk_index}`} source={src} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Chat() {
  const [docs, setDocs]           = useState<Document[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDocPicker, setShowDocPicker] = useState(false);
  const [messages, setMessages]   = useState<Message[]>([]);
  const [input, setInput]         = useState("");
  const [streaming, setStreaming] = useState(false);
  const [topK, setTopK]           = useState(5);

  const bottomRef   = useRef<HTMLDivElement>(null);
  const inputRef    = useRef<HTMLTextAreaElement>(null);
  const abortRef    = useRef<AbortController | null>(null);

  // Load documents
  useEffect(() => {
    documentsApi
      .list()
      .then((list) => {
        const indexed = list.filter((d) => d.status === "indexed");
        setDocs(indexed);
        if (indexed.length > 0) {
          setSelectedIds(new Set(indexed.map((d) => d.id)));
        }
      })
      .catch(() => {});
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function toggleDoc(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function selectAll() {
    setSelectedIds(new Set(docs.map((d) => d.id)));
  }

  function clearAll() {
    setSelectedIds(new Set());
  }

  async function sendMessage() {
    const question = input.trim();
    if (!question || streaming) return;

    setInput("");

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: question,
      createdAt: new Date(),
    };

    const assistantId = crypto.randomUUID();
    const assistantMsg: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: new Date(),
      streaming: true,
    };

    setMessages((m) => [...m, userMsg, assistantMsg]);
    setStreaming(true);

    abortRef.current = new AbortController();

    try {
      const res = await fetch(chatApi.streamUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abortRef.current.signal,
        body: JSON.stringify({
          question,
          document_ids: Array.from(selectedIds),
          top_k: topK,
        }),
      });

      if (!res.ok) {
        throw new Error(`Server error ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";
      let finalSources: Source[] = [];
      let finalConfidence = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          try {
            const payload = JSON.parse(raw);

            if (payload.done) {
              finalSources   = payload.sources ?? [];
              finalConfidence = payload.confidence ?? 0;
            } else if (payload.content) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: m.content + payload.content }
                    : m
                )
              );
            }
          } catch {
            // malformed chunk — skip
          }
        }
      }

      // Finalize message
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                streaming: false,
                sources: finalSources,
                confidence: finalConfidence,
              }
            : m
        )
      );

      // Persist to local history for Analytics
      const historyEntry = {
        id: assistantId,
        question,
        confidence: finalConfidence,
        source_count: finalSources.length,
        created_at: new Date().toISOString(),
      };
      try {
        const stored = localStorage.getItem("chat_history");
        const history = stored ? JSON.parse(stored) : [];
        history.push(historyEntry);
        localStorage.setItem("chat_history", JSON.stringify(history.slice(-200)));
      } catch {/* storage full or unavailable */}

    } catch (err: unknown) {
      if ((err as Error).name === "AbortError") return;
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, streaming: false, error: msg, content: "" }
            : m
        )
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
      inputRef.current?.focus();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  function clearChat() {
    if (streaming) stopStreaming();
    setMessages([]);
  }

  const indexedCount = docs.length;

  return (
    <div className="flex flex-col h-[calc(100vh-4rem-4rem)] max-h-[820px]">
      {/* Header bar */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div>
          <h2 className="page-title">AI Chat</h2>
          <p className="page-subtitle">Ask questions across your indexed documents</p>
        </div>
        {messages.length > 0 && (
          <button onClick={clearChat} className="btn-ghost text-xs">
            Clear chat
          </button>
        )}
      </div>

      {/* Document selector strip */}
      <div className="card px-4 py-3 mb-4 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-xs font-medium text-gray-400">
              {selectedIds.size}/{indexedCount} docs
            </span>
          </div>

          {/* Quick toggles */}
          <div className="flex items-center gap-1.5 flex-1 flex-wrap">
            {docs.slice(0, 5).map((doc) => (
              <button
                key={doc.id}
                onClick={() => toggleDoc(doc.id)}
                className={cn(
                  "text-xs px-2.5 py-1 rounded-md border transition-all duration-150 truncate max-w-[160px]",
                  selectedIds.has(doc.id)
                    ? "bg-brand-600/15 border-brand-600/30 text-brand-300"
                    : "bg-gray-800/60 border-gray-700 text-gray-500 hover:text-gray-300"
                )}
                title={doc.name}
              >
                {doc.name.length > 20 ? doc.name.slice(0, 18) + "…" : doc.name}
              </button>
            ))}
            {docs.length > 5 && (
              <button
                onClick={() => setShowDocPicker((v) => !v)}
                className="text-xs px-2.5 py-1 rounded-md border border-gray-700 text-gray-500 hover:text-gray-300 transition-colors"
              >
                +{docs.length - 5} more
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <button onClick={selectAll} className="text-xs text-gray-600 hover:text-gray-400 transition-colors">All</button>
            <span className="text-gray-700">·</span>
            <button onClick={clearAll} className="text-xs text-gray-600 hover:text-gray-400 transition-colors">None</button>
          </div>
        </div>

        {/* Extended doc picker */}
        {showDocPicker && docs.length > 5 && (
          <div className="mt-3 pt-3 border-t border-gray-800/60 flex flex-wrap gap-1.5 animate-slide-up">
            {docs.map((doc) => (
              <button
                key={doc.id}
                onClick={() => toggleDoc(doc.id)}
                className={cn(
                  "text-xs px-2.5 py-1 rounded-md border transition-all",
                  selectedIds.has(doc.id)
                    ? "bg-brand-600/15 border-brand-600/30 text-brand-300"
                    : "bg-gray-800/60 border-gray-700 text-gray-500 hover:text-gray-300"
                )}
              >
                {doc.name.length > 25 ? doc.name.slice(0, 23) + "…" : doc.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto space-y-5 pr-1 pb-2">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center gap-4 py-8">
            <div className="w-14 h-14 rounded-2xl bg-brand-600/10 border border-brand-600/20 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-brand-400" />
            </div>
            <div>
              <p className="text-base font-semibold text-gray-300">Ask anything</p>
              <p className="text-sm text-gray-600 mt-1 max-w-xs text-balance">
                Your questions are answered using the documents you've selected above.
              </p>
            </div>
            {indexedCount === 0 && (
              <div className="flex items-center gap-2 bg-amber-600/10 border border-amber-600/20 rounded-lg px-4 py-2.5 text-xs text-amber-400">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                No indexed documents. Upload files first.
              </div>
            )}
            {/* Suggested prompts */}
            {indexedCount > 0 && (
              <div className="flex flex-col gap-2 w-full max-w-sm mt-2">
                {[
                  "Summarize the key points in this document.",
                  "What are the main conclusions or findings?",
                  "List any action items or next steps mentioned.",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => setInput(prompt)}
                    className="text-xs text-left px-4 py-2.5 rounded-lg bg-gray-800/50 border border-gray-700/60 text-gray-400 hover:text-gray-200 hover:border-gray-600 hover:bg-gray-800 transition-all"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {messages.map((msg) =>
              msg.streaming && msg.content === "" && !msg.error ? (
                <TypingIndicator key={msg.id} />
              ) : (
                <MessageBubble key={msg.id} msg={msg} />
              )
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="shrink-0 mt-4">
        <div className="card p-3 flex items-end gap-3 focus-within:border-brand-600/40 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px";
            }}
            onKeyDown={onKeyDown}
            placeholder={
              indexedCount === 0
                ? "Upload & index documents to start chatting…"
                : "Ask a question… (Enter to send, Shift+Enter for newline)"
            }
            disabled={streaming || indexedCount === 0}
            rows={1}
            className="flex-1 bg-transparent text-sm text-gray-200 placeholder-gray-600 resize-none focus:outline-none py-1 leading-relaxed min-h-[28px] max-h-[140px] scrollbar-none disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ height: "28px" }}
          />

          {streaming ? (
            <button
              onClick={stopStreaming}
              className="btn-secondary py-2 px-3 shrink-0"
              title="Stop generating"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={sendMessage}
              disabled={!input.trim() || indexedCount === 0}
              className="btn-primary py-2 px-3 shrink-0"
              aria-label="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between mt-2 px-1">
          <p className="text-xs text-gray-700">
            Shift+Enter for newline · Enter to send
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-700">Top-K:</span>
            <input
              type="range"
              min={1}
              max={15}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-16 h-1 accent-brand-500"
            />
            <span className="text-xs text-gray-600 w-3 tabular-nums">{topK}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
