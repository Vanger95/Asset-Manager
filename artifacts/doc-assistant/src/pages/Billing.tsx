import React, { useEffect, useState } from "react";
import { useLocation } from "wouter";
import {
  Check,
  Zap,
  Users,
  Shield,
  Lock,
  BarChart2,
  Loader2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Crown,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { useCurrentUser, useBillingStatus } from "../hooks/useCurrentUser";

interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  limits: {
    maxDocuments: number;
    maxStorageBytes: number;
    maxQueriesPerMonth: number;
    maxTeamMembers: number;
    encryptionAtRest: boolean;
    auditLogs: boolean;
    prioritySupport: boolean;
    teamWorkspaces: boolean;
  };
}

const PLAN_FEATURES: Record<string, string[]> = {
  free: [
    "5 documents",
    "100 queries / month",
    "50 MB storage",
    "GPT-4o-mini chat",
    "PDF, DOCX, CSV, XLSX, TXT",
  ],
  pro: [
    "100 documents",
    "2,000 queries / month",
    "2 GB storage",
    "GPT-4o-mini chat",
    "AES-256 file encryption",
    "Audit logs",
    "Priority support",
  ],
  team: [
    "500 documents",
    "10,000 queries / month",
    "20 GB storage",
    "GPT-4o-mini chat",
    "AES-256 file encryption",
    "Audit logs",
    "Team workspaces",
    "Up to 20 members",
    "Priority support",
    "SSO ready",
  ],
};

const PLAN_COLORS: Record<string, string> = {
  free: "border-border",
  pro:  "border-primary ring-1 ring-primary",
  team: "border-violet-500 ring-1 ring-violet-500",
};

