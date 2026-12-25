import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BellRing, CircleCheckBig, ClipboardList, Loader2, PartyPopper, UserX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchInfractions,
  fetchNoShowCandidates,
  registerInfraction,
  updateInfractionStatus,
  type NoShowCandidate,
} from "@/lib/api";
import { formatDay, formatRange, friendlyError, INFRACTION_LABEL, type InfractionStatus } from "@/lib/florida";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_gerencia/ocorrencias")({
  head: () => ({ meta: [{ title: "Ocorrências — Condomínio Flórida" }] }),
  component: OcorrenciasPage,
});

const INFRACTION_TONE: Record<InfractionStatus, string> = {
  open: "bg-destructive-soft text-destructive",
  notified: "bg-warning-soft text-warning-foreground",
  resolved: "bg-success-soft text-success",
};

function OcorrenciasPage() {
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<NoShowCandidate | null>(null);
  const [descricao, setDescricao] = useState("");

  const noShows = useQuery({ queryKey: ["no-shows"], queryFn: fetchNoShowCandidates });
  const infractions = useQuery({ queryKey: ["infractions"], queryFn: fetchInfractions });

  const refresh = () =>
    Promise.all(["no-shows", "infractions", "kpis", "day-reservations"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  const register = useMutation({
    mutationFn: (v: { id: string; descricao: string }) => registerInfraction(v.id, v.descricao, true),
    onSuccess: async () => {
      toast.success("No-show registrado e ocorrência aberta para o apartamento.");
      setTarget(null);
      await refresh();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: InfractionStatus }) => updateInfractionStatus(v.id, v.status),
    onSuccess: async (_d, v) => {
      toast.success(v.status === "notified" ? "Morador marcado como notificado." : "Ocorrência resolvida.");
      await refresh();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function openDialog(c: NoShowCandidate) {
    setTarget(c);
    setDescricao(
      `Não comparecimento à reserva de ${c.area_nome ?? "área comum"} em ${c.start_at ? formatDay(c.start_at) : ""}, ${
        c.start_at && c.end_at ? formatRange(c.start_at, c.end_at) : ""
      }.`,
    );
  }

  return (
    <div>
      <PageHeader title="Ocorrências" subtitle="Reservas sem check-in e registros por apartamento." />

      <Tabs defaultValue="pendentes">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="pendentes">Sem check-in ({noShows.data?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="registradas">Registradas ({infractions.data?.length ?? 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="pendentes" className="mt-4">
          {noShows.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-32 rounded-3xl" />
              <Skeleton className="h-32 rounded-3xl" />
            </div>
          ) : noShows.isError ? (
            <ErrorState message="Não foi possível carregar as reservas sem check-in." onRetry={() => void noShows.refetch()} />
          ) : noShows.data.length === 0 ? (
            <EmptyState icon={PartyPopper} title="Tudo em dia" description="Nenhuma reserva terminou sem check-in. Quando acontecer, ela aparece aqui." />
          ) : (
            <ul className="space-y-3">
              {noShows.data.map((c) => (
                <li key={c.reservation_id} className="rounded-3xl border border-warning/40 bg-card p-4 shadow-soft">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                    <span className="flex size-11 items-center justify-center rounded-2xl bg-warning-soft text-warning-foreground">
                      <UserX className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.nome}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        Bloco {c.bloco} · Apto {c.apto} · {c.area_nome}
                      </p>
                      <p className="text-sm font-medium first-letter:uppercase tabular-nums">
                        {c.start_at ? formatDay(c.start_at) : ""} · {c.start_at && c.end_at ? formatRange(c.start_at, c.end_at) : ""}
                      </p>
                    </div>
                  </div>
                  <Button className="mt-3 w-full" onClick={() => openDialog(c)}>
                    <ClipboardList aria-hidden /> Registrar no-show
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="registradas" className="mt-4">
          {infractions.isPending ? (
            <div className="space-y-3">
              <Skeleton className="h-32 rounded-3xl" />
              <Skeleton className="h-32 rounded-3xl" />
            </div>
          ) : infractions.isError ? (
            <ErrorState message="Não foi possível carregar as ocorrências." onRetry={() => void infractions.refetch()} />
          ) : infractions.data.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Nenhuma ocorrência registrada" description="Os registros de no-show ficam aqui para acompanhamento." />
          ) : (
            <ul className="space-y-3">
              {infractions.data.map((i) => (
                <li key={i.id} className="rounded-3xl border border-border bg-card p-4 shadow-soft">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{i.morador?.nome ?? "Morador"}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        Bloco {i.morador?.bloco} · Apto {i.morador?.apto}
                        {i.reservations?.areas ? ` · ${i.reservations.areas.nome}` : ""}
                      </p>
                    </div>
                    <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", INFRACTION_TONE[i.status])}>
                      {INFRACTION_LABEL[i.status]}
                    </span>
                  </div>
                  <p className="mt-2 text-sm">{i.descricao}</p>
                  <p className="mt-1 text-xs first-letter:uppercase text-muted-foreground">Registrada em {formatDay(i.created_at)}</p>
                  {i.status !== "resolved" ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {i.status === "open" ? (
                        <Button variant="outline" className="flex-1" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: i.id, status: "notified" })}>
                          <BellRing aria-hidden /> Marcar notificado
                        </Button>
                      ) : null}
                      <Button variant="secondary" className="flex-1" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: i.id, status: "resolved" })}>
                        <CircleCheckBig aria-hidden /> Resolver
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && !register.isPending && setTarget(null)}>
        <DialogContent className="max-w-[calc(100vw-2rem)] rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar no-show</DialogTitle>
            <DialogDescription>
              {target ? `${target.nome} · Bloco ${target.bloco}, Apto ${target.apto}. A reserva será marcada como “Não compareceu”.` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="descricao">Descrição da ocorrência</Label>
            <Textarea id="descricao" rows={4} maxLength={1000} value={descricao} onChange={(e) => setDescricao(e.target.value)} className="rounded-xl text-base" />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" disabled={register.isPending} onClick={() => setTarget(null)}>
              Voltar
            </Button>
            <Button
              disabled={register.isPending || descricao.trim().length < 3}
              onClick={() => target?.reservation_id && register.mutate({ id: target.reservation_id, descricao })}
            >
              {register.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Registrar ocorrência
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
