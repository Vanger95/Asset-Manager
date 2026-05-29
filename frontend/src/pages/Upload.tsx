import {
  useState,
  useEffect,
  useRef,
  DragEvent,
  ChangeEvent,
} from "react";
import {
  Upload as UploadIcon,
  FileText,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2,
  X,
  Plus,
} from "lucide-react";
import { documentsApi, Document } from "../api/client";
import { formatBytes, formatRelative, statusColor, fileTypeColor } from "../lib/utils";
import { cn } from "../lib/utils";

interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
  docId?: string;
}

const ACCEPTED = ".pdf,.csv,.txt,.docx,.xlsx";
const MAX_MB = 50;

export default function UploadPage() {
  const [docs, setDocs]           = useState<Document[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [queue, setQueue]         = useState<UploadItem[]>([]);
  const [dragging, setDragging]   = useState(false);
  const [polling, setPolling]     = useState(false);
  const inputRef                  = useRef<HTMLInputElement>(null);
  const pollRef                   = useRef<ReturnType<typeof setInterval> | null>(null);

  async function fetchDocs() {
    setLoadingDocs(true);
    try {
      const list = await documentsApi.list();
      setDocs(list.sort((a, b) => b.created_at.localeCompare(a.created_at)));
    } catch {
      /* ignore */
    } finally {
      setLoadingDocs(false);
    }
  }

  useEffect(() => {
    fetchDocs();
  }, []);

  // Poll processing docs every 3s
  useEffect(() => {
    const processing = docs.filter(
      (d) => d.status === "pending" || d.status === "processing"
    );
    if (processing.length > 0) {
      if (!pollRef.current) {
        pollRef.current = setInterval(() => {
          documentsApi.list().then((list) => {
            setDocs(list.sort((a, b) => b.created_at.localeCompare(a.created_at)));
          });
        }, 3000);
      }
    } else {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [docs]);

  function addFiles(files: FileList | null) {
    if (!files) return;
    const items: UploadItem[] = [];
    Array.from(files).forEach((f) => {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      const allowed = ["pdf", "csv", "txt", "docx", "xlsx"];
      if (!allowed.includes(ext)) return;
      if (f.size > MAX_MB * 1024 * 1024) return;
      items.push({
        id: crypto.randomUUID(),
        file: f,
        progress: 0,
        status: "queued",
      });
    });
    setQueue((q) => [...q, ...items]);
    items.forEach((item) => uploadFile(item));
  }

  async function uploadFile(item: UploadItem) {
    setQueue((q) =>
      q.map((i) => (i.id === item.id ? { ...i, status: "uploading", progress: 0 } : i))
    );
    try {
      const res = await documentsApi.upload(item.file, (pct) => {
        setQueue((q) =>
          q.map((i) => (i.id === item.id ? { ...i, progress: pct } : i))
        );
      });
      setQueue((q) =>
        q.map((i) =>
          i.id === item.id
            ? { ...i, status: "done", progress: 100, docId: res.document_id }
            : i
        )
      );
      fetchDocs();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Upload failed.";
      setQueue((q) =>
        q.map((i) => (i.id === item.id ? { ...i, status: "error", error: msg } : i))
      );
    }
  }

  function removeFromQueue(id: string) {
    setQueue((q) => q.filter((i) => i.id !== id));
  }

  async function deleteDoc(id: string) {
    try {
      await documentsApi.delete(id);
      setDocs((d) => d.filter((doc) => doc.id !== id));
    } catch {/* ignore */}
  }

  async function reindexDoc(id: string) {
    try {
      await documentsApi.reindex(id);
      fetchDocs();
    } catch {/* ignore */}
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(true);
  }

  function onDragLeave() {
    setDragging(false);
  }

  function onFileInput(e: ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files);
    e.target.value = "";
  }

  const StatusIcon = ({ status }: { status: Document["status"] }) => {
    if (status === "indexed")    return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    if (status === "failed")     return <AlertCircle className="w-4 h-4 text-red-400" />;
    if (status === "processing") return <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />;
    return <Clock className="w-4 h-4 text-amber-400" />;
  };

  return (
    <div>
      <div className="page-header">
        <h2 className="page-title">Documents</h2>
        <p className="page-subtitle">Upload files to index them for AI chat</p>
      </div>

      {/* Drop zone */}
      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all duration-200 mb-8",
          dragging
            ? "border-brand-500 bg-brand-600/5"
            : "border-gray-700 hover:border-gray-600 hover:bg-gray-800/30 bg-gray-900/30"
        )}
      >
        <div className={cn(
          "w-14 h-14 rounded-2xl flex items-center justify-center transition-colors",
          dragging ? "bg-brand-600/20" : "bg-gray-800"
        )}>
          <UploadIcon className={cn("w-6 h-6 transition-colors", dragging ? "text-brand-400" : "text-gray-500")} />
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-gray-200">
            {dragging ? "Drop files here" : "Drag & drop files here"}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            or{" "}
            <span className="text-brand-400 hover:text-brand-300 transition-colors">
              browse
            </span>
            {" "}— PDF, CSV, TXT, DOCX, XLSX (max {MAX_MB} MB)
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED}
          multiple
          className="hidden"
          onChange={onFileInput}
        />
      </div>

      {/* Upload queue */}
      {queue.length > 0 && (
        <div className="card p-5 mb-8 animate-slide-up">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-200">Upload Queue</h3>
            <button
              onClick={() => setQueue([])}
              className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
            >
              Clear all
            </button>
          </div>
          <div className="space-y-3">
            {queue.map((item) => (
              <div key={item.id} className="bg-gray-800/50 rounded-lg p-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-gray-700 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-gray-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm text-gray-200 truncate font-medium">{item.file.name}</p>
                      <div className="flex items-center gap-2 ml-2 shrink-0">
                        <span className="text-xs text-gray-500">{formatBytes(item.file.size)}</span>
                        {item.status === "error" && (
                          <button onClick={() => removeFromQueue(item.id)} className="text-gray-600 hover:text-gray-400">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {item.status === "uploading" && (
                      <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-brand-500 rounded-full transition-all duration-200"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                    {item.status === "done" && (
                      <p className="text-xs text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Uploaded — indexing in background
                      </p>
                    )}
                    {item.status === "error" && (
                      <p className="text-xs text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> {item.error}
                      </p>
                    )}
                    {item.status === "queued" && (
                      <p className="text-xs text-gray-500">Queued…</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Document library */}
      <div className="card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800/60">
          <h3 className="text-sm font-semibold text-gray-200">
            Document Library
            {docs.length > 0 && (
              <span className="ml-2 text-xs text-gray-600 font-normal">{docs.length} file{docs.length !== 1 ? "s" : ""}</span>
            )}
          </h3>
          <button onClick={fetchDocs} disabled={loadingDocs} className="btn-ghost py-1.5">
            <RefreshCw className={cn("w-3.5 h-3.5", loadingDocs && "animate-spin")} />
          </button>
        </div>

        {loadingDocs ? (
          <div className="divide-y divide-gray-800/40">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4">
                <div className="w-9 h-9 rounded-lg bg-gray-800 animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-gray-800 rounded animate-pulse w-48" />
                  <div className="h-2.5 bg-gray-800/60 rounded animate-pulse w-32" />
                </div>
              </div>
            ))}
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            <FileText className="w-10 h-10 text-gray-700 mb-4" />
            <p className="text-sm text-gray-500">No documents yet.</p>
            <p className="text-xs text-gray-600 mt-1">Upload your first file above to get started.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-800/40">
            {docs.map((doc) => (
              <div key={doc.id} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-800/20 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-gray-800 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-gray-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm text-gray-200 font-medium truncate max-w-xs">{doc.name}</p>
                    <span className={fileTypeColor(doc.file_type)}>.{doc.file_type}</span>
                    <span className={statusColor(doc.status)}>{doc.status}</span>
                  </div>
                  <p className="text-xs text-gray-600 mt-0.5">
                    {formatBytes(doc.file_size)}
                    {doc.chunk_count > 0 && ` · ${doc.chunk_count} chunks`}
                    {` · ${formatRelative(doc.created_at)}`}
                  </p>
                  {doc.error_message && (
                    <p className="text-xs text-red-400 mt-0.5 truncate">{doc.error_message}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => reindexDoc(doc.id)}
                    title="Re-index"
                    className="btn-ghost p-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => deleteDoc(doc.id)}
                    title="Delete"
                    className="btn-ghost p-1.5 hover:text-red-400 hover:bg-red-600/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <StatusIcon status={doc.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
