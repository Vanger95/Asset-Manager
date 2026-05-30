import React from "react";
import { Link, useLocation } from "wouter";
import { useClerk } from "@clerk/react";
import {
  LayoutDashboard,
  Files,
  MessageSquare,
  BarChart,
  Settings,
  LogOut,
  Menu,
  Brain,
  CreditCard,
  Users,
  Shield,
  Crown,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useCurrentUser } from "../../hooks/useCurrentUser";

const PLAN_BADGE: Record<string, React.ReactNode> = {
  pro:  <Badge className="text-[10px] px-1.5 py-0 bg-primary/20 text-primary border-primary/30 ml-1">Pro</Badge>,
  team: <Badge className="text-[10px] px-1.5 py-0 bg-violet-500/20 text-violet-400 border-violet-500/30 ml-1">Team</Badge>,
};

const BASE_NAV = [
  { href: "/dashboard",   label: "Dashboard",  icon: LayoutDashboard },
  { href: "/documents",   label: "Files",      icon: Files },
  { href: "/chat",        label: "Chat",       icon: MessageSquare },
  { href: "/ai-tools",    label: "AI Tools",   icon: Sparkles },
  { href: "/analytics",   label: "Analytics",  icon: BarChart },
];

const ADVANCED_NAV = [
  { href: "/team",        label: "Team",       icon: Users,   plans: ["team"] },
  { href: "/audit-logs",  label: "Audit Logs", icon: Shield,  plans: ["pro", "team"] },
];

const BOTTOM_NAV = [
  { href: "/billing",     label: "Billing",    icon: CreditCard },
  { href: "/settings",    label: "Settings",   icon: Settings },
];

function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { data: me } = useCurrentUser();

  const plan = me?.plan ?? "free";
  const docPct = me ? Math.min(100, (me.usage.documents / me.limits.maxDocuments) * 100) : 0;
  const queryPct = me ? Math.min(100, (me.queriesThisMonth / me.limits.maxQueriesPerMonth) * 100) : 0;

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-card border-r border-border">
      {/* Logo */}
      <div className="p-5 flex items-center gap-3 border-b border-border/60">
        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
          <Brain className="w-4 h-4 text-primary-foreground" />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-base text-foreground">FileMind AI</span>
          {plan !== "free" && PLAN_BADGE[plan]}
        </div>
      </div>

      {/* Main nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {BASE_NAV.map((item) => (
          <Link key={item.href} href={item.href}>
            <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              location.startsWith(item.href)
                ? "bg-primary/10 text-primary border border-primary/20"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}>
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </div>
          </Link>
        ))}

        {/* Advanced nav — show if plan unlocks it, grayed out otherwise */}
        {ADVANCED_NAV.map((item) => {
          const unlocked = item.plans.includes(plan);
          return (
            <Link key={item.href} href={unlocked ? item.href : "/billing"}>
              <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                location.startsWith(item.href) && unlocked
                  ? "bg-primary/10 text-primary border border-primary/20"
                  : unlocked
                  ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                  : "text-muted-foreground/40 cursor-not-allowed"
              }`}>
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
                {!unlocked && (
                  <Crown className="w-3 h-3 ml-auto text-amber-400/60" />
                )}
              </div>
            </Link>
          );
        })}

        <div className="border-t border-border/60 my-3" />

        {BOTTOM_NAV.map((item) => (
          <Link key={item.href} href={item.href}>
            <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              location.startsWith(item.href)
                ? "bg-primary/10 text-primary border border-primary/20"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}>
              <item.icon className="w-4 h-4 shrink-0" />
              {item.label}
            </div>
          </Link>
        ))}
      </nav>

      {/* Usage bar (shown on free plan) */}
      {me && plan === "free" && (
        <div className="px-4 pb-3 pt-2 border-t border-border/60">
          <div className="bg-muted/40 rounded-lg p-3 space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Docs</span>
              <span>{me.usage.documents}/{me.limits.maxDocuments}</span>
            </div>
            <Progress value={docPct} className="h-1" />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Queries</span>
              <span>{me.queriesThisMonth}/{me.limits.maxQueriesPerMonth}</span>
            </div>
            <Progress value={queryPct} className="h-1" />
            <Link href="/billing">
              <div className="mt-2 text-center text-xs text-primary hover:underline cursor-pointer">
                Upgrade for more →
              </div>
            </Link>
          </div>
        </div>
      )}

      {/* Sign out */}
      <div className="p-3 border-t border-border/60 shrink-0">
        <Button
          variant="ghost"
          className="w-full justify-start text-muted-foreground hover:text-foreground text-sm"
          onClick={() => signOut()}
        >
          <LogOut className="w-4 h-4 mr-3 shrink-0" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Mobile top bar */}
      <div className="md:hidden flex items-center justify-between p-4 border-b border-border bg-card fixed top-0 left-0 right-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
            <Brain className="w-3.5 h-3.5 text-primary-foreground" />
          </div>
          <span className="font-bold">FileMind AI</span>
          {plan !== "free" && PLAN_BADGE[plan]}
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="w-6 h-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-[240px]">
            <SidebarContent />
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop sidebar */}
      <div className="hidden md:flex w-60 flex-col fixed inset-y-0 z-50">
        <SidebarContent />
      </div>

      <main className="flex-1 w-full md:pl-60 pt-16 md:pt-0">
        {children}
      </main>
    </div>
  );
}
