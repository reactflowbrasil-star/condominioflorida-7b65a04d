import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, LogOut, ShieldCheck, Smartphone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { meQueryKey, useAuth, useMe } from "@/hooks/use-auth";
import { fetchMyInfractions, updateMyName } from "@/lib/api";
import { formatDay, friendlyError, INFRACTION_LABEL, isStaffRole, ROLE_LABEL } from "@/lib/florida";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({ meta: [{ title: "Perfil — Condomínio Flórida" }] }),
  component: PerfilPage,
});

function PerfilPage() {
  const me = useMe();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nome, setNome] = useState(me.nome);
  const [leaving, setLeaving] = useState(false);
  const staff = isStaffRole(me.role);

  const infractions = useQuery({
    queryKey: ["my-infractions", me.id],
    queryFn: () => fetchMyInfractions(me.id),
    enabled: !staff,
  });

  const save = useMutation({
    mutationFn: () => updateMyName(me.id, nome.trim()),
    onSuccess: async () => {
      toast.success("Nome atualizado.");
      await queryClient.invalidateQueries({ queryKey: meQueryKey(me.id) });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (nome.trim().length < 3) return void toast.error("Informe seu nome completo.");
    save.mutate();
  }

  async function onSignOut() {
    setLeaving(true);
    await signOut();
    void navigate({ to: "/" });
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Perfil" subtitle="Seus dados no condomínio." />

      <section className="rounded-3xl border border-border bg-card p-5 shadow-soft">
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Bloco</dt>
            <dd className="text-lg font-semibold">{me.bloco}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Apartamento</dt>
            <dd className="text-lg font-semibold">{me.apto}</dd>
          </div>
          <div className="col-span-2 min-w-0">
            <dt className="text-muted-foreground">E-mail</dt>
            <dd className="truncate font-medium">{me.email}</dd>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              <ShieldCheck className="size-3.5" aria-hidden /> {ROLE_LABEL[me.role]}
            </span>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${me.ativo ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive"}`}>
              {me.ativo ? "Cadastro ativo" : "Cadastro inativo"}
            </span>
          </div>
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">Bloco e apartamento só podem ser alterados pela administração.</p>
      </section>

      <form onSubmit={onSubmit} className="space-y-3 rounded-3xl border border-border bg-card p-5 shadow-soft">
        <div className="space-y-1.5">
          <Label htmlFor="nome">Nome completo</Label>
          <Input id="nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
        </div>
        <Button type="submit" disabled={save.isPending || nome.trim() === me.nome}>
          {save.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Salvar nome
        </Button>
      </form>

      {!staff && infractions.data && infractions.data.length > 0 ? (
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft">
          <h2 className="text-lg font-semibold">Ocorrências do apartamento</h2>
          <ul className="mt-3 divide-y divide-border">
            {infractions.data.map((i) => (
              <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p>{i.descricao}</p>
                  <p className="mt-0.5 text-xs first-letter:uppercase text-muted-foreground">{formatDay(i.created_at)}</p>
                </div>
                <span className="h-fit rounded-full bg-warning-soft px-2.5 py-1 text-xs font-semibold text-warning-foreground">
                  {INFRACTION_LABEL[i.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-3xl bg-accent p-5 text-accent-foreground">
        <Smartphone className="mt-0.5 size-5" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">Use como aplicativo</p>
          <p className="mt-1 opacity-90">
            No iPhone: toque em Compartilhar e em “Adicionar à Tela de Início”. No Android: abra o menu do navegador e toque em
            “Instalar aplicativo”.
          </p>
        </div>
      </section>

      <Button variant="outline" size="lg" className="w-full" onClick={() => void onSignOut()} disabled={leaving}>
        {leaving ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
        Sair da conta
      </Button>
    </div>
  );
}
