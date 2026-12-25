import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/florida";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Redefinir senha — Condomínio Flórida" },
      { name: "description", content: "Defina uma nova senha para sua conta do Condomínio Flórida." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Redefinir senha — Condomínio Flórida" },
      { property: "og:description", content: "Defina uma nova senha para sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (session && isRecovery)) setState("ready");
    });
    void supabase.auth.getSession().then(({ data: current }) => {
      setState((prev) => (prev === "ready" ? prev : current.session ? "ready" : isRecovery ? "checking" : "invalid"));
    });
    const timer = window.setTimeout(() => setState((prev) => (prev === "checking" ? "invalid" : prev)), 6000);
    return () => {
      data.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return void toast.error("Use uma senha com pelo menos 8 caracteres.");
    if (password !== confirm) return void toast.error("As senhas não conferem.");
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) return void toast.error(friendlyError(error));
    toast.success("Senha atualizada.");
    void navigate({ to: "/" });
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-soft">
        <Brand />
        <h1 className="mt-6 text-2xl font-semibold">Nova senha</h1>
        {state === "checking" ? (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Validando o link…
          </p>
        ) : state === "invalid" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Este link é inválido ou expirou. Peça um novo na tela de login, em “Esqueci minha senha”.
            </p>
            <Button className="mt-5 w-full" onClick={() => navigate({ to: "/" })}>
              Ir para o login
            </Button>
          </>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Repita a senha</Label>
              <Input id="confirm-password" type="password" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
              Salvar nova senha
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
