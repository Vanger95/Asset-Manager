import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles, FileSearch, AlertTriangle, ListTodo,
  BarChart2, GitCompare, FileOutput, Loader2, Check,
  ChevronDown, ChevronUp, X, Copy, CheckCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Tool {
  id: string;
  icon: React.ElementType;
  title: string;
  desc: string;
  maxDocs: number;
  color: string;
}

const TOOLS: Tool[] = [
  {
    id: "summarise",
    icon: FileSearch,
    title: "Summarise",
    desc: "Get an executive summary, key points, and conclusions from your document(s).",
    maxDocs: 3,
    color: "text-blue-400",
  },
  {
    id: "key-points",
    icon: Check,
    title: "Extract Key Points",
    desc: "Pull out all important facts, figures, dates, and critical information.",
    maxDocs: 3,
    color: "text-emerald-400",
  },
  {
    id: "find-risks",
    icon: AlertTriangle,
    title: "Find Risks",
    desc: "Identify critical, moderate, and minor risks with mitigation recommendations.",
    maxDocs: 3,
    color: "text-red-400",
  },
  {
    id: "extract-actions",
    icon: ListTodo,
    title: "Extract Action Items",
    desc: "List every task, commitment, deadline, and responsibility in your documents.",
    maxDocs: 3,
    color: "text-amber-400",
  },
  {
    id: "analyse-data",
    icon: BarChart2,
    title: "Analyse Data",
    desc: "Analyse spreadsheets and reports for statistics, trends, and business insights.",
    maxDocs: 2,
    color: "text-violet-400",
  },
  {
    id: "compare",
    icon: GitCompare,
    title: "Compare Files",
    desc: "Compare two or more documents to find similarities, differences, and conflicts.",
    maxDocs: 5,
    color: "text-cyan-400",
  },
  {
    id: "generate-report",
    icon: FileOutput,
    title: "Generate Report",
    desc: "Create a complete professional business report from your documents.",
    maxDocs: 3,
    color: "text-pink-400",
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.4, delay: i * 0.06 } }),
};

function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard.writeText(text);
}

