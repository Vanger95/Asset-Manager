import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListRrCandidates, getListRrCandidatesQueryKey, useListRrJobs, getListRrJobsQueryKey } from "@workspace/api-client-react";
import { format } from "date-fns";
import { Search, Filter, Users } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScoreBadge } from "@/components/ScoreBadge";

export default function Candidates() {
  const [, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const [jobFilter, setJobFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data: candidates, isLoading } = useListRrCandidates(undefined, {
    query: { queryKey: getListRrCandidatesQueryKey(undefined) }
  });

  const { data: jobs } = useListRrJobs({
    query: { queryKey: getListRrJobsQueryKey() }
  });

  const filteredCandidates = candidates?.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) || 
                          c.email?.toLowerCase().includes(search.toLowerCase());
    const matchesJob = jobFilter === "all" || c.jobId?.toString() === jobFilter;
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    
    return matchesSearch && matchesJob && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Candidates</h1>
        <p className="text-muted-foreground">View and manage all candidates across your hiring pipelines.</p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>All Candidates</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search candidates by name or email..."
                className="pl-8"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <Select value={jobFilter} onValueChange={setJobFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by Job" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Jobs</SelectItem>
                  {jobs?.map(job => (
                    <SelectItem key={job.id} value={job.id.toString()}>{job.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="Filter by Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="analyzed">Analyzed</SelectItem>
                  <SelectItem value="analyzing">Analyzing</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : filteredCandidates?.length === 0 ? (
            <div className="text-center py-12 bg-muted/30 border border-dashed rounded-lg">
              <Users className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
              <h3 className="text-lg font-medium text-foreground">No candidates found</h3>
              <p className="text-sm text-muted-foreground mb-4">
                {candidates?.length === 0 
                  ? "You haven't uploaded any candidates yet. Go to a job to upload a CV." 
                  : "Try adjusting your search or filters."}
              </p>
              {candidates?.length === 0 && (
                <Link href="/jobs">
                  <Button variant="outline">View Jobs</Button>
                </Link>
              )}
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Candidate</TableHead>
                    <TableHead>Applied For</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Top Skills</TableHead>
                    <TableHead>Applied On</TableHead>
                    <TableHead className="text-right">Match Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCandidates?.map((candidate) => (
                    <TableRow key={candidate.id} className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setLocation(`/candidates/${candidate.id}`)}>
                      <TableCell>
                        <div className="font-medium">{candidate.name}</div>
                        {candidate.email && (
                          <div className="text-xs text-muted-foreground mt-1">{candidate.email}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium">{candidate.jobTitle || "Unknown Job"}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={
                          candidate.status === 'analyzed' ? 'border-success text-success' : 
                          candidate.status === 'analyzing' ? 'border-warning text-warning animate-pulse' : 
                          candidate.status === 'failed' ? 'border-destructive text-destructive' : ''
                        }>
                          {candidate.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {candidate.topSkills?.slice(0, 2).map((skill, i) => (
                            <Badge key={i} variant="secondary" className="text-[10px] font-normal px-1.5 py-0">
                              {skill}
                            </Badge>
                          ))}
                          {(candidate.topSkills?.length || 0) > 2 && (
                            <span className="text-xs text-muted-foreground">+{candidate.topSkills!.length - 2}</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {format(new Date(candidate.createdAt), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell className="text-right">
                        {candidate.matchScore !== null && candidate.matchScore !== undefined ? (
                          <ScoreBadge score={Math.round(candidate.matchScore)} />
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
