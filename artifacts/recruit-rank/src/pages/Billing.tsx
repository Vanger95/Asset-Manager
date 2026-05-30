import { useEffect, useState } from "react";
import { useSearchParams } from "wouter";
import { CheckCircle2, Zap, Building2, AlertCircle, ExternalLink, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

interface BillingStatus {
  plan: string;
  planStatus: string;
  planExpiresAt: string | null;
  hasStripeCustomer: boolean;
  analysesUsed: number;
  analysesLimit: number;
  analysesResetAt: string;
  activeJobsLimit: number | null;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
    credentials: "include",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }
  return res.json();
}

const PLANS = [
  {
    id: "pro",
    name: "Pro",
    price: "$99",
    period: "/mo",
    description: "For growing recruiters and HR teams.",
    highlight: true,
    badge: "MOST POPULAR",
    features: [
      "500 CV analyses / month",
      "Unlimited active jobs",
      "AI match scoring & insights",
      "Custom interview questions",
      "CSV export",
    ],
  },
  {
    id: "agency",
    name: "Agency",
    price: "$299",
    period: "/mo",
    description: "For high-volume staffing agencies.",
    highlight: false,
    badge: null,
    features: [
      "5,000 CV analyses / month",
      "Unlimited active jobs",
      "Priority AI processing",
      "API access",
      "Dedicated support",
    ],
  },
];

export default function Billing() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();

  const success = searchParams.get("success") === "1";
  const canceled = searchParams.get("canceled") === "1";

  useEffect(() => {
    apiFetch("/api/rr/billing/status")
      .then(setStatus)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCheckout(plan: string) {
    setCheckoutLoading(plan);
    setError(null);
    try {
      const { url } = await apiFetch("/api/rr/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ plan }),
      });
      window.location.href = url;
    } catch (e: any) {
      setError(e.message);
      setCheckoutLoading(null);
    }
  }

  async function handlePortal() {
    setPortalLoading(true);
    setError(null);
    try {
      const { url } = await apiFetch("/api/rr/billing/portal", { method: "POST" });
      window.location.href = url;
    } catch (e: any) {
      setError(e.message);
      setPortalLoading(false);
    }
  }

  const usagePct = status
    ? Math.min(100, Math.round((status.analysesUsed / status.analysesLimit) * 100))
    : 0;

  const resetDate = status
    ? new Date(status.analysesResetAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;

  const isPaid = status?.plan === "pro" || status?.plan === "agency";

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Card><CardHeader><Skeleton className="h-6 w-1/3" /></CardHeader><CardContent><Skeleton className="h-24 w-full" /></CardContent></Card>
        <div className="grid md:grid-cols-2 gap-6"><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Billing & Usage</h1>
        <p className="text-muted-foreground">Manage your subscription and track monthly usage.</p>
      </div>

      {success && (
        <Alert className="border-green-200 bg-green-50 dark:bg-green-950/20">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-700 dark:text-green-400">
            Payment successful! Your plan has been upgraded. It may take a moment to reflect.
          </AlertDescription>
        </Alert>
      )}

      {canceled && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>Checkout was canceled. No charges were made.</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Current plan + usage */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between">
          <div>
            <CardTitle>Current Plan</CardTitle>
            <CardDescription className="mt-1">
              You are on the{" "}
              <span className="font-semibold text-foreground capitalize">{status?.plan ?? "free"}</span> plan
              {status?.planStatus === "past_due" && (
                <Badge variant="destructive" className="ml-2 text-xs">Payment Past Due</Badge>
              )}
            </CardDescription>
          </div>
          {isPaid && (
            <Button
              variant="outline"
              size="sm"
              onClick={handlePortal}
              disabled={portalLoading}
            >
              {portalLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
              ) : (
                <ExternalLink className="h-3.5 w-3.5 mr-1" />
              )}
              Manage Subscription
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-medium">CV Analyses This Month</span>
              <span className="text-muted-foreground">
                {status?.analysesUsed ?? 0} / {status?.analysesLimit ?? 20} used
              </span>
            </div>
            <Progress value={usagePct} className="h-2" />
            {usagePct >= 90 ? (
              <p className="text-xs text-destructive font-medium">
                Approaching your monthly limit. Upgrade to continue analyzing CVs.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Resets {resetDate} every month.</p>
            )}
          </div>

          {!isPaid && status?.activeJobsLimit != null && (
            <p className="text-sm text-muted-foreground border-t pt-3">
              <span className="font-medium text-foreground">Active job limit:</span>{" "}
              {status.activeJobsLimit} jobs on the free plan.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Plan cards */}
      <div>
        <h2 className="text-xl font-bold mb-4">
          {isPaid ? "Change Plan" : "Upgrade Your Plan"}
        </h2>
        <div className="grid md:grid-cols-2 gap-6 max-w-3xl">
          {PLANS.map((plan) => {
            const isCurrent = status?.plan === plan.id;
            return (
              <Card
                key={plan.id}
                className={`relative overflow-hidden ${plan.highlight ? "border-primary shadow-sm" : ""}`}
              >
                {plan.badge && (
                  <div className="absolute top-0 right-0 bg-primary text-primary-foreground px-3 py-1 text-xs font-bold rounded-bl-lg">
                    {plan.badge}
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {plan.id === "pro" ? (
                      <Zap className="h-5 w-5 text-primary" />
                    ) : (
                      <Building2 className="h-5 w-5 text-muted-foreground" />
                    )}
                    {plan.name}
                    {isCurrent && (
                      <Badge variant="secondary" className="ml-1 text-xs">Current</Badge>
                    )}
                  </CardTitle>
                  <div className="text-3xl font-extrabold mt-1">
                    {plan.price}
                    <span className="text-lg font-normal text-muted-foreground">{plan.period}</span>
                  </div>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2.5 text-sm">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${plan.highlight ? "text-primary" : "text-muted-foreground"}`}
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={plan.highlight ? "default" : "outline"}
                    disabled={isCurrent || checkoutLoading === plan.id}
                    onClick={() => handleCheckout(plan.id)}
                  >
                    {checkoutLoading === plan.id ? (
                      <><Loader2 className="h-4 w-4 animate-spin mr-2" />Redirecting…</>
                    ) : isCurrent ? (
                      "Current Plan"
                    ) : (
                      `Upgrade to ${plan.name}`
                    )}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>

        <p className="mt-4 text-sm text-muted-foreground">
          Free plan: 20 CV analyses / month · 3 active jobs · No credit card required.
        </p>
      </div>
    </div>
  );
}
