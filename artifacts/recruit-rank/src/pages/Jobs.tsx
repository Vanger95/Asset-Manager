import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useListRrJobs, useCreateRrJob, getListRrJobsQueryKey, RrJob } from "@workspace/api-client-react";
import { format } from "date-fns";
import { Plus, Search, MoreHorizontal, Briefcase, MapPin, DollarSign, Building } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ScoreBadge } from "@/components/ScoreBadge";
import { useToast } from "@/hooks/use-toast";

export default function Jobs() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data: jobs, isLoading } = useListRrJobs({
    query: { queryKey: getListRrJobsQueryKey() }
  });

  const createJob = useCreateRrJob({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListRrJobsQueryKey() });
        setIsCreateOpen(false);
        toast({ title: "Job created", description: "The new job has been created successfully." });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to create job.", variant: "destructive" });
      }
    }
  });

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    createJob.mutate({ data: formData as any });
  };

  const filteredJobs = jobs?.filter(job => 
    job.title.toLowerCase().includes(search.toLowerCase()) || 
    job.location?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Jobs</h1>
          <p className="text-muted-foreground">Manage your hiring pipelines and job descriptions.</p>
        </div>
        
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button className="shrink-0 gap-2">
              <Plus className="h-4 w-4" />
              New Job
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <form onSubmit={handleCreateSubmit}>
              <DialogHeader>
                <DialogTitle>Create New Job</DialogTitle>
                <DialogDescription>
                  Add a new job description to start analyzing candidates against it.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="title">Job Title</Label>
                  <Input id="title" name="title" placeholder="e.g. Senior Frontend Engineer" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="location">Location</Label>
                    <Input id="location" name="location" placeholder="e.g. Remote, NY" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="salaryRange">Salary Range</Label>
                    <Input id="salaryRange" name="salaryRange" placeholder="e.g. $120k - $150k" />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Job Description</Label>
                  <Textarea 
                    id="description" 
                    name="description" 
                    placeholder="Paste the full job description here..." 
                    className="h-32"
                    required
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={createJob.isPending}>
                  {createJob.isPending ? "Creating..." : "Create Job"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center space-x-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search jobs by title or location..."
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <div className="h-5 bg-muted rounded w-2/3 mb-2"></div>
                <div className="h-4 bg-muted rounded w-1/3"></div>
              </CardHeader>
              <CardContent>
                <div className="h-10 bg-muted rounded w-full mb-4"></div>
                <div className="h-4 bg-muted rounded w-1/4"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredJobs?.length === 0 ? (
        <div className="text-center py-12 bg-muted/30 border border-dashed rounded-lg">
          <Briefcase className="mx-auto h-12 w-12 text-muted-foreground/50 mb-4" />
          <h3 className="text-lg font-medium text-foreground">No jobs found</h3>
          <p className="text-sm text-muted-foreground mb-4">
            {search ? "No jobs matched your search." : "You haven't created any jobs yet."}
          </p>
          {!search && (
            <Button onClick={() => setIsCreateOpen(true)} variant="outline">
              Create your first job
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredJobs?.map((job) => (
            <Card key={job.id} className="hover:border-primary/50 transition-colors flex flex-col">
              <CardHeader className="pb-2 flex-row items-start justify-between space-y-0">
                <div className="space-y-1">
                  <CardTitle className="line-clamp-1">
                    <Link href={`/jobs/${job.id}`} className="hover:underline">
                      {job.title}
                    </Link>
                  </CardTitle>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {job.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {job.location}
                      </span>
                    )}
                    {job.salaryRange && (
                      <span className="flex items-center gap-1">
                        <DollarSign className="h-3 w-3" /> {job.salaryRange}
                      </span>
                    )}
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="-mt-1 -mr-2 h-8 w-8">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/jobs/${job.id}`}>View Details</Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col justify-between pt-2">
                <div className="flex items-center justify-between py-3 border-y border-border/50 mb-3">
                  <div className="flex flex-col">
                    <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Candidates</span>
                    <span className="text-xl font-bold">{job.candidateCount}</span>
                  </div>
                  <div className="w-px h-8 bg-border/50"></div>
                  <div className="flex flex-col items-end">
                    <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Avg Score</span>
                    {job.avgScore !== null && job.avgScore !== undefined ? (
                      <ScoreBadge score={Math.round(job.avgScore)} className="mt-1" />
                    ) : (
                      <span className="text-lg font-bold text-muted-foreground">-</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Created {format(new Date(job.createdAt), "MMM d, yyyy")}</span>
                  <Badge variant={job.status === "active" ? "default" : "secondary"}>
                    {job.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