const PLAN_BADGE: Record<string, React.ReactNode> = {
  pro:  <Badge className="bg-primary/20 text-primary border-primary/30">Most Popular</Badge>,
  team: <Badge className="bg-violet-500/20 text-violet-400 border-violet-500/30">Best Value</Badge>,
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(0)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export default function Billing() {
  const [location, navigate] = useLocation();
  const { toast } = useToast();
  const [plans, setPlans]         = useState<Plan[]>([]);
  const [loadingPlan, setLoading] = useState<string | null>(null);

  const { data: me, loading: meLoading } = useCurrentUser();
  const { data: billing } = useBillingStatus();

  // Check for Stripe redirect result
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("success")) {
      toast({ title: "🎉 Subscription activated!", description: "Your plan has been upgraded. Enjoy the new features." });
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (params.get("canceled")) {
      toast({ title: "Checkout canceled", description: "No changes were made to your plan.", variant: "destructive" });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  // Fetch plans from API
  useEffect(() => {
    fetch("/api/plans")
      .then((r) => r.json())
      .then(setPlans)
      .catch(() => {});
  }, []);

  async function handleUpgrade(planId: string) {
    if (planId === "free") return;
    setLoading(planId);
    try {
      const r = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId }),
      });
      const data = await r.json();
      if (data.url) window.location.href = data.url;
      else throw new Error(data.error ?? "Checkout failed");
    } catch (err) {
      toast({ title: "Error", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(null);
    }
  }

  async function handlePortal() {
    setLoading("portal");
    try {
      const r = await fetch("/api/billing/portal", { method: "POST" });
      const data = await r.json();
      if (data.url) window.location.href = data.url;
      else throw new Error(data.error ?? "Portal failed");
    } catch (err) {
      toast({ title: "Error", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(null);
    }
  }

  const currentPlan = me?.plan ?? "free";
  const usage = me?.usage;
  const limits = me?.limits;

  const docPct   = limits ? Math.min(100, ((usage?.documents ?? 0) / limits.maxDocuments) * 100) : 0;
  const queryPct = limits ? Math.min(100, ((me?.queriesThisMonth ?? 0) / limits.maxQueriesPerMonth) * 100) : 0;
  const storagePct = limits ? Math.min(100, ((usage?.storageBytes ?? 0) / limits.maxStorageBytes) * 100) : 0;

  return (
    <div className="p-6 md:p-8 space-y-10 animate-in fade-in zoom-in duration-500 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Billing & Plans</h1>
        <p className="text-muted-foreground mt-2">Manage your subscription and usage.</p>
      </div>

      {/* Current usage */}
      {!meLoading && me && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-3">
              <CardTitle className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400" />
                Current Plan
                <Badge variant="outline" className="capitalize ml-2 font-semibold">
                  {currentPlan}
                </Badge>
                {billing?.planStatus === "past_due" && (
                  <Badge variant="destructive" className="ml-1">Past Due</Badge>
                )}
              </CardTitle>
              {billing?.subscription && (
                <Button variant="outline" size="sm" onClick={handlePortal} disabled={loadingPlan === "portal"}>
                  {loadingPlan === "portal" ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <ExternalLink className="w-3.5 h-3.5 mr-1.5" />}
                  Manage Subscription
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-muted-foreground">Documents</span>
                  <span className="font-medium">{usage?.documents ?? 0} / {limits?.maxDocuments ?? 5}</span>
                </div>
                <Progress value={docPct} className="h-1.5" />
              </div>
              <div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-muted-foreground">Queries this month</span>
                  <span className="font-medium">{me.queriesThisMonth} / {limits?.maxQueriesPerMonth ?? 100}</span>
                </div>
                <Progress value={queryPct} className="h-1.5" />
              </div>
              <div>
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="text-muted-foreground">Storage</span>
                  <span className="font-medium">{formatBytes(usage?.storageBytes ?? 0)} / {formatBytes(limits?.maxStorageBytes ?? 50*1024*1024)}</span>
                </div>
                <Progress value={storagePct} className="h-1.5" />
              </div>
            </div>
            {billing?.subscription?.cancelAtPeriodEnd && (
              <div className="flex items-center gap-2 text-sm text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Your subscription will be canceled on{" "}
                {new Date(billing.subscription.currentPeriodEnd!).toLocaleDateString()}. Reactivate any time.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Plan cards */}
      <div>
        <h2 className="text-xl font-semibold mb-6">Choose a Plan</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(["free", "pro", "team"] as const).map((planId) => {
            const planData = plans.find((p) => p.id === planId);
            const isActive = currentPlan === planId;
            const features = PLAN_FEATURES[planId];

            return (
              <Card
                key={planId}
                className={`relative flex flex-col ${PLAN_COLORS[planId]} transition-all duration-200`}
              >
                {PLAN_BADGE[planId] && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    {PLAN_BADGE[planId]}
                  </div>
                )}
                <CardHeader className="pb-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="capitalize text-lg">{planId}</CardTitle>
                      <div className="mt-2">
                        <span className="text-3xl font-bold">
                          {planData ? `$${planData.priceMonthly}` : planId === "free" ? "$0" : planId === "pro" ? "$19" : "$79"}
                        </span>
                        {planId !== "free" && <span className="text-muted-foreground text-sm">/mo</span>}
                      </div>
                    </div>
                    {isActive && (
                      <CheckCircle2 className="w-5 h-5 text-primary mt-1" />
                    )}
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col flex-1 gap-4">
                  <ul className="space-y-2 flex-1">
                    {features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-sm">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="text-muted-foreground">{f}</span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="w-full"
                    variant={planId === "pro" ? "default" : planId === "team" ? "outline" : "ghost"}
                    disabled={isActive || loadingPlan === planId || planId === "free"}
                    onClick={() => handleUpgrade(planId)}
                  >
                    {loadingPlan === planId ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : null}
                    {isActive ? "Current Plan" : planId === "free" ? "Free Forever" : `Upgrade to ${planId.charAt(0).toUpperCase() + planId.slice(1)}`}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Security features */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Security & Compliance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { icon: Lock,     label: "AES-256 Encryption",    pro: true  },
              { icon: Shield,   label: "GDPR Compliant",        pro: false },
              { icon: BarChart2, label: "Audit Logs",           pro: true  },
              { icon: Users,    label: "Team Workspaces",       pro: true  },
            ].map(({ icon: Icon, label, pro }) => (
              <div key={label} className="flex flex-col items-center gap-2 p-4 rounded-lg bg-muted/40 text-center">
                <Icon className={`w-5 h-5 ${!pro || currentPlan !== "free" ? "text-primary" : "text-muted-foreground"}`} />
                <p className="text-xs font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">
                  {!pro ? "All plans" : currentPlan === "free" ? "Pro / Team" : "✓ Enabled"}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
