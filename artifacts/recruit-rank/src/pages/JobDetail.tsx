import { useState, useRef } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetRrJob, 
  getGetRrJobQueryKey, 
  useListRrCandidates, 
  getListRrCandidatesQueryKey,
  useUploadRrCandidate,
  useDeleteRrJob
} from "@workspace/api-client-react";
import { format } from "date-fns";
import { 
  ArrowLeft, Upload, Search, Filter, MoreVertical, 
  MapPin, DollarSign, Calendar, Trash2, FileText, CheckCircle2, 
  Users
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { ScoreBadge } from "@/components/ScoreBadge";

export default function JobDetail() {
  const [, params] = useRoute("/jobs/:id");
  const jobId = parseInt(params?.id || "0", 10);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [search, setSearch] = useState("");
  const [minScore, setMinScore] = useState([0]);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: job, isLoading: isLoadingJob } = useGetRrJob(jobId, {
    query: { enabled: !!jobId, queryKey: getGetRrJobQueryKey(jobId) }
  });

  const { data: candidates, isLoading: isLoadingCandidates } = useListRrCandidates(
    { jobId },
    { query: { enabled: !!jobId, queryKey: getListRrCandidatesQueryKey({ jobId }) } }
  );

  const uploadCandidate = useUploadRrCandidate({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListRrCandidatesQueryKey({ jobId }) });
        queryClient.invalidateQueries({ queryKey: getGetRrJobQueryKey(jobId) });
        setIsUploadOpen(false);
        toast({ title: "CV Uploaded", description: "The candidate's CV has been uploaded and is being analyzed." });
      },
      onError: () => {
        toast({ title: "Upload Failed", description: "There was an error uploading the CV.", variant: "destructive" });
      }
    }
  });

  const deleteJob = useDeleteRrJob({
    mutation: {
      onSuccess: () => {
        toast({ title: "Job Deleted", description: "The job has been removed successfully." });
        setLocation("/jobs");
      },
      onError: () => {
        toast({ title: "Delete Failed", description: "Failed to delete the job.", variant: "destructive" });
      }
    }
  });

  const handleUploadSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.append("jobId", jobId.toString());
    uploadCandidate.mutate({ data: formData as any });
  };

  const filteredCandidates = candidates?.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(search.toLowerCase()) || 
                          c.email?.toLowerCase().includes(search.toLowerCase());
    const matchesScore = (c.matchScore || 0) >= minScore[0];
    return matchesSearch && matchesScore;
  });

  if (isLoadingJob) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-24" />
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-1/3 mb-2" />
            <Skeleton className="h-4 w-1/4" />
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold mb-2">Job Not Found</h2>
        <p className="text-muted-foreground mb-4">The job you're looking for doesn't exist or has been deleted.</p>
        <Link href="/jobs">
          <Button>Back to Jobs</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href="/jobs" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Jobs
      </Link>

      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-bold tracking-tight">{job.title}</h1>
            <Badge variant={job.status === "active" ? "default" : "secondary"}>
              {job.status}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {job.location && (
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> {job.location}
              </span>
            )}
            {job.salaryRange && (
              <span className="flex items-center gap-1.5">
                <DollarSign className="h-4 w-4" /> {job.salaryRange}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4" /> Created {format(new Date(job.createdAt), "MMM d, yyyy")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Upload className="h-4 w-4" />
                Upload CV
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleUploadSubmit}>
                <DialogHeader>
                  <DialogTitle>Upload Candidate CV</DialogTitle>
                  <DialogDescription>
                    Upload a PDF or DOCX file to analyze a candidate against this job description.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="candidateName">Candidate Name (Optional)</Label>
                    <Input id="candidateName" name="candidateName" placeholder="Extracted automatically if left blank" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="file">Resume File</Label>
                    <Input 
                      id="file" 
                      name="file" 
                      type="file" 
                      accept=".pdf,.doc,.docx" 
                      ref={fileInputRef}
                      required 
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={uploadCandidate.isPending}>
                    {uploadCandidate.isPending ? "Uploading..." : "Upload & Analyze"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={`/jobs/${job.id}/edit`}>Edit Job</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive">
                    <Trash2 className="h-4 w-4 mr-2" /> Delete Job
                  </DropdownMenuItem>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete the job "{job.title}" and all associated candidate data.
                      This action cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction 
                      onClick={() => deleteJob.mutate({ id: jobId })}
                      className="bg-destructive hover:bg-destructive/90"
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Candidates</CardTitle>
              <Badge variant="secondary" className="text-sm">
                {candidates?.length || 0} Total
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-4 mb-6">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search candidates..."
                  className="pl-8"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="w-full sm:w-[200px]">
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs text-muted-foreground flex items-center gap-1">
                    <Filter className="h-3 w-3" /> Min Score
                  </Label>
                  <span className="text-xs font-medium">{minScore[0]}%</span>
                </div>
                <Slider
                  defaultValue={[0]}
                  max={100}
                  step={5}
                  value={minScore}
                  onValueChange={setMinScore}
                />
              </div>
            </div>

            {isLoadingCandidates ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : filteredCandidates?.length === 0 ? (
              <div className="text-center py-12 bg-muted/30 border border-dashed rounded-lg">
                <Users className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
                <h3 className="text-lg font-medium text-foreground">No candidates found</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  {candidates?.length === 0 
                    ? "Upload a CV to start analyzing candidates." 
                    : "Try adjusting your search or score filter."}
                </p>
                {candidates?.length === 0 && (
                  <Button onClick={() => setIsUploadOpen(true)} variant="outline" size="sm">
                    <Upload className="h-4 w-4 mr-2" /> Upload CV
                  </Button>
                )}
              </div>
            ) : (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Candidate</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Top Skills</TableHead>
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
                            {candidate.topSkills?.slice(0, 3).map((skill, i) => (
                              <Badge key={i} variant="secondary" className="text-[10px] font-normal px-1.5 py-0">
                                {skill}
                              </Badge>
                            ))}
                            {(candidate.topSkills?.length || 0) > 3 && (
                              <span className="text-xs text-muted-foreground">+{candidate.topSkills!.length - 3}</span>
                            )}
                          </div>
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

        <Card>
          <CardHeader>
            <CardTitle>Job Description</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none">
              {job.description ? (
                <div className="whitespace-pre-wrap text-sm text-muted-foreground line-clamp-[20]">
                  {job.description}
                </div>
              ) : (
                <p className="text-muted-foreground italic">No description provided.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
