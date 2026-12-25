import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CalendarX, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { ptBR } from "react-day-picker/locale";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StaffReservationRow } from "@/components/staff-reservation-row";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { cancelReservation, fetchDayReservations, type StaffReservation } from "@/lib/api";
import { addDaysToKey, dateFromKey, dateKey, formatDateKeyLong, formatRange, friendlyError, todayInSaoPaulo, type AreaCode } from "@/lib/florida";
import { cn } from "@/lib/utils";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
type Filter = "all" | AreaCode;
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "pool", label: "Piscina" },
  { value: "hall", label: "Salão" },
];

export const Route = createFileRoute("/_authenticated/_gerencia/agenda-geral")({
  validateSearch: (search: Record<string, unknown>): { data?: string; area?: AreaCode } => {
    const data = search["data"];
    const area = search["area"];
    return {
      ...(typeof data === "string" && DATE_KEY.test(data) ? { data } : {}),
      ...(area === "pool" || area === "hall" ? { area } : {}),
    };
  },
  head: () => ({ meta: [{ title: "Agenda Geral — Condomínio Flórida" }] }),
  component: AgendaGeralPage,
});

function AgendaGeralPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const today = todayInSaoPaulo();
  const date = search.data ?? today;
  const filter: Filter = search.area ?? "all";
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toCancel, setToCancel] = useState<StaffReservation | null>(null);

  const day = useQuery({ queryKey: ["day-reservations", date], queryFn: () => fetchDayReservations(date) });
  const rows = (day.data ?? []).filter((r) => filter === "all" || r.areas?.code === filter);

  const go = (next: { data?: string; area?: Filter }) => {
    const data = next.data ?? date;
    const area = next.area ?? filter;
    void navigate({ to: ".", search: { ...(data !== today ? { data } : {}), ...(area !== "all" ? { area } : {}) }, replace: true });
  };

  const cancel = useMutation({
    mutationFn: (id: string) => cancelReservation(id),
    onSuccess: async () => {
      toast.success("Reserva cancelada pela gerência.");
      setToCancel(null);
      await Promise.all(["day-reservations", "kpis"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div>
      <PageHeader title="Agenda Geral" subtitle="Todas as reservas do condomínio." />

      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-3xl border border-border bg-card p-2 shadow-soft">
        <Button variant="ghost" size="icon" aria-label="Dia anterior" onClick={() => go({ data: addDaysToKey(date, -1) })}>
          <ChevronLeft aria-hidden />
        </Button>
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <button type="button" className="flex min-h-[44px] min-w-0 items-center justify-center gap-2 rounded-xl px-2 font-semibold first-letter:uppercase hover:bg-accent">
              <CalendarDays className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="truncate">{date === today ? `Hoje · ${formatDateKeyLong(date)}` : formatDateKeyLong(date)}</span>
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto rounded-3xl p-2" align="center">
            <Calendar
              mode="single"
              locale={ptBR}
              selected={dateFromKey(date)}
              defaultMonth={dateFromKey(date)}
              onSelect={(d) => {
                if (d) go({ data: dateKey(d) });
                setPickerOpen(false);
              }}
              className="[--cell-size:2.75rem]"
            />
          </PopoverContent>
        </Popover>
        <Button variant="ghost" size="icon" aria-label="Próximo dia" onClick={() => go({ data: addDaysToKey(date, 1) })}>
          <ChevronRight aria-hidden />
        </Button>
      </div>

      <div role="tablist" aria-label="Filtrar por área" className="my-4 grid grid-cols-3 gap-2 rounded-2xl bg-muted p-1">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            onClick={() => go({ area: f.value })}
            className={cn(
              "min-h-[44px] rounded-xl px-2 text-sm font-semibold transition-colors",
              filter === f.value ? "bg-card text-primary shadow-soft" : "text-muted-foreground",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {day.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      ) : day.isError ? (
        <ErrorState message="Não foi possível carregar a agenda." onRetry={() => void day.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={CalendarX} title="Sem reservas neste dia" description="Use as setas para navegar ou toque na data para escolher outro dia." />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <StaffReservationRow
              key={r.id}
              reservation={r}
              action={
                r.status === "confirmed" || r.status === "pending" ? (
                  <Button variant="outline" className="w-full" onClick={() => setToCancel(r)}>
                    Cancelar reserva
                  </Button>
                ) : undefined
              }
            />
          ))}
        </ul>
      )}

      <AlertDialog open={Boolean(toCancel)} onOpenChange={(open) => !open && setToCancel(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar a reserva do morador?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel
                ? `${toCancel.profiles?.nome ?? "Morador"} — ${toCancel.areas?.nome ?? "Área"}, ${formatRange(toCancel.start_at, toCancel.end_at)}. O horário voltará a ficar disponível.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-11 rounded-xl">Manter</AlertDialogCancel>
            <AlertDialogAction
              className="min-h-11 rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={cancel.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (toCancel) cancel.mutate(toCancel.id);
              }}
            >
              {cancel.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Sim, cancelar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
