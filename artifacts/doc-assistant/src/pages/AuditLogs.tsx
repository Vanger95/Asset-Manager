import React, { useEffect, useState, useCallback } from "react";
import {
  Shield,
  Search,
  Filter,
  Download,
  Loader2,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  Trash2,
  MessageSquare,
  LogIn,
  UserPlus,
  CreditCard,
  FileDown,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurrentUser } from "../hooks/useCurrentUser";

interface AuditLog {
  id: number;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  resourceName: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const ACTION_ICON: Record<string, React.ReactNode> = {
  upload_document:          <UploadCloud className="w-3.5 h-3.5 text-blue-400" />,
  delete_document:          <Trash2 className="w-3.5 h-3.5 text-red-400" />,
  ask_question:             <MessageSquare className="w-3.5 h-3.5 text-violet-400" />,
  login:                    <LogIn className="w-3.5 h-3.5 text-emerald-400" />,
  team_member_invited:      <UserPlus className="w-3.5 h-3.5 text-amber-400" />,
  team_created:             <UserPlus className="w-3.5 h-3.5 text-amber-400" />,
  billing_checkout_started: <CreditCard className="w-3.5 h-3.5 text-primary" />,
  plan_upgrade:             <CreditCard className="w-3.5 h-3.5 text-emerald-400" />,
  gdpr_export:              <FileDown className="w-3.5 h-3.5 text-gray-400" />,
  gdpr_delete_request:      <AlertTriangle className="w-3.5 h-3.5 text-red-400" />,
  update_profile:           <Shield className="w-3.5 h-3.5 text-muted-foreground" />,
};

const ACTION_LABEL: Record<string, string> = {
  upload_document:          "Uploaded document",
  delete_document:          "Deleted document",
  ask_question:             "Asked question",
  login:                    "Signed in",
  team_member_invited:      "Invited member",
  team_created:             "Created team",
  billing_checkout_started: "Started checkout",
  plan_upgrade:             "Upgraded plan",
  gdpr_export:              "Exported data",
  gdpr_delete_request:      "Requested account deletion",
  update_profile:           "Updated profile",
};

function formatAction(action: string): string {
  return ACTION_LABEL[action] ?? action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatTs(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

export default function AuditLogs() {
  const { data: me } = useCurrentUser();
  const canView = me?.limits?.auditLogs ?? false;

  const [logs, setLogs]           = useState<AuditLog[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage]           = useState(1);
  const [action, setAction]       = useState<string>("all");
  const [actions, setActions]     = useState<string[]>([]);
  const [loading, setLoading]     = useState(true);

  const fetchLogs = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (action !== "all") params.set("action", action);

      const r = await fetch(`/api/audit-logs?${params}`);
      if (!r.ok) throw new Error();
      const data = await r.json();
      setLogs(data.data);
      setPagination(data.pagination);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [canView, page, action]);

  useEffect(() => {
    if (!canView) return;
    fetch("/api/audit-logs/actions")
      .then((r) => r.json())
      .then(setActions)
      .catch(() => {});
  }, [canView]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  function downloadCSV() {
    const header = ["ID", "Action", "Resource Type", "Resource Name", "IP Address", "Timestamp"];
    const rows = logs.map((l) => [
      l.id,
      l.action,
      l.resourceType ?? "",
      l.resourceName ?? "",
      l.ipAddress ?? "",
      l.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map(String).map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!canView) {
    return (
      <div className="p-6 md:p-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Audit Logs</h1>
        <p className="text-muted-foreground mb-8">Track every action taken in your account.</p>
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 gap-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Shield className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Audit logs require the Pro or Team plan</p>
              <p className="text-sm text-muted-foreground mt-1">
                Get full visibility into every action taken across your account.
              </p>
            </div>
            <a href="/billing">
              <Button variant="default">Upgrade Plan</Button>
            </a>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-6 animate-in fade-in zoom-in duration-500">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Audit Logs</h1>
          <p className="text-muted-foreground mt-2">
            Complete activity trail for your account.
            {pagination && <span className="ml-2 text-xs">{pagination.total.toLocaleString()} total records</span>}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={downloadCSV} disabled={logs.length === 0}>
          <Download className="w-3.5 h-3.5 mr-2" /> Export CSV
        </Button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <Select value={action} onValueChange={(v) => { setAction(v); setPage(1); }}>
          <SelectTrigger className="w-52">
            <Filter className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
            <SelectValue placeholder="Filter by action" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {actions.map((a) => (
              <SelectItem key={a} value={a}>{formatAction(a)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Log table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16 gap-2 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading audit logs…
            </div>
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
              <Shield className="w-8 h-8 text-muted-foreground/30" />
              <p className="text-muted-foreground text-sm">No audit log entries found.</p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {/* Header */}
              <div className="grid grid-cols-12 gap-4 px-5 py-3 text-xs font-medium text-muted-foreground bg-muted/30">
                <div className="col-span-4">Action</div>
                <div className="col-span-3">Resource</div>
                <div className="col-span-2 hidden sm:block">IP Address</div>
                <div className="col-span-3 text-right">Timestamp</div>
              </div>

              {logs.map((log) => (
                <div key={log.id} className="grid grid-cols-12 gap-4 px-5 py-3.5 hover:bg-muted/20 transition-colors items-center">
                  <div className="col-span-4 flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded flex items-center justify-center bg-muted/50 shrink-0">
                      {ACTION_ICON[log.action] ?? <Shield className="w-3.5 h-3.5 text-muted-foreground" />}
                    </div>
                    <span className="text-sm text-foreground truncate">{formatAction(log.action)}</span>
                  </div>
                  <div className="col-span-3 min-w-0">
                    {log.resourceName ? (
                      <div>
                        <p className="text-sm text-foreground truncate">{log.resourceName}</p>
                        {log.resourceType && (
                          <p className="text-xs text-muted-foreground capitalize">{log.resourceType}</p>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </div>
                  <div className="col-span-2 hidden sm:block">
                    <span className="text-xs text-muted-foreground font-mono">
                      {log.ipAddress ?? "—"}
                    </span>
                  </div>
                  <div className="col-span-3 text-right">
                    <span className="text-xs text-muted-foreground">{formatTs(log.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p - 1)}
              disabled={page <= 1}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= pagination.totalPages}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