export default function AITools() {
  const { data: allDocs } = useQuery({
    queryKey: ["documents"],
    queryFn: () => authFetch("/api/documents").then((r) => r.json()),
  });
  const { toast } = useToast();

  const indexedDocs = (allDocs ?? []).filter((d) => d.status === "indexed");

  const [selectedTool, setSelectedTool] = useState<Tool | null>(null);
  const [selectedDocIds, setSelectedDocIds] = useState<number[]>([]);
  const [customPrompt, setCustomPrompt] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<{ text: string; docNames: string[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showDocPicker, setShowDocPicker] = useState(false);

  const selectTool = (tool: Tool) => {
    setSelectedTool(tool);
    setSelectedDocIds([]);
    setResult(null);
    setCustomPrompt("");
    setShowDocPicker(false);
  };

  const toggleDoc = (id: number) => {
    if (selectedDocIds.includes(id)) {
      setSelectedDocIds((prev) => prev.filter((x) => x !== id));
    } else if (selectedTool && selectedDocIds.length < selectedTool.maxDocs) {
      setSelectedDocIds((prev) => [...prev, id]);
    }
  };

  const runTool = async () => {
    if (!selectedTool || selectedDocIds.length === 0) return;
    setIsRunning(true);
    setResult(null);
    try {
      const resp = await authFetch("/api/ai/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool: selectedTool.id,
          documentIds: selectedDocIds,
          customPrompt: customPrompt.trim() || undefined,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error ?? `HTTP ${resp.status}`);
      }
      const data = await resp.json();
      setResult({ text: data.result, docNames: data.documentNames });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setIsRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    await copyToClipboard(result.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2.5">
          <Sparkles className="w-7 h-7 text-primary" />
          AI Tools
        </h1>
        <p className="text-muted-foreground mt-2">
          One-click AI analysis on your documents — no prompting required.
        </p>
      </div>

      {/* Tool grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {TOOLS.map((tool, i) => (
          <motion.div
            key={tool.id}
            variants={fadeUp} initial="hidden" animate="visible" custom={i}
          >
            <Card
              onClick={() => selectTool(tool)}
              className={`cursor-pointer transition-all hover:border-primary/50 hover:shadow-md ${
                selectedTool?.id === tool.id
                  ? "border-primary ring-1 ring-primary/30 bg-primary/5"
                  : "bg-card border-border/60"
              }`}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className={`w-9 h-9 rounded-lg bg-muted flex items-center justify-center ${tool.color}`}>
                    <tool.icon className="w-4.5 h-4.5" />
                  </div>
                  {selectedTool?.id === tool.id && (
                    <div className="w-5 h-5 rounded-full bg-primary flex items-center justify-center">
                      <Check className="w-3 h-3 text-primary-foreground" />
                    </div>
                  )}
                </div>
                <CardTitle className="text-sm font-semibold mt-2">{tool.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{tool.desc}</p>
                <p className="text-xs text-muted-foreground/60 mt-2">Up to {tool.maxDocs} doc{tool.maxDocs > 1 ? "s" : ""}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Config panel — shown when tool is selected */}
      {selectedTool && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border/60 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold flex items-center gap-2">
              <selectedTool.icon className={`w-4 h-4 ${selectedTool.color}`} />
              {selectedTool.title}
            </h2>
            <Button variant="ghost" size="icon" onClick={() => setSelectedTool(null)}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Document picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">
                Select documents{" "}
                <span className="text-muted-foreground font-normal">
                  ({selectedDocIds.length}/{selectedTool.maxDocs} selected)
                </span>
              </label>
              <Button
                variant="ghost" size="sm"
                className="text-xs h-7 px-2"
                onClick={() => setShowDocPicker(!showDocPicker)}
              >
                {showDocPicker ? <ChevronUp className="w-3.5 h-3.5 mr-1" /> : <ChevronDown className="w-3.5 h-3.5 mr-1" />}
                {showDocPicker ? "Hide" : "Choose"}
              </Button>
            </div>

            {selectedDocIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {selectedDocIds.map((id) => {
                  const doc = indexedDocs.find((d) => d.id === id);
                  return doc ? (
                    <Badge key={id} variant="secondary" className="text-xs gap-1.5">
                      {doc.name}
                      <button onClick={() => toggleDoc(id)} className="hover:text-destructive">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ) : null;
                })}
              </div>
            )}

            {showDocPicker && (
              <div className="border border-border/60 rounded-lg divide-y divide-border/40 max-h-52 overflow-y-auto">
                {indexedDocs.length === 0 ? (
                  <p className="text-sm text-muted-foreground p-4">
                    No indexed documents. Upload and index files in the{" "}
                    <a href={`${basePath}/documents`} className="text-primary hover:underline">Documents</a> page first.
                  </p>
                ) : (
                  indexedDocs.map((doc) => {
                    const selected = selectedDocIds.includes(doc.id);
                    const atLimit = !selected && selectedDocIds.length >= selectedTool.maxDocs;
                    return (
                      <label
                        key={doc.id}
                        className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                          selected
                            ? "bg-primary/5"
                            : atLimit
                            ? "opacity-40 cursor-not-allowed"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={atLimit}
                          onChange={() => toggleDoc(doc.id)}
                          className="accent-primary"
                        />
                        <span className="text-sm flex-1 truncate">{doc.name}</span>
                        <span className="text-xs text-muted-foreground uppercase">{doc.fileType}</span>
                      </label>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Optional custom instruction */}
          <div>
            <label className="text-sm font-medium mb-1.5 block">
              Custom instruction{" "}
              <span className="text-muted-foreground font-normal text-xs">(optional)</span>
            </label>
            <Textarea
              placeholder="Add specific focus, context, or instructions for the AI..."
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              rows={2}
              className="resize-none text-sm"
            />
          </div>

          <Button
            onClick={runTool}
            disabled={selectedDocIds.length === 0 || isRunning}
            className="w-full sm:w-auto"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Running {selectedTool.title}…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 mr-2" />
                Run {selectedTool.title}
              </>
            )}
          </Button>
        </motion.div>
      )}

      {/* Result */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border/60 rounded-xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3 border-b border-border/60 bg-muted/20">
            <div className="flex items-center gap-2">
              {selectedTool && <selectedTool.icon className={`w-4 h-4 ${selectedTool.color}`} />}
              <span className="text-sm font-semibold">{selectedTool?.title} Result</span>
              <div className="flex gap-1 ml-1">
                {result.docNames.map((name, i) => (
                  <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>
                ))}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={handleCopy} className="text-xs h-7 px-2 gap-1.5">
              {copied ? <CheckCheck className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied!" : "Copy"}
            </Button>
          </div>
          <div className="p-6">
            <pre className="whitespace-pre-wrap text-sm text-foreground/90 leading-relaxed font-sans">
              {result.text}
            </pre>
          </div>
        </motion.div>
      )}
    </div>
  );
}
