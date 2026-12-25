import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarX, Check, Clock, Loader2, Lock } from "lucide-react";
import { useState } from "react";
import { ptBR } from "react-day-picker/locale";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { AreaIcon } from "@/components/reservation-card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { createReservation, fetchAreas, fetchAvailability } from "@/lib/api";
import {
  addDaysToKey,
  dateFromKey,
  dateKey,
  formatDateKeyLong,
  friendlyError,
  parseSlots,
  slotState,
  todayInSaoPaulo,
  type AreaCode,
  type Slot,
  type SlotState,
} from "@/lib/florida";
import { cn } from "@/lib/utils";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export const Route = createFileRoute("/_authenticated/_morador/agenda")({
  validateSearch: (search: Record<string, unknown>): { area?: AreaCode; data?: string } => {
    const area = search["area"];
    const data = search["data"];
    return {
      ...(area === "pool" || area === "hall" ? { area } : {}),
      ...(typeof data === "string" && DATE_KEY.test(data) ? { data } : {}),
    };
  },
  head: () => ({ meta: [{ title: "Agenda — Condomínio Flórida" }] }),
  component: AgendaPage,
});

const SLOT_STYLE: Record<SlotState, { box: string; tag: string; label: string }> = {
  available: { box: "border-primary/40 bg-card hover:bg-accent", tag: "bg-accent text-accent-foreground", label: "Disponível" },
  mine: { box: "border-success/50 bg-success-soft", tag: "bg-success text-success-foreground", label: "Sua reserva" },
  busy: { box: "border-border bg-muted opacity-80", tag: "bg-warning-soft text-warning-foreground", label: "Ocupado" },
  past: { box: "border-border bg-muted opacity-60", tag: "bg-muted-foreground/15 text-muted-foreground", label: "Encerrado" },
};

