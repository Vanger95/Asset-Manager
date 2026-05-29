import { useGetRrDashboard, getGetRrDashboardQueryKey } from "@workspace/api-client-react";
import { CheckCircle2, Zap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";

export default function Billing() {
  const { data: dashboard, isLoading } = useGetRrDashboard({
    query: { queryKey: getGetRrDashboardQueryKey() }
  });

  const currentPlan = "Starter";
  const monthlyLimit = 50;
  const analysesUsed = dashboard?.analysesThisMonth || 0;
  const usagePercentage = Math.min(100, Math.round((analysesUsed / monthlyLimit) * 100));

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-32" />
        <Card>
          <CardHeader><Skeleton className="h-6 w-1/4" /></CardHeader>
          <CardContent><Skeleton className="h-20 w-full" /></CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Billing & Usage</h1>
        <p className="text-muted-foreground">Manage your subscription and track API usage.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Current Plan</CardTitle>
          <CardDescription>You are currently on the <strong className="text-foreground">{currentPlan}</strong> plan.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="font-medium">Monthly CV Analyses</span>
              <span className="text-muted-foreground">{analysesUsed} / {monthlyLimit} used</span>
            </div>
            <Progress value={usagePercentage} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {usagePercentage >= 90 ? (
                <span className="text-destructive font-medium">You are approaching your monthly limit. Upgrade to continue analyzing.</span>
              ) : (
                "Your limit resets on the 1st of every month."
              )}
            </p>
          </div>
        </CardContent>
        <CardFooter className="bg-muted/50 border-t px-6 py-4">
          <Button variant="outline" className="ml-auto">Manage Subscription</Button>
        </CardFooter>
      </Card>

      <div>
        <h2 className="text-xl font-bold mb-4">Available Plans</h2>
        <div className="grid md:grid-cols-2 gap-6 max-w-4xl">
          {/* Pro Plan */}
          <Card className="border-primary shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 bg-primary text-primary-foreground px-3 py-1 text-xs font-bold rounded-bl-lg">
              RECOMMENDED
            </div>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" /> Pro
              </CardTitle>
              <div className="text-3xl font-extrabold mt-2">$99<span className="text-lg text-muted-foreground font-normal">/mo</span></div>
              <CardDescription className="mt-2">Perfect for growing teams and recruiters.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> 1,000 CV analyses/mo</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Unlimited active jobs</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Advanced AI insights</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary" /> Custom interview questions</li>
              </ul>
            </CardContent>
            <CardFooter>
              <Button className="w-full">Upgrade to Pro</Button>
            </CardFooter>
          </Card>

          {/* Agency Plan */}
          <Card>
            <CardHeader>
              <CardTitle>Agency</CardTitle>
              <div className="text-3xl font-extrabold mt-2">$299<span className="text-lg text-muted-foreground font-normal">/mo</span></div>
              <CardDescription className="mt-2">For high-volume staffing agencies.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-muted-foreground" /> 10,000 CV analyses/mo</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Priority processing</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-muted-foreground" /> API Access</li>
                <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-muted-foreground" /> Dedicated support</li>
              </ul>
            </CardContent>
            <CardFooter>
              <Button variant="outline" className="w-full">Contact Sales</Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
