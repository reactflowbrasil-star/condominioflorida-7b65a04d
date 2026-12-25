import { createFileRoute, Navigate, Outlet, redirect } from "@tanstack/react-router";

import { AppShell } from "@/components/app-shell";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";

// A sessão vive no navegador, então estas telas não são renderizadas no servidor.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/" });
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { loading, session, me, meError, signOut } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-5" aria-busy="true" aria-label="Carregando">
        <Skeleton className="h-12 w-56 rounded-xl" />
        <Skeleton className="h-36 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-3xl" />
      </div>
    );
  }
  if (!session) return <Navigate to="/" replace />;
  if (!me || meError) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
          <Brand className="justify-center" />
          <p className="mt-5 font-semibold">Não foi possível carregar seu cadastro.</p>
          <p className="mt-1 text-sm text-muted-foreground">Verifique sua conexão e tente de novo.</p>
          <Button className="mt-5 w-full" onClick={() => window.location.reload()}>
            Tentar de novo
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => void signOut()}>
            Sair
          </Button>
        </div>
      </div>
    );
  }
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
