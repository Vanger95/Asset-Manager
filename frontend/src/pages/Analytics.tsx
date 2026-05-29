import { useEffect, useState } from "react";
import {
  BarChart2,
  FileText,
  Layers,
  HardDrive,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { documentsApi, healthApi, Document, HealthResponse } from "../api/client";
import { formatBytes, formatDate, statusColor, fileTypeColor, confidenceLabel, confidenceColor } from "../lib/utils";
import { cn } from "../lib/utils";

interface ChatRecord {
  id: string;
  question: string;
  confidence: number;
  source_count: number;
  created_at: string;
}

export default function Analytics() {
  const [docs, setDocs]       = useState<Document[]>([]);
  const [health, setHealth]   = useState<HealthResponse | null>(null);
  const [history, setHistory] = useState<ChatRecord[]>([]);
  const [loading, setLoading] = useState(true);

  async function fetchAll() {
    setLoading(true);
    try {
      const [d, h] = await Promise.all([
        documentsApi.list().catch(() => [] as Document[]),
        healthApi.check().catch(() => null),
      ]);
      setDocs(d);
      setHealth(h);

      const stored = localStorage.getItem("chat_history");
      if (stored) setHistory(JSON.parse(stored));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchAll(); }, []);

  const indexed  = docs.filter((d) => d.status === "indexed").length;
  const failed   = docs.filter((d) => d.status === "failed").length;
  const pending  = docs.filter((d) => d.status === "pending" || d.status === "processing").length;
  const totalChunks = docs.reduce((s, d) => s + d.chunk_count, 0);
  const totalSize   = docs.reduce((s, d) => s + d.file_size, 0);

  // File type distribution
  const typeDist = docs.reduce<Record<string, number>>((acc, d) => {
    acc[d.file_type] = (acc[d.file_type] ?? 0) + 1;
    return acc;
  }, {});

  const maxTypeCount = Math.max(...Object.values(typeDist), 1);

  // Confidence distribution from history
  const highConf   = history.filter((h) => h.confidence >= 0.75).length;
  const midConf    = history.filter((h) => h.confidence >= 0.45 && h.confidence < 0.75).length;
  const lowConf    = history.filter((h) => h.confidence < 0.45).length;
  const avgConf    = history.length
    ? history.reduce((s, h) => s + h.confidence, 0) / history.length
    : 0;

  return (
    <div>
      <div className="page-header flex items-start justify-between">
        <div>
          <h2 className="page-title">Analytics</h2>
          <p className="page-subtitle">Document library stats and query history</p>
        </div>
        <button onClick={fetchAll} disabled={loading} className="btn-ghost">
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
        </button>
      </div>

      {/* Top metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4 mb-8">
        {[
          { label: "Total Files",    value: docs.length,                  icon: FileText,  color: "text-brand-400"   },
          { label: "Indexed",        value: indexed,                      icon: CheckCircle2, color: "text-emerald-400" },
          { label: "Failed",         value: failed,                       icon: AlertCircle,  color: "text-red-400"  },
          { label: "Total Chunks",   value: totalChunks.toLocaleString(), icon: Layers,    color: "text-violet-400"  },
          { label: "Storage",        value: formatBytes(totalSize),       icon: HardDrive, color: "text-amber-400"   },
        ].map((s) => (
          <div key={s.label} className="stat-card">
            <s.icon className={cn("w-4.5 h-4.5", s.color)} style={{ width: 18, height: 18 }} />
            <p className="text-xl font-bold text-gray-100 tabular-nums">
              {loading ? <span className="text-gray-700">—</span> : s.value}
            </p>
            <p className="text-xs text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* File type distribution */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-200 mb-5">File Type Distribution</h3>
          {Object.keys(typeDist).length === 0 ? (
            <div className="flex items-center justify-center py-8 text-gray-600 text-sm">
              No documents yet
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(typeDist)
                .sort((a, b) => b[1] - a[1])
                .map(([type, count]) => (
                  <div key={type} className="flex items-center gap-3">
                    <span className={cn("w-14 text-center shrink-0", fileTypeColor(type))}>
                      .{type}
                    </span>
                    <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-600 rounded-full transition-all duration-500"
                        style={{ width: `${(count / maxTypeCount) * 100}%` }}
                      />
                    </div>
                    <span className="text-xs text-gray-400 w-5 text-right tabular-nums">{count}</span>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Document status breakdown */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-gray-200 mb-5">Document Status</h3>
          <div className="space-y-3">
            {[
              { label: "Indexed",    count: indexed, color: "bg-emerald-500" },
              { label: "Processing", count: pending, color: "bg-amber-500"   },
              { label: "Failed",     count: failed,  color: "bg-red-500"     },
            ].map(({ label, count, color }) => (
              <div key={label} className="flex items-center gap-3">
                <span className="text-xs text-gray-400 w-20 shrink-0">{label}</span>
                <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className={cn("h-full rounded-full transition-all duration-500", color)}
                    style={{ width: docs.length ? `${(count / docs.length) * 100}%` : "0%" }}
                  />
                </div>
                <span className="text-xs text-gray-400 w-5 text-right tabular-nums">{count}</span>
              </div>
            ))}
          </div>

          {/* Avg chunks */}
          <div className="mt-6 pt-4 border-t border-gray-800/60 flex items-center justify-between">
            <span className="text-xs text-gray-500">Avg chunks per document</span>
            <span className="text-sm font-semibold text-gray-200 tabular-nums">
              {docs.length ? Math.round(totalChunks / docs.length) : 0}
            </span>
          </div>
        </div>
      </div>

      {/* Query history */}
      <div className="card">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800/60">
          <div>
            <h3 className="text-sm font-semibold text-gray-200">Query History</h3>
            <p className="text-xs text-gray-600 mt-0.5">Stored locally in this browser</p>
          </div>
          {history.length > 0 && (
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs text-gray-500">Avg confidence</p>
                <p className={cn("text-sm font-semibold", confidenceColor(avgConf))}>
                  {(avgConf * 100).toFixed(0)}%
                </p>
              </div>
              <button
                onClick={() => {
                  localStorage.removeItem("chat_history");
                  setHistory([]);
                }}
                className="text-xs text-red-500/70 hover:text-red-400 transition-colors"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <BarChart2 className="w-9 h-9 text-gray-700 mb-3" />
            <p className="text-sm text-gray-500">No queries yet.</p>
            <p className="text-xs text-gray-600 mt-1">Ask questions in AI Chat — they'll appear here.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-800/40">
            {[...history].reverse().map((item) => (
              <div key={item.id} className="px-5 py-4 hover:bg-gray-800/20 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm text-gray-200 flex-1 leading-relaxed">{item.question}</p>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className={cn("text-xs font-semibold tabular-nums", confidenceColor(item.confidence))}>
                        {(item.confidence * 100).toFixed(0)}%
                      </p>
                      <p className="text-xs text-gray-600">{confidenceLabel(item.confidence)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-400 tabular-nums">{item.source_count}</p>
                      <p className="text-xs text-gray-600">sources</p>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-gray-600 mt-1.5">{formatDate(item.created_at)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
