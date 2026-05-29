import { cn } from "@/lib/utils";

interface ScoreBadgeProps {
  score: number;
  className?: string;
}

export function ScoreBadge({ score, className }: ScoreBadgeProps) {
  let colorClass = "";
  
  if (score >= 75) {
    colorClass = "bg-success/20 text-success border-success/30";
  } else if (score >= 50) {
    colorClass = "bg-warning/20 text-warning border-warning/30";
  } else {
    colorClass = "bg-destructive/20 text-destructive border-destructive/30";
  }

  return (
    <div className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border", colorClass, className)}>
      {score}%
    </div>
  );
}