function AgendaPage() {
  const search = Route.useSearch();
  const setSearch = Route.useNavigate();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const today = todayInSaoPaulo();
  const [picked, setPicked] = useState<Slot | null>(null);
  const [notes, setNotes] = useState("");

  const areas = useQuery({ queryKey: ["areas"], queryFn: fetchAreas });
  const area = areas.data?.find((a) => a.code === (search.area ?? "pool")) ?? areas.data?.[0];
  const maxDate = addDaysToKey(today, area?.max_advance_days ?? 30);
  const date = search.data && search.data >= today && search.data <= maxDate ? search.data : today;

  const availability = useQuery({
    queryKey: ["availability", area?.id, today, maxDate],
    queryFn: () => fetchAvailability(area?.id ?? "", today, maxDate),
    enabled: Boolean(area),
    refetchInterval: 30_000,
  });
  const busy = availability.data ?? [];
  const slots = area ? parseSlots(area.slots_config) : [];
  const myDays = busy.filter((b) => b.is_mine).map((b) => dateFromKey(todayInSaoPaulo(new Date(b.start_at))));

  const reserve = useMutation({
    mutationFn: (slot: Slot) => createReservation({ areaId: area?.id ?? "", date, start: slot.start, end: slot.end, notes }),
    onSuccess: async () => {
      setPicked(null);
      setNotes("");
      toast.success("Reserva confirmada! Seu QR Code já está disponível.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["availability"] }),
        queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
      ]);
      void navigate({ to: "/reservas" });
    },
    onError: async (e) => {
      toast.error(friendlyError(e));
      await queryClient.invalidateQueries({ queryKey: ["availability"] });
    },
  });

  return (
    <div>
      <PageHeader title="Agenda" subtitle="Escolha a área, o dia e o horário." />

      {areas.isPending ? (
        <div className="space-y-4">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-3xl" />
          <Skeleton className="h-24 w-full rounded-3xl" />
        </div>
      ) : areas.isError || !area ? (
        <ErrorState message="Não foi possível carregar as áreas." onRetry={() => void areas.refetch()} />
      ) : (
        <div className="space-y-5">
          <div role="tablist" aria-label="Área" className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1">
            {areas.data.map((a) => (
              <button
                key={a.id}
                type="button"
                role="tab"
                aria-selected={a.id === area.id}
                onClick={() => void setSearch({ to: ".", search: { area: a.code, data: date }, replace: true })}
                className={cn(
                  "flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold transition-colors",
                  a.id === area.id ? "bg-card text-primary shadow-soft" : "text-muted-foreground",
                )}
              >
                <AreaIcon code={a.code} className="size-4 shrink-0" />
                <span className="truncate">{a.nome}</span>
              </button>
            ))}
          </div>

          <div className="flex justify-center rounded-3xl border border-border bg-card p-2 shadow-soft">
            <Calendar
              mode="single"
              locale={ptBR}
              selected={dateFromKey(date)}
              defaultMonth={dateFromKey(date)}
              onSelect={(d) => d && void setSearch({ to: ".", search: { area: area.code, data: dateKey(d) }, replace: true })}
              disabled={{ before: dateFromKey(today), after: dateFromKey(maxDate) }}
              startMonth={dateFromKey(today)}
              endMonth={dateFromKey(maxDate)}
              modifiers={{ mine: myDays }}
              modifiersClassNames={{ mine: "[&>button]:ring-2 [&>button]:ring-success [&>button]:ring-inset" }}
              className="bg-transparent [--cell-size:2.75rem]"
            />
          </div>

          <section aria-labelledby="horarios">
            <h2 id="horarios" className="text-lg font-semibold first-letter:uppercase">
              {formatDateKeyLong(date)}
            </h2>
            <ul className="mb-3 mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-primary" /> Disponível</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-warning" /> Ocupado</li>
              <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-success" /> Sua reserva</li>
            </ul>

            {!area.ativa ? (
              <EmptyState icon={Lock} title={`${area.nome} fechada`} description="Esta área está temporariamente indisponível para reservas." />
            ) : availability.isPending ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-24 rounded-3xl" />
                <Skeleton className="h-24 rounded-3xl" />
              </div>
            ) : availability.isError ? (
              <ErrorState message="Não foi possível carregar os horários." onRetry={() => void availability.refetch()} />
            ) : slots.length === 0 ? (
              <EmptyState icon={CalendarX} title="Sem horários configurados" description="A gerência ainda não definiu os horários desta área." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {slots.map((slot) => {
                  const state = slotState(date, slot, busy);
                  const style = SLOT_STYLE[state];
                  return (
                    <button
                      key={`${slot.start}-${slot.end}`}
                      type="button"
                      disabled={state !== "available"}
                      onClick={() => setPicked(slot)}
                      className={cn(
                        "grid min-h-[88px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl border-2 p-4 text-left transition-colors disabled:cursor-not-allowed",
                        style.box,
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{slot.label}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
                          <Clock className="size-4 shrink-0" aria-hidden />
                          {slot.start} – {slot.end}
                        </span>
                      </span>
                      <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", style.tag)}>{style.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <Drawer open={Boolean(picked)} onOpenChange={(open) => !open && !reserve.isPending && setPicked(null)}>
        <DrawerContent className="mx-auto max-w-lg rounded-t-3xl">
          <div className="max-h-[80dvh] overflow-y-auto">
            <DrawerHeader className="text-left">
              <DrawerTitle className="font-display text-2xl">Confirmar reserva</DrawerTitle>
              <DrawerDescription>Confira o resumo e as regras antes de confirmar.</DrawerDescription>
            </DrawerHeader>
            {area && picked ? (
              <div className="space-y-4 px-4">
                <div className="rounded-2xl bg-accent p-4 text-accent-foreground">
                  <p className="flex items-center gap-2 font-semibold">
                    <AreaIcon code={area.code} className="size-4" /> {area.nome}
                  </p>
                  <p className="mt-1 text-sm first-letter:uppercase">{formatDateKeyLong(date)}</p>
                  <p className="text-sm font-semibold tabular-nums">
                    {picked.label} · {picked.start} – {picked.end}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Regras de uso</p>
                  <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                    {area.regras.split("\n").filter(Boolean).map((rule) => (
                      <li key={rule} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                        <Check className="mt-0.5 size-4 text-primary" aria-hidden />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="notes">Observação (opcional)</Label>
                  <Textarea id="notes" rows={2} maxLength={500} placeholder="Ex.: aniversário, número de convidados…" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl text-base" />
                </div>
              </div>
            ) : null}
            <DrawerFooter>
              <Button size="lg" disabled={reserve.isPending || !picked} onClick={() => picked && reserve.mutate(picked)}>
                {reserve.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
                Confirmar reserva
              </Button>
              <Button variant="ghost" disabled={reserve.isPending} onClick={() => setPicked(null)}>
                Voltar
              </Button>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
