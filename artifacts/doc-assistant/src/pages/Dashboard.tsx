import React from "react";
import { Link } from "wouter";
import { useGetStats, useGetRecentActivity } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, Database, Activity, MessagesSquare } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetStats();
  const { data: activities, isLoading: activitiesLoading } = useGetRecentActivity();

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="p-6 md:p-8 space-y-8 animate-in fade-in zoom-in duration-500">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
        <p className="text-muted-foreground mt-2">System metrics and recent activity.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? <Skeleton className="h-8 w-20" /> : (
              <div className="text-2xl font-bold">{stats?.totalDocuments || 0}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.indexedDocuments || 0} indexed, {stats?.processingDocuments || 0} processing
            </p>
          </CardContent>
        </Card>
        
        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Chunks</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? <Skeleton className="h-8 w-20" /> : (
              <div className="text-2xl font-bold">{stats?.totalChunks || 0}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              Indexed vectors across all docs
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Queries</CardTitle>
            <MessagesSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? <Skeleton className="h-8 w-20" /> : (
              <div className="text-2xl font-bold">{stats?.totalQueries || 0}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              AI requests processed
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Storage Used</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {statsLoading ? <Skeleton className="h-8 w-20" /> : (
              <div className="text-2xl font-bold">{formatBytes(stats?.storageUsedBytes || 0)}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              Physical file storage
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-4 bg-card">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activitiesLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : (
              <div className="space-y-8">
                {activities?.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No recent activity.</p>
                ) : (
                  activities?.map((item) => (
                    <div key={item.id} className="flex items-center">
                      <div className="space-y-1">
                        <p className="text-sm font-medium leading-none">
                          {item.type === 'upload' ? 'Uploaded' : item.type === 'query' ? 'Queried' : item.type === 'reindex' ? 'Re-indexed' : 'Deleted'} 
                          {item.documentName ? ` ${item.documentName}` : ''}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {item.description}
                        </p>
                      </div>
                      <div className="ml-auto text-xs text-muted-foreground">
                        {new Date(item.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-3 bg-card">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Link href="/documents">
              <div className="flex items-center gap-3 p-3 rounded-md border border-border hover:bg-muted transition-colors cursor-pointer group">
                <div className="h-9 w-9 rounded bg-primary/10 flex items-center justify-center group-hover:bg-primary/20">
                  <FileText className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-medium text-sm">Upload Document</div>
                  <div className="text-xs text-muted-foreground">Add new files to the index</div>
                </div>
              </div>
            </Link>
            <Link href="/chat">
              <div className="flex items-center gap-3 p-3 rounded-md border border-border hover:bg-muted transition-colors cursor-pointer group">
                <div className="h-9 w-9 rounded bg-primary/10 flex items-center justify-center group-hover:bg-primary/20">
                  <MessagesSquare className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <div className="font-medium text-sm">New Session</div>
                  <div className="text-xs text-muted-foreground">Start a chat with your docs</div>
                </div>
              </div>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}