import { STATUS_LABEL, type ReservationStatus } from "@/lib/florida";
import { cn } from "@/lib/utils";

const TONE: Record<ReservationStatus, string> = {
  pending: "bg-warning-soft text-warning-foreground",
  confirmed: "bg-accent text-accent-foreground",
  checked_in: "bg-success-soft text-success",
  completed: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
  no_show: "bg-destructive-soft text-destructive",
};

export function StatusBadge({ status, className }: { status: ReservationStatus; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold", TONE[status], className)}>
      {STATUS_LABEL[status]}
    </span>
  );
}
