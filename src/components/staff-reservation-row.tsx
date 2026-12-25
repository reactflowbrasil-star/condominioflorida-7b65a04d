import type { ReactNode } from "react";

import { AreaIcon } from "@/components/reservation-card";
import { StatusBadge } from "@/components/status-badge";
import type { StaffReservation } from "@/lib/api";
import { effectiveStatus, formatRange } from "@/lib/florida";

export function StaffReservationRow({ reservation, action }: { reservation: StaffReservation; action?: ReactNode }) {
  const status = effectiveStatus(reservation.status, reservation.end_at);
  return (
    <li className="rounded-2xl border border-border bg-card p-3.5 shadow-soft">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
          <AreaIcon code={reservation.areas?.code} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-semibold">{reservation.profiles?.nome ?? "Morador"}</p>
          <p className="truncate text-sm text-muted-foreground">
            Bloco {reservation.profiles?.bloco} · Apto {reservation.profiles?.apto} · {reservation.areas?.nome}
          </p>
          <p className="text-sm font-medium tabular-nums">{formatRange(reservation.start_at, reservation.end_at)}</p>
        </div>
        <StatusBadge status={status} />
      </div>
      {reservation.notes ? <p className="mt-2 rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">{reservation.notes}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </li>
  );
}
