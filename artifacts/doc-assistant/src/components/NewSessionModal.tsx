import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";
import { DOCUMENTS_QUERY_KEY, SESSIONS_QUERY_KEY } from "@/lib/query-keys";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useLocation } from "wouter";
import { toast } from "@/hooks/use-toast";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileText, Loader2 } from "lucide-react";
import { useQueryClient as useQC } from "@tanstack/react-query";

export function NewSessionModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

  const [title, setTitle] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<number[]>([]);

  const { data: documents, isLoading } = useQuery({
    queryKey: DOCUMENTS_QUERY_KEY,
    queryFn: () => authFetch("/api/documents").then((r) => r.json()),
    enabled: open,
  });

  const indexedDocs = (documents || []).filter((d: any) => d.status === "indexed");

  const createMutation = useMutation({
    mutationFn: (body: { title: string; documentIds: number[] }) =>
      authFetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((r) => r.json()),
    onSuccess: (session) => {
      toast({ title: "Session created" });
      queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
      onOpenChange(false);
      setTitle("");
      setSelectedDocs([]);
      setLocation(`/chat/${session.id}`);
    },
    onError: (err: any) => {
      toast({ title: "Failed to create", description: err.message, variant: "destructive" });
    },
  });

  const handleCreate = () => {
    if (selectedDocs.length === 0) {
      toast({ title: "Select documents", description: "You must select at least one indexed document.", variant: "destructive" });
      return;
    }
    createMutation.mutate({ title: title || "New Session", documentIds: selectedDocs });
  };

  const toggleDoc = (id: number) => {
    setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px] bg-card border-border text-foreground">
        <DialogHeader>
          <DialogTitle>New Chat Session</DialogTitle>
        </DialogHeader>
        <div className="grid gap-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Session Title (Optional)</Label>
            <Input
              id="title"
              placeholder="e.g. Q3 Financial Review"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-input border-border focus-visible:ring-primary"
            />
          </div>
          <div className="space-y-3">
            <Label>Select Context Documents</Label>
            <ScrollArea className="h-[200px] border border-border rounded-md p-4 bg-muted/20">
              {isLoading ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : indexedDocs.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No indexed documents available. Upload and index documents first.</p>
              ) : (
                <div className="space-y-3">
                  {indexedDocs.map((doc: any) => (
                    <div key={doc.id} className="flex items-center space-x-3">
                      <Checkbox
                        id={`doc-${doc.id}`}
                        checked={selectedDocs.includes(doc.id)}
                        onCheckedChange={() => toggleDoc(doc.id)}
                        className="data-[state=checked]:bg-primary"
                      />
                      <label
                        htmlFor={`doc-${doc.id}`}
                        className="text-sm font-medium leading-none cursor-pointer flex items-center gap-2 hover:text-primary transition-colors"
                      >
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="truncate max-w-[250px] block">{doc.name}</span>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="border-border">Cancel</Button>
          <Button
            onClick={handleCreate}
            disabled={createMutation.isPending || selectedDocs.length === 0}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {createMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Start Chat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
