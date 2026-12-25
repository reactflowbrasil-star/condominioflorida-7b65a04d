import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheckBig, Loader2, RefreshCw, Sun } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchReservationStatus, generateQrToken, type QrToken } from "@/lib/api";
import { buildQrPayload, formatDay, formatRange, formatShortCode, friendlyError } from "@/lib/florida";

/** O código vale 90 s no servidor; renovamos antes para nunca exibir um QR vencido. */
const DISPLAY_SECONDS = 85;

export interface QrReservation {
  id: string;
  areaNome: string;
  startAt: string;
  endAt: string;
}

export function QrDialog({ reservation, onClose }: { reservation: QrReservation | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const reservationId = reservation?.id ?? null;
  const [token, setToken] = useState<QrToken | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(DISPLAY_SECONDS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const statusQuery = useQuery({
    queryKey: ["reservation-status", reservationId],
    queryFn: () => fetchReservationStatus(reservationId ?? ""),
    enabled: Boolean(reservationId),
    refetchInterval: (q) => (q.state.data === "checked_in" ? false : 3000),
  });
  const checkedIn = statusQuery.data === "checked_in";

  const renew = useCallback(async () => {
    if (!reservationId || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const next = await generateQrToken(reservationId);
      setToken(next);
      setDeadline(Date.now() + DISPLAY_SECONDS * 1000);
      setRemaining(DISPLAY_SECONDS);
    } catch (e) {
      setToken(null);
      setError(friendlyError(e));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [reservationId]);

  useEffect(() => {
    setToken(null);
    setError(null);
    if (reservationId) void renew();
  }, [reservationId, renew]);

  // Contagem regressiva + renovação automática
  useEffect(() => {
    if (!reservationId || !token || checkedIn) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) void renew();
    }, 250);
    return () => window.clearInterval(timer);
  }, [reservationId, token, deadline, checkedIn, renew]);

  // Mantém a tela acesa enquanto o QR está aberto (quando o aparelho permite)
  useEffect(() => {
    if (!reservationId || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock.request("screen").then(
      (l) => (lock = l),
      () => undefined,
    );
    return () => void lock?.release().catch(() => undefined);
  }, [reservationId]);

  useEffect(() => {
    if (checkedIn) void queryClient.invalidateQueries({ queryKey: ["my-reservations"] });
  }, [checkedIn, queryClient]);

  const progress = Math.round((remaining / DISPLAY_SECONDS) * 100);

  return (
    <Dialog open={Boolean(reservation)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="left-0 top-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none border-0 bg-background p-0 sm:rounded-none [&>button]:text-primary-foreground [&>button]:opacity-100">
        <DialogHeader className="bg-gradient-primary px-6 pb-6 pt-8 text-left text-primary-foreground">
          <DialogTitle className="font-display text-2xl">{reservation?.areaNome ?? "QR Code"}</DialogTitle>
          <DialogDescription className="text-primary-foreground/85">
            {reservation ? `${formatDay(reservation.startAt)} · ${formatRange(reservation.startAt, reservation.endAt)}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 flex-col items-center justify-center gap-5 px-6 py-6">
          {checkedIn ? (
            <div className="animate-pop flex flex-col items-center text-center">
              <div className="flex size-28 items-center justify-center rounded-full bg-success text-success-foreground">
                <CircleCheckBig className="size-16" aria-hidden />
              </div>
              <p className="mt-5 font-display text-2xl font-semibold">Check-in realizado</p>
              <p className="mt-1 text-sm text-muted-foreground">Acesso liberado. Aproveite!</p>
              <Button size="lg" className="mt-6 w-56" onClick={onClose}>
                Fechar
              </Button>
            </div>
          ) : error ? (
            <div role="alert" className="w-full max-w-sm rounded-3xl border border-destructive/30 bg-destructive-soft p-6 text-center">
              <p className="font-semibold text-destructive">{error}</p>
              <Button className="mt-4 w-full" onClick={() => void renew()} disabled={loading}>
                <RefreshCw aria-hidden /> Tentar de novo
              </Button>
            </div>
          ) : (
            <>
              <div className="relative rounded-3xl bg-white p-5 shadow-lift" data-testid="qr-code">
                {token ? (
                  <QRCodeSVG value={buildQrPayload(token.token)} size={248} level="M" bgColor="#ffffff" fgColor="#000000" marginSize={0} />
                ) : (
                  <div className="flex size-[248px] items-center justify-center">
                    <Loader2 className="size-10 animate-spin text-primary" aria-label="Gerando QR Code" />
                  </div>
                )}
              </div>

              <div className="w-full max-w-xs">
                <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={DISPLAY_SECONDS} aria-valuenow={remaining} aria-label="Tempo restante do QR Code">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${remaining <= 15 ? "bg-warning" : "bg-primary"}`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-2 text-center text-sm text-muted-foreground" aria-live="off">
                  Renova automaticamente em <span className="font-semibold tabular-nums text-foreground">{remaining}s</span>
                </p>
              </div>

              {token ? (
                <div className="text-center">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Código para digitar</p>
                  <p className="mt-1 font-mono text-2xl font-semibold tracking-[0.2em]" data-testid="short-code">
                    {formatShortCode(token.short_code)}
                  </p>
                </div>
              ) : null}

              <Button variant="outline" onClick={() => void renew()} disabled={loading}>
                {loading ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                Renovar agora
              </Button>

              <p className="flex items-center gap-2 rounded-full bg-warning-soft px-4 py-2 text-xs font-medium text-warning-foreground">
                <Sun className="size-4 shrink-0" aria-hidden />
                Aumente o brilho da tela para facilitar a leitura
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
