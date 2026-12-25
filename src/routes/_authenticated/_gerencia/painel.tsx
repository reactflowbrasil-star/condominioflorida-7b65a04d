import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, CalendarClock, ScanLine, TriangleAlert, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/empty-state";
import { AreaIcon } from "@/components/reservation-card";
import { StaffReservationRow } from "@/components/staff-reservation-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useMe } from "@/hooks/use-auth";
import { fetchAreas, fetchDayReservations, fetchKpis, setAreaActive } from "@/lib/api";
import { firstName, formatDateKeyLong, friendlyError, greeting, todayInSaoPaulo } from "@/lib/florida";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_gerencia/painel")({
  head: () => ({ meta: [{ title: "Painel — Condomínio Flórida" }] }),
  component: PainelPage,
});

function Kpi({ label, value, icon: Icon, tone }: { label: string; value: number | undefined; icon: typeof ScanLine; tone: string }) {
  return (
    <div className="rounded-3xl border border-border bg-card p-4 shadow-soft">
      <span className={cn("flex size-10 items-center justify-center rounded-2xl", tone)}>
        <Icon className="size-5" aria-hidden />
      </span>
      {value === undefined ? (
        <Skeleton className="mt-3 h-9 w-12 rounded-lg" />
      ) : (
        <p className="mt-3 font-display text-3xl font-semibold tabular-nums">{value}</p>
      )}
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

function PainelPage() {
  const me = useMe();
  const queryClient = useQueryClient();
  const today = todayInSaoPaulo();
  const kpis = useQuery({ queryKey: ["kpis", today], queryFn: () => fetchKpis(today), refetchInterval: 20_000 });
  const day = useQuery({ queryKey: ["day-reservations", today], queryFn: () => fetchDayReservations(today), refetchInterval: 20_000 });
  const areas = useQuery({ queryKey: ["areas"], queryFn: fetchAreas });

  const toggleArea = useMutation({
    mutationFn: (v: { id: string; ativa: boolean }) => setAreaActive(v.id, v.ativa),
    onSuccess: async (_d, v) => {
      toast.success(v.ativa ? "Área aberta para reservas." : "Área fechada para novas reservas.");
      await queryClient.invalidateQueries({ queryKey: ["areas"] });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const upcoming = (day.data ?? []).filter((r) => r.status !== "cancelled");

  return (
    <div className="space-y-6">
      <header className="animate-rise">
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h1 className="text-3xl font-semibold">{firstName(me.nome)}</h1>
        <p className="mt-1 text-sm first-letter:uppercase text-muted-foreground">{formatDateKeyLong(today)}</p>
      </header>

      {kpis.isError ? (
        <ErrorState message="Não foi possível carregar os números do dia." onRetry={() => void kpis.refetch()} />
      ) : (
        <section aria-label="Indicadores do dia" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Reservas hoje" value={kpis.data?.total} icon={CalendarCheck} tone="bg-accent text-primary" />
          <Kpi label="Check-ins feitos" value={kpis.data?.checkedIn} icon={UserCheck} tone="bg-success-soft text-success" />
          <Kpi label="Aguardando chegada" value={kpis.data?.pending} icon={CalendarClock} tone="bg-warning-soft text-warning-foreground" />
          <Kpi label="No-show a tratar" value={kpis.data?.noShow} icon={TriangleAlert} tone="bg-destructive-soft text-destructive" />
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Button asChild size="lg" className="h-auto justify-start py-4">
          <Link to="/scanner">
            <ScanLine aria-hidden /> Abrir Scanner QR
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-auto justify-start py-4">
          <Link to="/ocorrencias">
            <TriangleAlert aria-hidden /> Tratar no-shows
          </Link>
        </Button>
      </div>

      <section aria-labelledby="hoje">
        <h2 id="hoje" className="mb-3 text-lg font-semibold">
          Reservas de hoje
        </h2>
        {day.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-20 rounded-2xl" />
            <Skeleton className="h-20 rounded-2xl" />
          </div>
        ) : day.isError ? (
          <ErrorState message="Não foi possível carregar as reservas." onRetry={() => void day.refetch()} />
        ) : upcoming.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="Dia livre" description="Nenhuma reserva para hoje até o momento." />
        ) : (
          <ul className="space-y-3">
            {upcoming.map((r) => (
              <StaffReservationRow key={r.id} reservation={r} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="areas-gestao">
        <h2 id="areas-gestao" className="mb-3 text-lg font-semibold">
          Áreas
        </h2>
        {areas.isPending ? (
          <Skeleton className="h-32 rounded-3xl" />
        ) : areas.isError ? (
          <ErrorState message="Não foi possível carregar as áreas." onRetry={() => void areas.refetch()} />
        ) : (
          <ul className="divide-y divide-border rounded-3xl border border-border bg-card shadow-soft">
            {areas.data.map((a) => (
              <li key={a.id} className="grid min-h-[64px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-primary">
                  <AreaIcon code={a.code} className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{a.nome}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {a.ativa ? "Aberta para reservas" : "Fechada para novas reservas"}
                  </p>
                </div>
                <label className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center">
                  <span className="sr-only">Abrir {a.nome} para reservas</span>
                  <Switch
                    checked={a.ativa}
                    disabled={toggleArea.isPending}
                    onCheckedChange={(checked) => toggleArea.mutate({ id: a.id, ativa: checked })}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
