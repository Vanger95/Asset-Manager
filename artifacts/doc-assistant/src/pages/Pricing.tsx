import React from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import { Check, Brain, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: (i = 0) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.45, delay: i * 0.07, ease: "easeOut" },
  }),
};

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "/month",
    desc: "Get started at no cost.",
    features: [
      "10 file uploads",
      "50 AI questions/month",
      "1 workspace",
      "PDF, DOCX, CSV, XLSX, TXT",
      "Basic chat",
    ],
    cta: "Start Free",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
  {
    name: "Starter",
    price: "$19",
    period: "/month",
    desc: "For solo professionals.",
    features: [
      "100 file uploads",
      "500 AI questions/month",
      "1 workspace",
      "Source citations",
      "All file types",
      "Basic analytics",
    ],
    cta: "Get Starter",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$49",
    period: "/month",
    desc: "For growing teams.",
    features: [
      "1,000 file uploads",
      "5,000 AI questions/month",
      "3 workspaces",
      "Analytics dashboard",
      "Full AI Tools suite",
      "AES-256 encryption",
      "Priority processing",
    ],
    cta: "Get Pro",
    href: `${basePath}/sign-up`,
    highlighted: true,
    badge: "Most Popular",
  },
  {
    name: "Business",
    price: "$99",
    period: "/month",
    desc: "For larger organisations.",
    features: [
      "Unlimited file uploads",
      "20,000 AI questions/month",
      "10 workspaces",
      "Team members",
      "Export reports",
      "Audit logs",
      "Priority support",
    ],
    cta: "Get Business",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
];

const COMPARE = [
  { label: "File uploads/month",        free: "10",        starter: "100",        pro: "1,000",       biz: "Unlimited" },
  { label: "AI questions/month",        free: "50",        starter: "500",        pro: "5,000",       biz: "20,000" },
  { label: "Workspaces",                free: "1",         starter: "1",          pro: "3",           biz: "10" },
  { label: "Source citations",          free: "—",         starter: "✓",          pro: "✓",           biz: "✓" },
  { label: "AI Tools suite",            free: "—",         starter: "—",          pro: "✓",           biz: "✓" },
  { label: "Analytics dashboard",       free: "—",         starter: "Basic",      pro: "Full",        biz: "Full" },
  { label: "AES-256 encryption",        free: "—",         starter: "—",          pro: "✓",           biz: "✓" },
  { label: "Team members",              free: "—",         starter: "—",          pro: "—",           biz: "✓" },
  { label: "Export reports",            free: "—",         starter: "—",          pro: "—",           biz: "✓" },
  { label: "Audit logs",                free: "—",         starter: "—",          pro: "—",           biz: "✓" },
  { label: "Priority support",          free: "—",         starter: "—",          pro: "—",           biz: "✓" },
];

export default function Pricing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/">
            <div className="flex items-center gap-2.5 cursor-pointer">
              <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
                <Brain className="w-4 h-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-base">FileMind AI</span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <a href={`${basePath}/sign-in`}>
              <Button variant="ghost" size="sm" className="text-sm">Sign In</Button>
            </a>
            <a href={`${basePath}/sign-up`}>
              <Button size="sm" className="text-sm">Start Free</Button>
            </a>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        {/* Back */}
        <Link href="/">
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer mb-12">
            <ChevronLeft className="w-4 h-4" /> Back to home
          </div>
        </Link>

        {/* Heading */}
        <motion.div
          variants={fadeUp} initial="hidden" animate="visible"
          className="text-center mb-16"
        >
          <Badge variant="outline" className="mb-4 text-xs border-primary/30 text-primary bg-primary/5">Pricing</Badge>
          <h1 className="text-3xl sm:text-4xl font-bold mb-3">Simple, transparent pricing</h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Start free. Upgrade when you need more. Cancel anytime.
          </p>
        </motion.div>

        {/* Plan cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-20">
          {PLANS.map((plan, i) => (
            <motion.div
              key={i} variants={fadeUp} initial="hidden" animate="visible" custom={i}
              className={`relative bg-card rounded-xl border p-6 flex flex-col ${
                plan.highlighted
                  ? "border-primary shadow-lg shadow-primary/10 ring-1 ring-primary/30"
                  : "border-border/60"
              }`}
            >
              {plan.badge && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 text-xs bg-primary text-primary-foreground border-primary">
                  {plan.badge}
                </Badge>
              )}
              <div className="mb-5">
                <h2 className="font-bold text-base mb-1">{plan.name}</h2>
                <p className="text-xs text-muted-foreground mb-3">{plan.desc}</p>
                <div className="flex items-end gap-1">
                  <span className="text-3xl font-bold">{plan.price}</span>
                  <span className="text-sm text-muted-foreground pb-0.5">{plan.period}</span>
                </div>
              </div>
              <ul className="space-y-2.5 flex-1 mb-6">
                {plan.features.map((f, j) => (
                  <li key={j} className="flex items-start gap-2 text-sm">
                    <Check className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                    <span className="text-muted-foreground">{f}</span>
                  </li>
                ))}
              </ul>
              <a href={plan.href}>
                <Button className="w-full" variant={plan.highlighted ? "default" : "outline"} size="sm">
                  {plan.cta}
                </Button>
              </a>
            </motion.div>
          ))}
        </div>

        {/* Comparison table */}
        <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}>
          <h2 className="text-xl font-bold mb-6 text-center">Full comparison</h2>
          <div className="overflow-x-auto rounded-xl border border-border/60">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/60 bg-muted/40">
                  <th className="text-left px-5 py-3 font-medium text-muted-foreground">Feature</th>
                  {["Free", "Starter", "Pro", "Business"].map((h) => (
                    <th key={h} className="text-center px-4 py-3 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row, i) => (
                  <tr key={i} className={`border-b border-border/40 ${i % 2 === 0 ? "bg-card" : "bg-muted/10"}`}>
                    <td className="px-5 py-3 text-muted-foreground">{row.label}</td>
                    {[row.free, row.starter, row.pro, row.biz].map((val, j) => (
                      <td key={j} className={`text-center px-4 py-3 ${val === "—" ? "text-muted-foreground/40" : val === "✓" ? "text-primary font-bold" : "text-foreground font-medium"}`}>
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* CTA */}
        <motion.div
          variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
          className="mt-16 text-center"
        >
          <p className="text-muted-foreground mb-4">Questions? We're here to help.</p>
          <a href={`${basePath}/sign-up`}>
            <Button size="lg" className="px-10 h-12 text-base">
              Start for Free — No card required
            </Button>
          </a>
        </motion.div>
      </div>

      {/* Footer */}
      <footer className="border-t border-border/40 py-8 mt-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
              <Brain className="w-3.5 h-3.5 text-primary-foreground" />
            </div>
            <span className="font-bold text-sm">FileMind AI</span>
          </div>
          <p className="text-xs text-muted-foreground/60">© {new Date().getFullYear()} FileMind AI · All rights reserved</p>
        </div>
      </footer>
    </div>
  );
}
