import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarPlus, QrCode } from "lucide-react";

import piscina from "@/assets/piscina.jpg";
import salao from "@/assets/salao.jpg";
import { EmptyState, ErrorState } from "@/components/empty-state";
import { AreaIcon } from "@/components/reservation-card";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-auth";
import { fetchAreas, fetchMyReservations } from "@/lib/api";
import { effectiveStatus, firstName, formatDay, formatRange, greeting, isActiveReservation, parseSlots } from "@/lib/florida";

export const Route = createFileRoute("/_authenticated/_morador/inicio")({
  head: () => ({ meta: [{ title: "Início — Condomínio Flórida" }] }),
  component: InicioPage,
});

const AREA_IMAGE = { pool: piscina, hall: salao } as const;

function InicioPage() {
  const me = useMe();
  const areas = useQuery({ queryKey: ["areas"], queryFn: fetchAreas });
  const reservations = useQuery({ queryKey: ["my-reservations", me.id], queryFn: () => fetchMyReservations(me.id) });

  const next = (reservations.data ?? [])
    .filter((r) => isActiveReservation(r.status, r.end_at))
    .sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
  const nextStatus = next ? effectiveStatus(next.status, next.end_at) : null;

  return (
    <div className="space-y-6">
      <header className="animate-rise">
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h1 className="text-3xl font-semibold">{firstName(me.nome)}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Bloco {me.bloco} · Apto {me.apto}
        </p>
      </header>

      <section aria-labelledby="proxima">
        <h2 id="proxima" className="mb-3 text-lg font-semibold">
          Próxima reserva
        </h2>
        {reservations.isPending ? (
          <Skeleton className="h-40 w-full rounded-3xl" />
        ) : reservations.isError ? (
          <ErrorState message="Não foi possível carregar suas reservas." onRetry={() => void reservations.refetch()} />
        ) : next && nextStatus ? (
          <div className="bg-gradient-primary animate-rise rounded-3xl p-5 text-primary-foreground shadow-lift">
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-foreground/15">
                <AreaIcon code={next.areas?.code} className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-semibold">{next.areas?.nome}</p>
                <p className="text-sm first-letter:uppercase opacity-90">{formatDay(next.start_at)}</p>
                <p className="text-sm font-medium tabular-nums">{formatRange(next.start_at, next.end_at)}</p>
              </div>
              <StatusBadge status={nextStatus} className="bg-primary-foreground/20 text-primary-foreground" />
            </div>
            {nextStatus === "confirmed" ? (
              <Button asChild variant="secondary" size="lg" className="mt-5 w-full">
                <Link to="/reservas" search={{ qr: next.id }}>
                  <QrCode aria-hidden /> Abrir QR Code de acesso
                </Link>
              </Button>
            ) : (
              <p className="mt-4 text-sm opacity-90">Acesso já liberado. Aproveite!</p>
            )}
          </div>
        ) : (
          <EmptyState
            icon={CalendarPlus}
            title="Nenhuma reserva ativa"
            description="Escolha uma área abaixo e garanta seu horário."
            action={
              <Button asChild>
                <Link to="/agenda">Reservar agora</Link>
              </Button>
            }
          />
        )}
      </section>

      <section aria-labelledby="areas">
        <h2 id="areas" className="mb-3 text-lg font-semibold">
          Áreas comuns
        </h2>
        {areas.isPending ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-56 rounded-3xl" />
            <Skeleton className="h-56 rounded-3xl" />
          </div>
        ) : areas.isError ? (
          <ErrorState message="Não foi possível carregar as áreas." onRetry={() => void areas.refetch()} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {areas.data.map((area) => {
              const slots = parseSlots(area.slots_config);
              return (
                <Link
                  key={area.id}
                  to="/agenda"
                  search={{ area: area.code }}
                  className="group relative isolate block min-h-56 overflow-hidden rounded-3xl shadow-soft transition-transform active:scale-[0.99]"
                >
                  <img
                    src={AREA_IMAGE[area.code]}
                    alt={area.nome}
                    width={1200}
                    height={900}
                    loading="lazy"
                    className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 -z-10 bg-linear-to-t from-foreground/85 via-foreground/25 to-transparent" aria-hidden />
                  <div className="flex min-h-56 flex-col justify-end p-4 text-primary-foreground">
                    {!area.ativa ? (
                      <span className="mb-2 w-fit rounded-full bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground">
                        Temporariamente fechada
                      </span>
                    ) : null}
                    <p className="font-display text-2xl font-semibold">{area.nome}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm opacity-90">{area.descricao}</p>
                    <p className="mt-3 flex items-center justify-between gap-2 text-sm font-semibold">
                      <span className="truncate">{slots.map((s) => `${s.start}–${s.end}`).slice(0, 2).join(" · ")}</span>
                      <span className="flex shrink-0 items-center gap-1">
                        Reservar <ArrowRight className="size-4" aria-hidden />
                      </span>
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
