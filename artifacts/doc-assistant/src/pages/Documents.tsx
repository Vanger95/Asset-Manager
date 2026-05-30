import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";
import { DOCUMENTS_QUERY_KEY, STATS_QUERY_KEY } from "@/lib/query-keys";
import { UploadDocumentArea } from "@/components/UploadDocumentArea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, MoreHorizontal, RefreshCw, Trash2, File, FileCode, FileSpreadsheet } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";

export default function Documents() {
  const queryClient = useQueryClient();

  const { data: documents, isLoading } = useQuery({
    queryKey: DOCUMENTS_QUERY_KEY,
    queryFn: () => authFetch("/api/documents").then((r) => r.json()),
    refetchInterval: (query) => {
      const docs = query.state.data as any[];
      return docs?.some((d) => d.status === "processing") ? 3000 : false;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => authFetch(`/api/documents/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "Document deleted" });
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: STATS_QUERY_KEY });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });

  const reindexMutation = useMutation({
    mutationFn: (id: number) => authFetch(`/api/documents/${id}/reindex`, { method: "POST" }).then((r) => r.json()),
    onSuccess: () => {
      toast({ title: "Re-indexing started" });
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEY });
    },
    onError: () => toast({ title: "Failed to re-index", variant: "destructive" }),
  });

  const getFileIcon = (type: string) => {
    if (type === "pdf") return <FileText className="h-4 w-4 text-red-500" />;
    if (type === "csv" || type === "xlsx" || type === "xls") return <FileSpreadsheet className="h-4 w-4 text-green-500" />;
    if (type === "txt") return <FileCode className="h-4 w-4 text-blue-500" />;
    return <File className="h-4 w-4 text-muted-foreground" />;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "indexed":    return <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 border-emerald-500/20">Indexed</Badge>;
      case "processing": return <Badge variant="secondary" className="bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 border-blue-500/20">Processing</Badge>;
      case "failed":     return <Badge variant="destructive">Failed</Badge>;
      default:           return <Badge variant="outline">Pending</Badge>;
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Documents</h1>
        <p className="text-muted-foreground mt-2">Manage your knowledge base files.</p>
      </div>

      <UploadDocumentArea />

      <Card className="bg-card border-border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="w-[300px]">Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Chunks</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-8 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : !documents || documents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  No documents uploaded yet.
                </TableCell>
              </TableRow>
            ) : (
              documents.map((doc: any) => (
                <TableRow key={doc.id} className="border-border hover:bg-muted/50 group">
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded bg-muted">{getFileIcon(doc.fileType)}</div>
                      <span className="truncate max-w-[200px] block" title={doc.name}>{doc.name}</span>
                    </div>
                  </TableCell>
                  <TableCell>{getStatusBadge(doc.status)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatBytes(doc.fileSize)}</TableCell>
                  <TableCell className="text-muted-foreground">{doc.chunkCount || "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{new Date(doc.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-popover border-border">
                        <DropdownMenuItem onClick={() => reindexMutation.mutate(doc.id)} className="cursor-pointer">
                          <RefreshCw className="mr-2 h-4 w-4 text-muted-foreground" />
                          <span>Re-index</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => deleteMutation.mutate(doc.id)} className="text-destructive focus:text-destructive cursor-pointer">
                          <Trash2 className="mr-2 h-4 w-4" />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
