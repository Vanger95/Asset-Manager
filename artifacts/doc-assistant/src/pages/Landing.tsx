import React, { useState } from "react";
import { Link } from "wouter";
import { Show } from "@clerk/react";
import { motion } from "framer-motion";
import {
  FileText, MessageSquare, Zap, Shield, BarChart2, Quote,
  ChevronDown, ChevronRight, Check, Brain, Table2, Sparkles,
  Building2, Users, Scale, BookOpen, Home, Briefcase,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.08, ease: "easeOut" },
  }),
};

const FEATURES = [
  {
    icon: MessageSquare,
    title: "Chat Across Files",
    desc: "Ask questions spanning multiple documents at once. Get a single coherent answer drawn from all your files.",
  },
  {
    icon: Quote,
    title: "Source Citations",
    desc: "Every answer links back to the exact page, row, or paragraph it came from. No more guessing.",
  },
  {
    icon: Sparkles,
    title: "AI Tools Suite",
    desc: "Summarise, find risks, extract actions, compare documents, and generate reports — one click.",
  },
  {
    icon: Table2,
    title: "Spreadsheet Analysis",
    desc: "Ask questions against CSV and Excel files. FileMind understands rows, columns, and data patterns.",
  },
  {
    icon: BarChart2,
    title: "Confidence Scores",
    desc: "Each answer includes a confidence rating so you know how strongly the documents support it.",
  },
  {
    icon: Shield,
    title: "Secure & Private",
    desc: "Your files never leave your account. AES-256 encryption, workspace isolation, and GDPR-ready delete.",
  },
];

const USE_CASES = [
  { icon: Building2, label: "Accountants", desc: "Query financial reports, tax filings, and statements instantly." },
  { icon: Users, label: "HR Teams", desc: "Screen CVs, compare candidates, analyse policies at speed." },
  { icon: Scale, label: "Law Firms", desc: "Search contracts, extract clauses, find risks in legal documents." },
  { icon: Briefcase, label: "Consultants", desc: "Analyse client reports and generate insights in minutes." },
  { icon: Home, label: "Property Managers", desc: "Search leases, maintenance logs, and compliance documents." },
  { icon: BookOpen, label: "Training Teams", desc: "Instantly query training materials, handbooks, and compliance docs." },
];

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "/month",
    features: ["10 file uploads", "50 AI questions/month", "1 workspace", "PDF, DOCX, CSV, XLSX, TXT"],
    cta: "Start Free",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
  {
    name: "Starter",
    price: "$19",
    period: "/month",
    features: ["100 file uploads", "500 AI questions/month", "1 workspace", "Source citations", "All file types"],
    cta: "Get Starter",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$49",
    period: "/month",
    features: [
      "1,000 file uploads",
      "5,000 AI questions/month",
      "3 workspaces",
      "Analytics dashboard",
      "AI Tools suite",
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
    features: [
      "Unlimited file uploads",
      "20,000 AI questions/month",
      "10 workspaces",
      "Team members",
      "Export reports",
      "Priority support",
    ],
    cta: "Get Business",
    href: `${basePath}/sign-up`,
    highlighted: false,
  },
];

