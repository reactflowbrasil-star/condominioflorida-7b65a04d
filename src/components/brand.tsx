import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return <img src="/favicon.svg" alt="" width={40} height={40} className={cn("size-10 rounded-xl", className)} />;
}

export function Brand({ className, subtitle = "Reservas & acesso" }: { className?: string; subtitle?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <BrandMark />
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-lg font-semibold">Condomínio Flórida</p>
        <p className="truncate text-xs opacity-75">{subtitle}</p>
      </div>
    </div>
  );
}
