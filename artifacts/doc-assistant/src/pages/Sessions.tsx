import React, { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";
import { SESSIONS_QUERY_KEY } from "@/lib/query-keys";
import { NewSessionModal } from "@/components/NewSessionModal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus, MessageSquare, Trash2, Clock, FileText } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";

export default function Sessions() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { data: sessions, isLoading } = useQuery({
    queryKey: SESSIONS_QUERY_KEY,
    queryFn: () => authFetch("/api/sessions").then((r) => r.json()),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => authFetch(`/api/sessions/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast({ title: "Session deleted" });
      queryClient.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.preventDefault();
    e.stopPropagation();
    deleteMutation.mutate(id);
  };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Chat Sessions</h1>
          <p className="text-muted-foreground mt-2">Resume past conversations or start a new one.</p>
        </div>
        <Button onClick={() => setIsModalOpen(true)} className="bg-primary text-primary-foreground">
          <Plus className="mr-2 w-4 h-4" /> New Session
        </Button>
      </div>

      <NewSessionModal open={isModalOpen} onOpenChange={setIsModalOpen} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="bg-card border-border">
              <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
              <CardContent><Skeleton className="h-4 w-1/2" /></CardContent>
              <CardFooter><Skeleton className="h-4 w-1/3" /></CardFooter>
            </Card>
          ))
        ) : sessions?.length === 0 ? (
          <div className="col-span-full py-12 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl text-center space-y-3">
            <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center">
              <MessageSquare className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="text-lg font-medium">No sessions yet</p>
            <p className="text-sm text-muted-foreground max-w-sm">Create a new session to start chatting with your documents.</p>
            <Button variant="outline" onClick={() => setIsModalOpen(true)} className="mt-2">Start your first chat</Button>
          </div>
        ) : (
          sessions?.map((session: any) => (
            <Link key={session.id} href={`/chat/${session.id}`}>
              <Card className="bg-card border-border hover:border-primary/50 transition-colors cursor-pointer group h-full flex flex-col relative overflow-hidden">
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={(e) => handleDelete(e, session.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2 group-hover:text-primary transition-colors">
                    <MessageSquare className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                    <span className="truncate">{session.title}</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 pb-2">
                  <div className="flex flex-col gap-2 mt-2">
                    <div className="flex items-center text-sm text-muted-foreground">
                      <FileText className="h-3.5 w-3.5 mr-2" />
                      {(session.documentIds || []).length} {(session.documentIds || []).length === 1 ? "Document" : "Documents"}
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <MessageSquare className="h-3.5 w-3.5 mr-2" />
                      {session.messageCount || 0} Messages
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="pt-2 border-t border-border mt-auto">
                  <div className="flex items-center text-xs text-muted-foreground w-full">
                    <Clock className="h-3.5 w-3.5 mr-1" />
                    Updated {formatDistanceToNow(new Date(session.updatedAt), { addSuffix: true })}
                  </div>
                </CardFooter>
              </Card>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
