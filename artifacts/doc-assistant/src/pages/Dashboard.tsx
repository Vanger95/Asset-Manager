import React from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, Database, MessagesSquare, HardDrive, Sparkles, Upload, ArrowRight, Clock } from "lucide-react";
import { useCurrentUser } from "../hooks/useCurrentUser";

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.4, delay: i * 0.07 } }),
};

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatRelative(date: string | Date): string {
  const d = new Date(date);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString();
}

const ACTIVITY_ICONS: Record<string, React.ReactNode> = {
  upload:  <div className="w-7 h-7 rounded-full bg-blue-500/10 flex items-center justify-center"><Upload className="w-3.5 h-3.5 text-blue-400" /></div>,
  query:   <div className="w-7 h-7 rounded-full bg-emerald-500/10 flex items-center justify-center"><MessagesSquare className="w-3.5 h-3.5 text-emerald-400" /></div>,
  reindex: <div className="w-7 h-7 rounded-full bg-amber-500/10 flex items-center justify-center"><Database className="w-3.5 h-3.5 text-amber-400" /></div>,
  delete:  <div className="w-7 h-7 rounded-full bg-red-500/10 flex items-center justify-center"><FileText className="w-3.5 h-3.5 text-red-400" /></div>,
};

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["stats"],
    queryFn: () => authFetch("/api/analytics/stats").then((r) => r.json()),
  });
  const { data: activities, isLoading: activitiesLoading } = useQuery({
    queryKey: ["recent-activity"],
    queryFn: () => authFetch("/api/analytics/recent-activity").then((r) => r.json()),
  });
  const { data: me } = useCurrentUser();

  const plan = me?.plan ?? "free";
  const docPct = me ? Math.min(100, (me.usage.documents / me.limits.maxDocuments) * 100) : 0;
  const queryPct = me ? Math.min(100, (me.queriesThisMonth / me.limits.maxQueriesPerMonth) * 100) : 0;
  const PLAN_LABEL: Record<string, string> = { free: "Free", pro: "Pro", team: "Business" };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      <motion.div variants={fadeUp} initial="hidden" animate="visible">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-muted-foreground mt-1 flex items-center gap-2">
              Welcome back.
              {plan !== "free" && (
                <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                  {PLAN_LABEL[plan]} Plan
                </Badge>
              )}
            </p>
          </div>
          <Link href="/documents">
            <div className="hidden sm:flex items-center gap-2 text-sm text-primary hover:underline cursor-pointer">
              Upload files <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Files",    icon: FileText,       value: statsLoading ? null : (stats?.totalDocuments ?? 0),              sub: `${stats?.indexedDocuments ?? 0} indexed · ${stats?.processingDocuments ?? 0} processing`, color: "text-blue-400",    bg: "bg-blue-500/10" },
          { label: "Indexed Chunks", icon: Database,       value: statsLoading ? null : (stats?.totalChunks ?? 0),                 sub: "Vectors across all documents",   color: "text-violet-400", bg: "bg-violet-500/10" },
          { label: "Total Queries",  icon: MessagesSquare, value: statsLoading ? null : (stats?.totalQueries ?? 0),                sub: "AI questions answered",           color: "text-emerald-400", bg: "bg-emerald-500/10" },
          { label: "Storage Used",   icon: HardDrive,      value: statsLoading ? null : formatBytes(stats?.storageUsedBytes ?? 0), sub: "Physical file storage",           color: "text-amber-400",  bg: "bg-amber-500/10" },
        ].map((s, i) => (
          <motion.div key={i} variants={fadeUp} initial="hidden" animate="visible" custom={i + 1}>
            <Card className="bg-card border-border/60">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
                <div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                {s.value === null ? <Skeleton className="h-8 w-20" /> : <div className="text-2xl font-bold">{s.value}</div>}
                <p className="text-xs text-muted-foreground mt-1">{s.sub}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-7">
        <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={5} className="lg:col-span-4">
          <Card className="bg-card border-border/60 h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-muted-foreground" /> Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {activitiesLoading ? (
                <div className="space-y-3">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
              ) : !activities || activities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <FileText className="w-8 h-8 text-muted-foreground/30 mb-3" />
                  <p className="text-sm text-muted-foreground">No activity yet. Upload your first file to get started.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activities.slice(0, 8).map((item: any) => (
                    <div key={item.id} className="flex items-center gap-3">
                      {ACTIVITY_ICONS[item.type] ?? ACTIVITY_ICONS.upload}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {item.type === "upload" ? "Uploaded" : item.type === "query" ? "Queried" : item.type === "reindex" ? "Re-indexed" : "Deleted"}
                          {item.documentName ? ` "${item.documentName}"` : ""}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">{formatRelative(item.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <div className="lg:col-span-3 space-y-5">
          {me && (
            <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={6}>
              <Card className="bg-card border-border/60">
                <CardHeader className="pb-3"><CardTitle className="text-base">Plan Usage</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-muted-foreground">Files</span>
                      <span className={docPct > 80 ? "text-amber-400" : "text-muted-foreground"}>{me.usage.documents}/{me.limits.maxDocuments}</span>
                    </div>
                    <Progress value={docPct} className="h-1.5" />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-muted-foreground">Queries this month</span>
                      <span className={queryPct > 80 ? "text-amber-400" : "text-muted-foreground"}>{me.queriesThisMonth}/{me.limits.maxQueriesPerMonth}</span>
                    </div>
                    <Progress value={queryPct} className="h-1.5" />
                  </div>
                  {plan === "free" && (
                    <Link href="/billing">
                      <div className="text-xs text-primary hover:underline cursor-pointer pt-1">Upgrade for more →</div>
                    </Link>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={7}>
            <Card className="bg-card border-border/60">
              <CardHeader className="pb-3"><CardTitle className="text-base">Quick Actions</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {[
                  { href: "/documents", icon: Upload,         label: "Upload Files",     sub: "Add new files to your library",  color: "text-blue-400",    bg: "bg-blue-500/10" },
                  { href: "/chat",      icon: MessagesSquare, label: "New Chat Session", sub: "Ask questions across your docs", color: "text-emerald-400", bg: "bg-emerald-500/10" },
                  { href: "/ai-tools",  icon: Sparkles,       label: "Run AI Tools",     sub: "Summarise, compare, analyse",    color: "text-violet-400",  bg: "bg-violet-500/10" },
                ].map((a) => (
                  <Link key={a.href} href={a.href}>
                    <div className="flex items-center gap-3 p-2.5 rounded-lg border border-border/40 hover:bg-muted transition-colors cursor-pointer">
                      <div className={`w-8 h-8 rounded-lg ${a.bg} flex items-center justify-center shrink-0`}>
                        <a.icon className={`w-4 h-4 ${a.color}`} />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{a.label}</p>
                        <p className="text-xs text-muted-foreground">{a.sub}</p>
                      </div>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
