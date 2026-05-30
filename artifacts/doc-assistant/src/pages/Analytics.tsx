import React from "react";
import { useQuery } from "@tanstack/react-query";
import { authFetch } from "@/lib/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, MessageSquare, AlertCircle } from "lucide-react";

export default function Analytics() {
  const { data: history, isLoading } = useQuery({
    queryKey: ["query-history"],
    queryFn: () => authFetch("/api/analytics/query-history").then((r) => r.json()),
  });

  const getConfidenceBadge = (score: number | null | undefined) => {
    if (score === null || score === undefined)
      return <Badge variant="outline" className="text-muted-foreground">Unknown</Badge>;
    if (score >= 0.8)
      return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20"><CheckCircle2 className="w-3 h-3 mr-1" /> High</Badge>;
    if (score >= 0.5)
      return <Badge variant="outline" className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20"><CheckCircle2 className="w-3 h-3 mr-1" /> Med</Badge>;
    return <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/20"><AlertCircle className="w-3 h-3 mr-1" /> Low</Badge>;
  };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Analytics</h1>
        <p className="text-muted-foreground mt-2">Query history and confidence metrics.</p>
      </div>
      <Card className="bg-card border-border overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Queries</CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="w-[40%]">Question</TableHead>
              <TableHead>Session</TableHead>
              <TableHead>Confidence</TableHead>
              <TableHead>Sources Used</TableHead>
              <TableHead className="text-right">Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-full" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-12" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24 ml-auto" /></TableCell>
                </TableRow>
              ))
            ) : !history || history.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  No queries run yet.
                </TableCell>
              </TableRow>
            ) : (
              history.map((item: any) => (
                <TableRow key={item.id} className="border-border hover:bg-muted/50">
                  <TableCell className="font-medium">
                    <span className="line-clamp-2" title={item.question}>{item.question}</span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <MessageSquare className="w-3 h-3 mr-1.5" />
                      <span className="truncate max-w-[150px]">{item.sessionTitle}</span>
                    </div>
                  </TableCell>
                  <TableCell>{getConfidenceBadge(item.confidenceScore)}</TableCell>
                  <TableCell className="text-muted-foreground">{item.sourceCount || 0}</TableCell>
                  <TableCell className="text-right text-muted-foreground text-sm">
                    {new Date(item.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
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
