import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="animate-rise flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-10 text-center">
      <div className="relative mb-4 flex size-20 items-center justify-center rounded-full bg-accent">
        <span className="absolute -right-1 top-1 size-4 rounded-full bg-warning/70" aria-hidden />
        <span className="absolute -left-2 bottom-2 size-3 rounded-full bg-primary-glow/60" aria-hidden />
        <Icon className="size-9 text-primary" strokeWidth={1.5} aria-hidden />
      </div>
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive-soft p-4 text-sm">
      <p className="font-medium text-destructive">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex min-h-[44px] items-center font-semibold text-destructive underline underline-offset-4"
      >
        Tentar de novo
      </button>
    </div>
  );
}
