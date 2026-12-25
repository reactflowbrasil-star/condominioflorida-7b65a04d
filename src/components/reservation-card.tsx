import { PartyPopper, QrCode, Waves, X } from "lucide-react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { MyReservation } from "@/lib/api";
import { canCancel, effectiveStatus, formatDay, formatRange } from "@/lib/florida";

export function AreaIcon({ code, className }: { code: "pool" | "hall" | undefined; className?: string }) {
  return code === "hall" ? <PartyPopper className={className} aria-hidden /> : <Waves className={className} aria-hidden />;
}

export function ReservationCard({
  reservation,
  onShowQr,
  onCancel,
}: {
  reservation: MyReservation;
  onShowQr?: (r: MyReservation) => void;
  onCancel?: (r: MyReservation) => void;
}) {
  const status = effectiveStatus(reservation.status, reservation.end_at);
  const area = reservation.areas;
  const qrAvailable = status === "confirmed" && new Date(reservation.end_at).getTime() > Date.now();
  const cancellable = canCancel(reservation.status, reservation.start_at, area?.cancel_deadline_hours ?? 0);

  return (
    <article className="animate-rise rounded-3xl border border-border bg-card p-4 shadow-soft">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
          <AreaIcon code={area?.code} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{area?.nome ?? "Área"}</p>
          <p className="text-sm first-letter:uppercase text-muted-foreground">{formatDay(reservation.start_at)}</p>
          <p className="text-sm font-medium tabular-nums">{formatRange(reservation.start_at, reservation.end_at)}</p>
        </div>
        <StatusBadge status={status} />
      </div>
      {reservation.notes ? <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">{reservation.notes}</p> : null}
      {(qrAvailable && onShowQr) || (cancellable && onCancel) ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {qrAvailable && onShowQr ? (
            <Button className="flex-1" onClick={() => onShowQr(reservation)}>
              <QrCode aria-hidden /> Abrir QR Code
            </Button>
          ) : null}
          {cancellable && onCancel ? (
            <Button variant="outline" className="flex-1" onClick={() => onCancel(reservation)}>
              <X aria-hidden /> Cancelar
            </Button>
          ) : null}
        </div>
      ) : null}
      {status === "confirmed" && !cancellable && qrAvailable ? (
        <p className="mt-2 text-xs text-muted-foreground">
          O prazo de cancelamento ({area?.cancel_deadline_hours ?? 0} h antes do início) já passou.
        </p>
      ) : null}
    </article>
  );
}
