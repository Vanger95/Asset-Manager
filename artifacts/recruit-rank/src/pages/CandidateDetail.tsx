import { useState } from "react";
import { useRoute, Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetRrCandidate, 
  getGetRrCandidateQueryKey,
  useDeleteRrCandidate,
  useReanalyzeRrCandidate
} from "@workspace/api-client-react";
import { 
  ArrowLeft, Trash2, RefreshCw, Briefcase, Mail, Calendar, 
  CheckCircle2, XCircle, AlertCircle, FileText, ChevronRight
} from "lucide-react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { ScoreRing } from "@/components/ScoreRing";

export default function CandidateDetail() {
  const [, params] = useRoute("/candidates/:id");
  const candidateId = parseInt(params?.id || "0", 10);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const { data: candidate, isLoading } = useGetRrCandidate(candidateId, {
    query: { enabled: !!candidateId, queryKey: getGetRrCandidateQueryKey(candidateId) }
  });

  const deleteCandidate = useDeleteRrCandidate({
    mutation: {
      onSuccess: () => {
        toast({ title: "Candidate Deleted", description: "The candidate has been removed successfully." });
        setLocation(`/jobs/${candidate?.jobId || ""}`);
      },
      onError: () => {
        toast({ title: "Delete Failed", description: "Failed to delete the candidate.", variant: "destructive" });
      }
    }
  });

  const reanalyzeCandidate = useReanalyzeRrCandidate({
    mutation: {
      onSuccess: () => {
        toast({ title: "Analysis Started", description: "The candidate is being re-analyzed." });
        queryClient.invalidateQueries({ queryKey: getGetRrCandidateQueryKey(candidateId) });
      },
      onError: () => {
        toast({ title: "Analysis Failed", description: "Failed to start re-analysis.", variant: "destructive" });
      }
    }
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-24" />
        <div className="grid gap-6 md:grid-cols-3">
          <Card className="md:col-span-1">
            <CardContent className="pt-6">
              <Skeleton className="h-32 w-32 rounded-full mx-auto mb-4" />
              <Skeleton className="h-6 w-3/4 mx-auto mb-2" />
              <Skeleton className="h-4 w-1/2 mx-auto" />
            </CardContent>
          </Card>
          <Card className="md:col-span-2">
            <CardHeader><Skeleton className="h-6 w-1/3" /></CardHeader>
            <CardContent><Skeleton className="h-32 w-full" /></CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!candidate) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold mb-2">Candidate Not Found</h2>
        <p className="text-muted-foreground mb-4">The candidate you're looking for doesn't exist.</p>
        <Link href="/candidates">
          <Button>Back to Candidates</Button>
        </Link>
      </div>
    );
  }

  const isAnalyzed = candidate.status === "analyzed";

  return (
    <div className="space-y-6">
      <Link href={candidate.jobId ? `/jobs/${candidate.jobId}` : "/candidates"} className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to {candidate.jobId ? "Job" : "Candidates"}
      </Link>

      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="text-3xl font-bold tracking-tight">{candidate.name}</h1>
            <Badge variant="outline" className={
              candidate.status === 'analyzed' ? 'border-success text-success' : 
              candidate.status === 'analyzing' ? 'border-warning text-warning animate-pulse' : 
              candidate.status === 'failed' ? 'border-destructive text-destructive' : ''
            }>
              {candidate.status}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {candidate.jobTitle && (
              <Link href={`/jobs/${candidate.jobId}`} className="flex items-center gap-1.5 hover:text-foreground hover:underline">
                <Briefcase className="h-4 w-4" /> {candidate.jobTitle}
              </Link>
            )}
            {candidate.email && (
              <span className="flex items-center gap-1.5">
                <Mail className="h-4 w-4" /> {candidate.email}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4" /> Added {format(new Date(candidate.createdAt), "MMM d, yyyy")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button 
            variant="outline" 
            onClick={() => reanalyzeCandidate.mutate({ id: candidateId })}
            disabled={reanalyzeCandidate.isPending || candidate.status === "analyzing"}
            className="gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${candidate.status === "analyzing" ? "animate-spin" : ""}`} />
            Re-analyze
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="icon">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete the candidate "{candidate.name}" and their CV data.
                  This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction 
                  onClick={() => deleteCandidate.mutate({ id: candidateId })}
                  className="bg-destructive hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Sidebar / Score */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-center">Match Score</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-2 pb-6">
              {candidate.matchScore !== null && candidate.matchScore !== undefined ? (
                <ScoreRing score={Math.round(candidate.matchScore)} size={160} strokeWidth={12} />
              ) : (
                <div className="w-40 h-40 rounded-full border-8 border-muted flex items-center justify-center text-muted-foreground flex-col">
                  <AlertCircle className="h-8 w-8 mb-2" />
                  <span className="text-sm font-medium">N/A</span>
                </div>
              )}
              
              {isAnalyzed && candidate.recommendation && (
                <div className="mt-6 w-full text-center">
                  <Badge variant={
                    candidate.recommendation.includes("Strong") ? "default" :
                    candidate.recommendation.includes("Average") ? "secondary" : "outline"
                  } className="w-full justify-center py-1.5 text-sm">
                    {candidate.recommendation}
                  </Badge>
                </div>
              )}
            </CardContent>
          </Card>

          {isAnalyzed && candidate.matchedSkills && candidate.matchedSkills.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Matched Skills</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {candidate.matchedSkills.map((skill, i) => (
                    <Badge key={i} variant="secondary" className="bg-success/10 text-success hover:bg-success/20">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {isAnalyzed && candidate.missingSkills && candidate.missingSkills.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" /> Missing Critical Skills
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {candidate.missingSkills.map((skill, i) => (
                    <Badge key={i} variant="outline" className="border-destructive/30 text-destructive">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Main Content */}
        <div className="md:col-span-2">
          <Tabs defaultValue="analysis" className="w-full">
            <TabsList className="w-full justify-start border-b rounded-none h-auto p-0 bg-transparent mb-6">
              <TabsTrigger 
                value="analysis" 
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-4 py-2"
              >
                AI Analysis
              </TabsTrigger>
              <TabsTrigger 
                value="cv" 
                className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-4 py-2"
              >
                Full CV
              </TabsTrigger>
            </TabsList>

            <TabsContent value="analysis" className="space-y-6 mt-0">
              {!isAnalyzed ? (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                    {candidate.status === "analyzing" ? (
                      <>
                        <RefreshCw className="h-10 w-10 text-primary animate-spin mb-4" />
                        <h3 className="text-lg font-medium">Analyzing Candidate</h3>
                        <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                          Our AI is currently reading the CV and comparing it against the job description. This usually takes about 10-15 seconds.
                        </p>
                      </>
                    ) : candidate.status === "failed" ? (
                      <>
                        <AlertCircle className="h-10 w-10 text-destructive mb-4" />
                        <h3 className="text-lg font-medium">Analysis Failed</h3>
                        <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                          We couldn't extract data from this CV. Try uploading a different file or re-analyzing.
                        </p>
                      </>
                    ) : (
                      <>
                        <FileText className="h-10 w-10 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-medium">Pending Analysis</h3>
                        <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                          This candidate is queued for analysis.
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {candidate.summary || "No summary available."}
                      </p>
                    </CardContent>
                  </Card>

                  <div className="grid md:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                          <CheckCircle2 className="h-5 w-5 text-success" /> Strengths
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-3">
                          {candidate.strengths?.map((strength, i) => (
                            <li key={i} className="text-sm flex items-start gap-2 text-muted-foreground">
                              <span className="text-success mt-0.5 shrink-0">•</span>
                              <span>{strength}</span>
                            </li>
                          ))}
                          {(!candidate.strengths || candidate.strengths.length === 0) && (
                            <li className="text-sm text-muted-foreground italic">None identified.</li>
                          )}
                        </ul>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                          <XCircle className="h-5 w-5 text-destructive" /> Weaknesses
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-3">
                          {candidate.weaknesses?.map((weakness, i) => (
                            <li key={i} className="text-sm flex items-start gap-2 text-muted-foreground">
                              <span className="text-destructive mt-0.5 shrink-0">•</span>
                              <span>{weakness}</span>
                            </li>
                          ))}
                          {(!candidate.weaknesses || candidate.weaknesses.length === 0) && (
                            <li className="text-sm text-muted-foreground italic">None identified.</li>
                          )}
                        </ul>
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle>Suggested Interview Questions</CardTitle>
                      <CardDescription>Generated specifically to address this candidate's gaps and probe their strengths.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-4">
                        {candidate.interviewQuestions?.map((q, i) => (
                          <li key={i} className="flex gap-4 p-4 rounded-lg bg-muted/50 border border-border">
                            <div className="shrink-0 w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">
                              {i + 1}
                            </div>
                            <p className="text-sm font-medium leading-relaxed mt-0.5">{q}</p>
                          </li>
                        ))}
                        {(!candidate.interviewQuestions || candidate.interviewQuestions.length === 0) && (
                          <li className="text-sm text-muted-foreground italic">No questions generated.</li>
                        )}
                      </ul>
                    </CardContent>
                  </Card>
                </>
              )}
            </TabsContent>

            <TabsContent value="cv" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Extracted CV Text</CardTitle>
                  <CardDescription>Raw text extracted from the uploaded document.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="p-4 bg-muted/30 rounded-md border border-border whitespace-pre-wrap font-mono text-xs text-muted-foreground overflow-auto max-h-[800px]">
                    {candidate.cvText || "No CV text available."}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
