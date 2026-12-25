import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarPlus, History, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { QrDialog } from "@/components/qr-dialog";
import { ReservationCard } from "@/components/reservation-card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-auth";
import { cancelReservation, fetchMyReservations, type MyReservation } from "@/lib/api";
import { formatDay, formatRange, friendlyError, isActiveReservation } from "@/lib/florida";

export const Route = createFileRoute("/_authenticated/_morador/reservas")({
  validateSearch: (search: Record<string, unknown>): { qr?: string } => {
    const qr = search["qr"];
    return typeof qr === "string" && /^[0-9a-f-]{36}$/i.test(qr) ? { qr } : {};
  },
  head: () => ({ meta: [{ title: "Minhas Reservas — Condomínio Flórida" }] }),
  component: ReservasPage,
});

function ReservasPage() {
  const me = useMe();
  const queryClient = useQueryClient();
  const { qr } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [toCancel, setToCancel] = useState<MyReservation | null>(null);

  const reservations = useQuery({ queryKey: ["my-reservations", me.id], queryFn: () => fetchMyReservations(me.id) });
  const all = reservations.data ?? [];
  const active = all.filter((r) => isActiveReservation(r.status, r.end_at)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const history = all.filter((r) => !isActiveReservation(r.status, r.end_at));
  const qrReservation = qr ? all.find((r) => r.id === qr) : undefined;

  const cancel = useMutation({
    mutationFn: (id: string) => cancelReservation(id),
    onSuccess: async () => {
      toast.success("Reserva cancelada. O horário voltou a ficar disponível.");
      setToCancel(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-reservations"] }),
        queryClient.invalidateQueries({ queryKey: ["availability"] }),
      ]);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const openQr = (r: MyReservation) => void navigate({ to: ".", search: { qr: r.id } });
  const closeQr = () => void navigate({ to: ".", search: {}, replace: true });

  return (
    <div>
      <PageHeader title="Minhas Reservas" subtitle="Abra o QR Code na hora de entrar." />

      {reservations.isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-3xl" />
          <Skeleton className="h-36 w-full rounded-3xl" />
        </div>
      ) : reservations.isError ? (
        <ErrorState message="Não foi possível carregar suas reservas." onRetry={() => void reservations.refetch()} />
      ) : (
        <Tabs defaultValue="ativas">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="ativas">Ativas ({active.length})</TabsTrigger>
            <TabsTrigger value="historico">Histórico ({history.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="ativas" className="mt-4 space-y-3">
            {active.length === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="Nada reservado por enquanto"
                description="Suas próximas reservas e o QR Code de acesso aparecem aqui."
                action={
                  <Button asChild>
                    <Link to="/agenda">Fazer uma reserva</Link>
                  </Button>
                }
              />
            ) : (
              active.map((r) => <ReservationCard key={r.id} reservation={r} onShowQr={openQr} onCancel={setToCancel} />)
            )}
          </TabsContent>
          <TabsContent value="historico" className="mt-4 space-y-3">
            {history.length === 0 ? (
              <EmptyState icon={History} title="Histórico vazio" description="Reservas concluídas, canceladas ou sem comparecimento ficam guardadas aqui." />
            ) : (
              history.map((r) => <ReservationCard key={r.id} reservation={r} />)
            )}
          </TabsContent>
        </Tabs>
      )}

      <QrDialog
        reservation={
          qrReservation
            ? { id: qrReservation.id, areaNome: qrReservation.areas?.nome ?? "Reserva", startAt: qrReservation.start_at, endAt: qrReservation.end_at }
            : null
        }
        onClose={closeQr}
      />

      <AlertDialog open={Boolean(toCancel)} onOpenChange={(open) => !open && setToCancel(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta reserva?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel
                ? `${toCancel.areas?.nome ?? "Área"} — ${formatDay(toCancel.start_at)}, ${formatRange(toCancel.start_at, toCancel.end_at)}. O horário será liberado para outros moradores.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-11 rounded-xl">Manter reserva</AlertDialogCancel>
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
