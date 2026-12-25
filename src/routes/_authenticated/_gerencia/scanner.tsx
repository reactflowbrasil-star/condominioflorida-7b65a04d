import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, CircleCheckBig, CircleX, Keyboard, Loader2, ScanLine } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchRecentCheckins, validateQr, type CheckinOutcome } from "@/lib/api";
import { scanFeedback } from "@/lib/feedback";
import { CHECKIN_LABEL, formatRange, formatTime, friendlyError, todayInSaoPaulo } from "@/lib/florida";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_gerencia/scanner")({
  head: () => ({ meta: [{ title: "Scanner QR — Condomínio Flórida" }] }),
  component: ScannerPage,
});

const READER_ID = "florida-qr-reader";

function ScannerPage() {
  const queryClient = useQueryClient();
  const today = todayInSaoPaulo();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lockedRef = useRef(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<CheckinOutcome | null>(null);
  const [code, setCode] = useState("");

  const recent = useQuery({ queryKey: ["checkins", today], queryFn: () => fetchRecentCheckins(today) });

  const resumeCamera = useCallback(() => {
    lockedRef.current = false;
    try {
      scannerRef.current?.resume();
    } catch {
      // a câmera não estava pausada
    }
  }, []);

  const validate = useMutation({
    mutationFn: (value: string) => validateQr(value),
    onSuccess: async (result) => {
      setOutcome(result);
      setCode("");
      scanFeedback(result.result === "success");
      await Promise.all(
        ["checkins", "kpis", "day-reservations", "no-shows"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      );
    },
    onError: (e) => {
      toast.error(friendlyError(e));
      resumeCamera();
    },
  });
  const validateRef = useRef(validate.mutate);
  validateRef.current = validate.mutate;

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setCameraOn(false);
    if (!scanner) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      // já estava parada
    }
  }, []);

  async function startCamera() {
    setStarting(true);
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(READER_ID);
      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: (w, h) => {
            const size = Math.max(160, Math.floor(Math.min(w, h) * 0.72));
            return { width: size, height: size };
          },
        },
        (text) => {
          if (lockedRef.current) return;
          lockedRef.current = true;
          try {
            scanner.pause(true);
          } catch {
            // segue sem pausar
          }
          validateRef.current(text);
        },
        () => undefined,
      );
      scannerRef.current = scanner;
      setCameraOn(true);
    } catch {
      setCameraError("Não foi possível acessar a câmera. Libere a permissão no navegador ou use o código manual abaixo.");
    } finally {
      setStarting(false);
    }
  }

  useEffect(() => () => void stopCamera(), [stopCamera]);

  function onManual(e: FormEvent) {
    e.preventDefault();
    const value = code.trim();
    if (value.length < 6) return void toast.error("Digite o código exibido abaixo do QR do morador.");
    validate.mutate(value);
  }

  function dismiss() {
    setOutcome(null);
    resumeCamera();
  }

  const ok = outcome?.result === "success";

  return (
    <div className="space-y-5">
      <PageHeader title="Scanner QR" subtitle="Aponte para o QR Code do morador ou digite o código." />

      <section className="overflow-hidden rounded-3xl border border-border bg-foreground shadow-lift">
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <div id={READER_ID} className="size-full [&_video]:size-full [&_video]:object-cover" />
          {!cameraOn ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-background">
              <ScanLine className="size-14 opacity-80" strokeWidth={1.25} aria-hidden />
              <p className="max-w-xs text-sm opacity-80">A leitura acontece em tempo real, com aviso sonoro e vibração.</p>
              <Button size="lg" variant="secondary" onClick={() => void startCamera()} disabled={starting}>
                {starting ? <Loader2 className="animate-spin" aria-hidden /> : <Camera aria-hidden />}
                Ativar câmera
              </Button>
            </div>
          ) : validate.isPending ? (
            <div className="absolute inset-0 flex items-center justify-center bg-foreground/60 text-background">
              <Loader2 className="size-12 animate-spin" aria-label="Validando" />
            </div>
          ) : null}
        </div>
        {cameraOn ? (
          <div className="p-3">
            <Button variant="secondary" className="w-full" onClick={() => void stopCamera()}>
              <CameraOff aria-hidden /> Desligar câmera
            </Button>
          </div>
        ) : null}
      </section>

      {cameraError ? (
        <p role="alert" className="rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm font-medium text-warning-foreground">
          {cameraError}
        </p>
      ) : null}

      <form onSubmit={onManual} className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1.5">
          <Label htmlFor="manual-code" className="flex items-center gap-2">
            <Keyboard className="size-4" aria-hidden /> Código manual
          </Label>
          <Input
            id="manual-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Ex.: A1B2-C3D4"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={120}
            className="font-mono text-lg tracking-widest"
          />
          <p className="text-xs text-muted-foreground">Digite o código de 8 caracteres exibido abaixo do QR, ou cole o conteúdo do QR.</p>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={validate.isPending}>
          {validate.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Validar código
        </Button>
      </form>

      <section aria-labelledby="leituras">
        <h2 id="leituras" className="mb-3 text-lg font-semibold">
          Leituras de hoje
        </h2>
        {recent.isPending ? null : !recent.data || recent.data.length === 0 ? (
          <EmptyState icon={ScanLine} title="Nenhuma leitura ainda" description="Cada tentativa de acesso, aprovada ou não, fica registrada aqui." />
        ) : (
          <ul className="divide-y divide-border rounded-3xl border border-border bg-card shadow-soft">
            {recent.data.map((c) => (
              <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
                {c.result === "success" ? (
                  <CircleCheckBig className="size-5 text-success" aria-hidden />
                ) : (
                  <CircleX className="size-5 text-destructive" aria-hidden />
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {c.reservations?.profiles
                      ? `${c.reservations.profiles.nome} · ${c.reservations.profiles.bloco}-${c.reservations.profiles.apto}`
                      : "Código desconhecido"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {CHECKIN_LABEL[c.result]}
                    {c.reservations?.areas ? ` · ${c.reservations.areas.nome}` : ""}
                  </p>
                </div>
                <span className="text-xs tabular-nums text-muted-foreground">{formatTime(c.scanned_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {outcome ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label={CHECKIN_LABEL[outcome.result]}
          data-testid="scan-result"
          data-result={outcome.result}
          className={cn(
            "fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-6 text-center",
            ok ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground",
          )}
        >
          <div className="animate-pop flex flex-col items-center">
            {ok ? <CircleCheckBig className="size-28" strokeWidth={1.5} aria-hidden /> : <CircleX className="size-28" strokeWidth={1.5} aria-hidden />}
            <p className="mt-4 font-display text-4xl font-semibold">{CHECKIN_LABEL[outcome.result]}</p>
            <p className="mt-2 max-w-xs text-base opacity-95">{outcome.reason}</p>
          </div>
          {outcome.reservation ? (
            <div className="w-full max-w-xs rounded-3xl bg-background/15 p-4 text-left backdrop-blur-sm">
              <p className="truncate text-lg font-semibold">{outcome.reservation.nome}</p>
              <p className="text-sm opacity-95">
                Bloco {outcome.reservation.bloco} · Apto {outcome.reservation.apto}
              </p>
              <p className="mt-2 text-sm font-medium">
                {outcome.reservation.area} · {formatRange(outcome.reservation.start_at, outcome.reservation.end_at)}
              </p>
            </div>
          ) : null}
          <Button size="lg" variant="secondary" className="mt-2 w-full max-w-xs" autoFocus onClick={dismiss}>
            Ler próximo
          </Button>
        </div>
      ) : null}
    </div>
  );
}
