export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days  = Math.floor(diff / 86_400_000);
  if (mins  < 1)   return "just now";
  if (mins  < 60)  return `${mins}m ago`;
  if (hours < 24)  return `${hours}h ago`;
  if (days  < 7)   return `${days}d ago`;
  return formatDate(iso);
}

export function fileTypeColor(type: string): string {
  const t = type.toLowerCase();
  if (t === "pdf")  return "badge-red";
  if (t === "docx") return "badge-blue";
  if (t === "xlsx") return "badge-green";
  if (t === "csv")  return "badge-green";
  return "badge-gray";
}

export function statusColor(status: string): string {
  if (status === "indexed")    return "badge-green";
  if (status === "processing") return "badge-yellow";
  if (status === "pending")    return "badge-yellow";
  if (status === "failed")     return "badge-red";
  return "badge-gray";
}

export function confidenceLabel(score: number): string {
  if (score >= 0.75) return "High";
  if (score >= 0.45) return "Medium";
  return "Low";
}

export function confidenceColor(score: number): string {
  if (score >= 0.75) return "text-emerald-400";
  if (score >= 0.45) return "text-amber-400";
  return "text-red-400";
}
