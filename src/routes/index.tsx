import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { KeyRound, Loader2, MailCheck, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import piscina from "@/assets/piscina.jpg";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { BLOCOS, DEMO_ACCOUNTS } from "@/lib/demo";
import { friendlyError, homeForRole } from "@/lib/florida";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Condomínio Flórida — Entrar" },
      { name: "description", content: "Entre para reservar a piscina e o salão de festas do Condomínio Flórida." },
      { property: "og:title", content: "Condomínio Flórida — Reservas" },
      { property: "og:description", content: "Reserve as áreas comuns e libere seu acesso com QR Code." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

type Busy = "login" | "signup" | "forgot" | "condomino" | "gerente" | null;

function AuthPage() {
  const { me, loading } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<Busy>(null);
  const [mode, setMode] = useState<"auth" | "forgot" | "confirm">("auth");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome] = useState("");
  const [bloco, setBloco] = useState<string>("");
  const [apto, setApto] = useState("");

  useEffect(() => {
    if (me) void navigate({ to: homeForRole(me.role), replace: true });
  }, [me, navigate]);

  async function signIn(kind: Busy, credentials: { email: string; password: string }) {
    setBusy(kind);
    const { error } = await supabase.auth.signInWithPassword(credentials);
    setBusy(null);
    if (error) toast.error(friendlyError(error));
  }

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    await signIn("login", { email: email.trim(), password });
  }

  async function onSignup(e: FormEvent) {
    e.preventDefault();
    if (nome.trim().length < 3) return void toast.error("Informe seu nome completo.");
    if (!bloco) return void toast.error("Selecione o seu bloco.");
    if (!/^[0-9A-Za-z]{1,6}$/.test(apto.trim())) return void toast.error("Informe o número do apartamento.");
    if (password.length < 8) return void toast.error("Use uma senha com pelo menos 8 caracteres.");
    setBusy("signup");
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { nome: nome.trim(), bloco, apto: apto.trim().toUpperCase() },
      },
    });
    setBusy(null);
    if (error) return void toast.error(friendlyError(error));
    if (!data.session) setMode("confirm");
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault();
    setBusy("forgot");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(null);
    if (error) return void toast.error(friendlyError(error));
    toast.success("Enviamos um link para redefinir sua senha.");
    setMode("auth");
  }

  const disabled = busy !== null || loading || Boolean(me);

  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-2">
      <section className="relative isolate overflow-hidden text-primary-foreground md:min-h-dvh">
        <img
          src={piscina}
          alt="Piscina do Condomínio Flórida ao amanhecer"
          width={1200}
          height={900}
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover"
        />
        <div className="bg-gradient-primary absolute inset-0 -z-10 opacity-80" aria-hidden />
        <div className="flex h-full flex-col justify-between gap-10 px-6 pb-12 pt-8 md:p-12">
          <Brand />
          <div className="max-w-md">
            <h1 className="text-3xl font-semibold leading-tight md:text-5xl">Sua área de lazer, reservada em segundos.</h1>
            <p className="mt-3 text-sm opacity-90 md:text-base">
              Escolha o horário da piscina ou do salão de festas e apresente o QR Code na entrada.
            </p>
          </div>
        </div>
      </section>

      <section className="relative -mt-6 rounded-t-3xl bg-background px-5 pb-10 pt-6 md:mt-0 md:flex md:items-center md:rounded-none md:px-12">
        <div className="mx-auto w-full max-w-md">
          {mode === "confirm" ? (
            <div className="animate-rise rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-success-soft">
                <MailCheck className="size-8 text-success" aria-hidden />
              </div>
              <h2 className="text-xl font-semibold">Confira seu e-mail</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Enviamos um link de confirmação para <strong className="text-foreground">{email}</strong>. Depois de confirmar,
                volte aqui e entre.
              </p>
              <Button className="mt-5 w-full" onClick={() => setMode("auth")}>
                Voltar para o login
              </Button>
            </div>
          ) : mode === "forgot" ? (
            <form onSubmit={onForgot} className="animate-rise space-y-4">
              <div>
                <h2 className="text-2xl font-semibold">Redefinir senha</h2>
                <p className="mt-1 text-sm text-muted-foreground">Informe seu e-mail e enviaremos um link.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="forgot-email">E-mail</Label>
                <Input id="forgot-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button type="submit" size="lg" className="w-full" disabled={disabled}>
                {busy === "forgot" ? <Loader2 className="animate-spin" aria-hidden /> : null}
                Enviar link
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => setMode("auth")}>
                Voltar
              </Button>
            </form>
          ) : (
            <>
              <Tabs defaultValue="entrar">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="entrar">Entrar</TabsTrigger>
                  <TabsTrigger value="cadastrar">Cadastrar</TabsTrigger>
                </TabsList>

                <TabsContent value="entrar">
                  <form onSubmit={onLogin} className="mt-4 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-email">E-mail</Label>
                      <Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="login-password">Senha</Label>
                      <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                    </div>
                    <Button type="submit" size="lg" className="w-full" disabled={disabled}>
                      {busy === "login" ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
                      Entrar
                    </Button>
                    <button
                      type="button"
                      onClick={() => setMode("forgot")}
                      className="mx-auto flex min-h-[44px] items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                  </form>
                </TabsContent>

                <TabsContent value="cadastrar">
                  <form onSubmit={onSignup} className="mt-4 space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-nome">Nome completo</Label>
                      <Input id="signup-nome" autoComplete="name" required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="signup-bloco">Bloco</Label>
                        <Select value={bloco} onValueChange={setBloco}>
                          <SelectTrigger id="signup-bloco" className="min-h-11 rounded-xl">
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent>
                            {BLOCOS.map((b) => (
                              <SelectItem key={b} value={b} className="min-h-11">
                                Bloco {b}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="signup-apto">Apartamento</Label>
                        <Input id="signup-apto" inputMode="numeric" placeholder="Ex.: 304" required maxLength={6} value={apto} onChange={(e) => setApto(e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-email">E-mail</Label>
                      <Input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="signup-password">Senha</Label>
                      <Input id="signup-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                      <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
                    </div>
                    <Button type="submit" size="lg" className="w-full" disabled={disabled}>
                      {busy === "signup" ? <Loader2 className="animate-spin" aria-hidden /> : null}
                      Criar conta
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              <div className="mt-6 rounded-3xl border border-border bg-card p-4 shadow-soft">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Demonstração rápida</p>
                <div className="mt-3 grid gap-2">
                  <Button variant="secondary" className="h-auto justify-start py-2.5 text-left" disabled={disabled} onClick={() => signIn("condomino", DEMO_ACCOUNTS.condomino)}>
                    {busy === "condomino" ? <Loader2 className="animate-spin" aria-hidden /> : <UserRound aria-hidden />}
                    <span className="min-w-0">
                      <span className="block font-semibold">Entrar como Condômino</span>
                      <span className="block truncate text-xs font-normal opacity-80">{DEMO_ACCOUNTS.condomino.detail}</span>
                    </span>
                  </Button>
                  <Button variant="secondary" className="h-auto justify-start py-2.5 text-left" disabled={disabled} onClick={() => signIn("gerente", DEMO_ACCOUNTS.gerente)}>
                    {busy === "gerente" ? <Loader2 className="animate-spin" aria-hidden /> : <ShieldCheck aria-hidden />}
                    <span className="min-w-0">
                      <span className="block font-semibold">Entrar como Gerente</span>
                      <span className="block truncate text-xs font-normal opacity-80">{DEMO_ACCOUNTS.gerente.detail}</span>
                    </span>
                  </Button>
                </div>
              </div>
            </>
          )}
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Acesso exclusivo de moradores e equipe do Condomínio Flórida.
          </p>
        </div>
      </section>
    </div>
  );
}