const FAQS = [
  {
    q: "What file types does FileMind AI support?",
    a: "FileMind AI supports PDF, DOCX (Word), TXT, CSV, and XLSX (Excel) files. More formats are coming soon.",
  },
  {
    q: "How accurate are the AI answers?",
    a: "Each answer is backed by your actual documents and includes a confidence score. FileMind cites the exact source — page number, row, or paragraph — so you can verify instantly.",
  },
  {
    q: "Can I ask questions across multiple files at once?",
    a: "Yes. You can create a chat session with multiple files selected and ask questions that span all of them in a single answer.",
  },
  {
    q: "Is my data secure?",
    a: "Absolutely. Files are stored with AES-256 encryption. Each user's data is isolated by workspace. You can permanently delete all your data at any time — GDPR-compliant.",
  },
  {
    q: "Can I cancel my subscription at any time?",
    a: "Yes, you can cancel anytime from the Billing page. You'll keep access until the end of your billing period.",
  },
  {
    q: "What are AI Tools?",
    a: "AI Tools are one-click document operations: Summarise, Find Risks, Extract Action Items, Compare Files, Analyse Data, and Generate Reports — without needing to write a prompt.",
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="border border-border/60 rounded-xl overflow-hidden cursor-pointer"
      onClick={() => setOpen(!open)}
    >
      <div className="flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors">
        <span className="font-medium text-sm text-foreground">{q}</span>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </div>
      {open && (
        <div className="px-5 pb-4 text-sm text-muted-foreground border-t border-border/40 pt-3">
          {a}
        </div>
      )}
    </div>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Redirect signed-in users */}
      <Show when="signed-in">
        <meta httpEquiv="refresh" content={`0;url=${basePath}/dashboard`} />
      </Show>

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Brain className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-bold text-base">FileMind AI</span>
          </div>
          <nav className="hidden sm:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <a href="#use-cases" className="hover:text-foreground transition-colors">Use Cases</a>
            <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
          </nav>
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

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-primary/3 pointer-events-none" />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-20 pb-24 text-center">
          <motion.div variants={fadeUp} initial="hidden" animate="visible" custom={0}>
            <Badge variant="outline" className="mb-6 text-xs px-3 py-1 border-primary/30 text-primary bg-primary/5">
              <Zap className="w-3 h-3 mr-1.5" /> Powered by GPT-4o-mini
            </Badge>
          </motion.div>

          <motion.h1
            variants={fadeUp} initial="hidden" animate="visible" custom={1}
            className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.1] mb-6"
          >
            Chat With Every
            <br />
            <span className="text-primary">Business File</span>
          </motion.h1>

          <motion.p
            variants={fadeUp} initial="hidden" animate="visible" custom={2}
            className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10"
          >
            Upload PDFs, spreadsheets, contracts, policies, and reports. Ask questions
            and get instant answers with exact source citations.
          </motion.p>

          <motion.div
            variants={fadeUp} initial="hidden" animate="visible" custom={3}
            className="flex flex-col sm:flex-row gap-3 justify-center"
          >
            <a href={`${basePath}/sign-up`}>
              <Button size="lg" className="text-base px-8 h-12 w-full sm:w-auto">
                Start for Free <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </a>
            <a href="#features">
              <Button variant="outline" size="lg" className="text-base px-8 h-12 w-full sm:w-auto">
                See Features
              </Button>
            </a>
          </motion.div>

          <motion.p
            variants={fadeUp} initial="hidden" animate="visible" custom={4}
            className="mt-4 text-xs text-muted-foreground/70"
          >
            Free plan available · No credit card required
          </motion.p>

          {/* Hero mockup */}
          <motion.div
            variants={fadeUp} initial="hidden" animate="visible" custom={5}
            className="mt-16 max-w-3xl mx-auto rounded-2xl border border-border/60 bg-card/60 backdrop-blur-sm overflow-hidden shadow-2xl"
          >
            <div className="bg-muted/40 border-b border-border/40 px-4 py-3 flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-red-500/40" />
              <div className="w-3 h-3 rounded-full bg-yellow-500/40" />
              <div className="w-3 h-3 rounded-full bg-green-500/40" />
              <span className="text-xs text-muted-foreground ml-2">FileMind AI — Chat</span>
            </div>
            <div className="p-6 space-y-4 text-left">
              <div className="flex gap-3">
                <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <Users className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="bg-muted/60 rounded-xl rounded-tl-sm px-4 py-2.5 text-sm max-w-xs">
                  What are the key risks in the Q3 supplier contract?
                </div>
              </div>
              <div className="flex gap-3 justify-end">
                <div className="bg-primary/10 border border-primary/20 rounded-xl rounded-tr-sm px-4 py-2.5 text-sm max-w-sm">
                  <p className="text-foreground mb-2">I found 3 key risks in <span className="text-primary font-medium">Q3_Supplier_Contract.pdf</span>:</p>
                  <p className="text-muted-foreground text-xs">1. Liability cap insufficient (§4.2, p.7)<br />2. 90-day termination notice required (§8.1, p.12)<br />3. No SLA penalty clause (§6.3, p.10)</p>
                  <div className="mt-2 pt-2 border-t border-primary/10 text-xs text-primary/70">
                    Confidence: High · 3 sources cited
                  </div>
                </div>
                <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
                  <Brain className="w-3.5 h-3.5 text-primary" />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Problem */}
      <section className="bg-muted/20 border-y border-border/40 py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
            className="text-center mb-14"
          >
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Stop wasting hours searching documents</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Business teams lose an average of 2+ hours a day hunting through files for answers they need right now.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-3 gap-6">
            {[
              { icon: FileText, title: "Files buried everywhere", desc: "Contracts, reports, policies scattered across drives and inboxes — impossible to search effectively." },
              { icon: MessageSquare, title: "No way to ask questions", desc: "Ctrl+F only finds exact matches. You can't ask 'what are the payment terms?' across 10 PDFs at once." },
              { icon: BarChart2, title: "Key insights missed", desc: "Analysts spend more time reading than thinking. Critical data hides in rows 847 of a spreadsheet." },
            ].map((item, i) => (
              <motion.div
                key={i} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i}
                className="bg-card border border-border/60 rounded-xl p-6"
              >
                <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center mb-4">
                  <item.icon className="w-5 h-5 text-destructive" />
                </div>
                <h3 className="font-semibold mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
            className="text-center mb-16"
          >
            <Badge variant="outline" className="mb-4 text-xs border-primary/30 text-primary bg-primary/5">Features</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Everything you need to work smarter</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              FileMind AI gives you a complete toolkit for querying, analysing, and extracting value from any business document.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, i) => (
              <motion.div
                key={i} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i % 3}
                className="bg-card border border-border/60 rounded-xl p-6 hover:border-primary/30 transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                  <f.icon className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases */}
      <section id="use-cases" className="bg-muted/20 border-y border-border/40 py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
            className="text-center mb-16"
          >
            <Badge variant="outline" className="mb-4 text-xs border-primary/30 text-primary bg-primary/5">Use Cases</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Built for every business team</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              From accountants to law firms, FileMind AI helps any team that works with documents.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {USE_CASES.map((uc, i) => (
              <motion.div
                key={i} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i % 3}
                className="bg-card border border-border/60 rounded-xl p-5 flex gap-4 hover:border-primary/30 transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <uc.icon className="w-4.5 h-4.5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm mb-1">{uc.label}</h3>
                  <p className="text-xs text-muted-foreground">{uc.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
            className="text-center mb-16"
          >
            <Badge variant="outline" className="mb-4 text-xs border-primary/30 text-primary bg-primary/5">Pricing</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Simple, transparent pricing</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">Start free. Upgrade when you need more.</p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((plan, i) => (
              <motion.div
                key={i} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i * 0.5}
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
                  <h3 className="font-bold text-base mb-3">{plan.name}</h3>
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
                  <Button
                    className="w-full"
                    variant={plan.highlighted ? "default" : "outline"}
                    size="sm"
                  >
                    {plan.cta}
                  </Button>
                </a>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-muted/20 border-t border-border/40 py-24">
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          <motion.div
            variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-2xl sm:text-3xl font-bold mb-3">Frequently asked questions</h2>
            <p className="text-muted-foreground">Everything you need to know about FileMind AI.</p>
          </motion.div>
          <div className="space-y-2">
            {FAQS.map((faq, i) => (
              <motion.div key={i} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i * 0.5}>
                <FAQItem {...faq} />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}>
            <h2 className="text-2xl sm:text-3xl font-bold mb-4">Ready to work smarter?</h2>
            <p className="text-muted-foreground mb-8">
              Join thousands of business teams already using FileMind AI to get answers from their documents instantly.
            </p>
            <a href={`${basePath}/sign-up`}>
              <Button size="lg" className="text-base px-10 h-12">
                Start for Free — No card required
              </Button>
            </a>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/40 py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-primary flex items-center justify-center">
              <Brain className="w-3.5 h-3.5 text-primary-foreground" />
            </div>
            <span className="font-bold text-sm">FileMind AI</span>
            <span className="text-xs text-muted-foreground ml-2">Chat with every business file.</span>
          </div>
          <div className="flex gap-5 text-xs text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">Features</a>
            <Link href="/pricing" className="hover:text-foreground transition-colors">Pricing</Link>
            <a href={`${basePath}/sign-in`} className="hover:text-foreground transition-colors">Sign In</a>
            <a href={`${basePath}/sign-up`} className="hover:text-foreground transition-colors">Sign Up</a>
          </div>
          <p className="text-xs text-muted-foreground/60">© {new Date().getFullYear()} FileMind AI</p>
        </div>
      </footer>
    </div>
  );
}
