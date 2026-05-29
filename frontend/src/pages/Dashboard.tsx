import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  MessageSquare,
  Layers,
  HardDrive,
  ArrowRight,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Clock,
  RefreshCw,
  Activity,
} from "lucide-react";
import { documentsApi, healthApi, Document, HealthResponse } from "../api/client";
import { formatBytes, formatRelative, statusColor, fileTypeColor } from "../lib/utils";

export default function Dashboard() {
  const [docs, setDocs]           = useState<Document[]>([]);
  const [health, setHealth]       = useState<HealthResponse | null>(null);
  const [loading, setLoading]     = useState(true);

  async function fetchData() {
    setLoading(true);
    try {
      const [d, h] = await Promise.all([
        documentsApi.list().catch(() => [] as Document[]),
        healthApi.check().catch(() => null),
      ]);
      setDocs(d);
      setHealth(h);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchData(); }, []);

  const indexed     = docs.filter((d) => d.status === "indexed");
  const totalChunks = docs.reduce((s, d) => s + d.chunk_count, 0);
  const totalSize   = docs.reduce((s, d) => s + d.file_size, 0);
  const recent      = [...docs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);

  const stats = [
    {
      label: "Total Documents",
      value: docs.length,
      sub: `${indexed.length} indexed`,
      icon: FileText,
      color: "text-brand-400",
      bg: "bg-brand-600/10",
    },
    {
      label: "Total Chunks",
      value: totalChunks.toLocaleString(),
      sub: "Vector embeddings",
      icon: Layers,
      color: "text-violet-400",
      bg: "bg-violet-600/10",
    },
    {
      label: "Storage Used",
      value: formatBytes(totalSize),
      sub: "Across all files",
      icon: HardDrive,
      color: "text-emerald-400",
      bg: "bg-emerald-600/10",
    },
    {
      label: "AI Ready",
      value: health?.chroma_connected ? "Online" : "Offline",
      sub: health?.openai_configured ? "OpenAI configured" : "No API key",
      icon: Activity,
      color: health?.chroma_connected ? "text-emerald-400" : "text-red-400",
      bg: health?.chroma_connected ? "bg-emerald-600/10" : "bg-red-600/10",
    },
  ];

  return (
    <div>
      {/* Header */}
      <div className="page-header flex items-start justify-between">
        <div>
          <h2 className="page-title">Overview</h2>
          <p className="page-subtitle">Your document intelligence at a glance</p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="btn-ghost"
          aria-label="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
        {stats.map((s) => (
          <div key={s.label} className="stat-card animate-fade-in">
            <div className="flex items-start justify-between">
              <div className={`w-9 h-9 rounded-lg ${s.bg} flex items-center justify-center`}>
                <s.icon className={`w-4.5 h-4.5 ${s.color}`} style={{ width: 18, height: 18 }} />
              </div>
              <TrendingUp className="w-3.5 h-3.5 text-gray-700" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-100 tabular-nums">
                {loading ? <span className="text-gray-700">—</span> : s.value}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
            </div>
            <p className="text-xs text-gray-600">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Two-column lower section */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Recent documents */}
        <div className="lg:col-span-3 card p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-semibold text-gray-200">Recent Documents</h3>
            <Link to="/upload" className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1 transition-colors">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 rounded-lg bg-gray-800/50 animate-pulse" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <FileText className="w-8 h-8 text-gray-700 mb-3" />
              <p className="text-sm text-gray-600">No documents yet.</p>
              <Link to="/upload" className="mt-3 text-xs text-brand-400 hover:underline">
                Upload your first document →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-gray-800/60">
              {recent.map((doc) => (
                <div key={doc.id} className="py-3 flex items-center gap-3 group">
                  <div className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-gray-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-200 truncate font-medium">{doc.name}</p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {formatBytes(doc.file_size)} · {formatRelative(doc.created_at)}
                    </p>
                  </div>
                  <span className={statusColor(doc.status)}>
                    {doc.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick actions + status */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          {/* Quick actions */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-200 mb-4">Quick Actions</h3>
            <div className="space-y-2">
              <Link to="/upload" className="flex items-center gap-3 p-3 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors group">
                <div className="w-7 h-7 rounded-md bg-brand-600/15 flex items-center justify-center">
                  <FileText className="w-3.5 h-3.5 text-brand-400" />
                </div>
                <span className="text-sm text-gray-300 group-hover:text-gray-100 transition-colors">Upload Document</span>
                <ArrowRight className="w-3.5 h-3.5 text-gray-600 ml-auto group-hover:text-gray-400 transition-colors" />
              </Link>
              <Link to="/chat" className="flex items-center gap-3 p-3 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors group">
                <div className="w-7 h-7 rounded-md bg-violet-600/15 flex items-center justify-center">
                  <MessageSquare className="w-3.5 h-3.5 text-violet-400" />
                </div>
                <span className="text-sm text-gray-300 group-hover:text-gray-100 transition-colors">Start AI Chat</span>
                <ArrowRight className="w-3.5 h-3.5 text-gray-600 ml-auto group-hover:text-gray-400 transition-colors" />
              </Link>
            </div>
          </div>

          {/* System status */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-gray-200 mb-4">System Status</h3>
            <div className="space-y-3">
              {[
                {
                  label: "Vector DB (ChromaDB)",
                  ok: health?.chroma_connected ?? false,
                },
                {
                  label: "OpenAI API",
                  ok: health?.openai_configured ?? false,
                },
                {
                  label: "API Server",
                  ok: health !== null,
                },
              ].map(({ label, ok }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs text-gray-400">{label}</span>
                  {loading ? (
                    <span className="w-3.5 h-3.5 rounded-full bg-gray-700 animate-pulse" />
                  ) : ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
