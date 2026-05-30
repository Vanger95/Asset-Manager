import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, AlertCircle } from "lucide-react";
import { useUploadDocumentForm } from "@/lib/use-upload";
import { useQueryClient } from "@tanstack/react-query";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/hooks/use-toast";
import { DOCUMENTS_QUERY_KEY } from "@/lib/query-keys";

export { DOCUMENTS_QUERY_KEY };

export function UploadDocumentArea() {
  const { uploadFile, isUploading } = useUploadDocumentForm();
  const queryClient = useQueryClient();
  const [uploadProgress, setUploadProgress] = useState(0);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    const file = acceptedFiles[0];

    const validTypes = [
      "application/pdf",
      "text/csv",
      "text/plain",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (!validTypes.includes(file.type)) {
      toast({ title: "Invalid file type", description: "Only PDF, CSV, TXT, DOCX, and XLSX are supported.", variant: "destructive" });
      return;
    }

    try {
      setUploadProgress(10);
      const interval = setInterval(() => setUploadProgress((p) => Math.min(p + 10, 90)), 200);
      await uploadFile(file);
      clearInterval(interval);
      setUploadProgress(100);
      toast({ title: "Document uploaded", description: "Processing started." });
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_QUERY_KEY });
      setTimeout(() => setUploadProgress(0), 2000);
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
      setUploadProgress(0);
    }
  }, [uploadFile, queryClient]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, disabled: isUploading, multiple: false });

  return (
    <div
      {...getRootProps()}
      className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center text-center transition-all cursor-pointer mb-8
        ${isDragActive ? "border-primary bg-primary/5 scale-[1.01]" : "border-border bg-card hover:bg-muted/50"}
        ${isUploading ? "opacity-50 pointer-events-none" : ""}
      `}
    >
      <input {...getInputProps()} />
      <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
        <UploadCloud className="h-8 w-8 text-primary" />
      </div>
      <h3 className="text-lg font-semibold mb-2">Drop a document here or click to browse</h3>
      <p className="text-sm text-muted-foreground mb-6">Supports PDF, CSV, TXT, DOCX, XLSX (Max 10MB)</p>
      {isUploading && (
        <div className="w-full max-w-md space-y-2">
          <Progress value={uploadProgress} className="h-2" />
          <p className="text-xs text-muted-foreground">Uploading and indexing...</p>
        </div>
      )}
    </div>
  );
}
