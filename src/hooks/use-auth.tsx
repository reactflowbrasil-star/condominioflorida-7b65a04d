import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";
import { fetchMe, type Me } from "@/lib/api";

interface AuthValue {
  /** true até a sessão do navegador ser lida */
  loading: boolean;
  session: Session | null;
  me: Me | null;
  meError: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export const meQueryKey = (userId: string) => ["me", userId] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    void supabase.auth.getSession().then(({ data: current }) => {
      setSession(current.session);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? "";
  const meQuery = useQuery({
    queryKey: meQueryKey(userId ?? "anon"),
    queryFn: () => fetchMe(userId ?? "", email),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({
      loading: !ready || (Boolean(userId) && meQuery.isPending),
      session,
      me: userId ? (meQuery.data ?? null) : null,
      meError: meQuery.isError,
      signOut,
    }),
    [ready, userId, session, meQuery.isPending, meQuery.data, meQuery.isError, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return ctx;
}

/** Dentro das telas protegidas o perfil já foi carregado pelo layout. */
export function useMe(): Me {
  const { me } = useAuth();
  if (!me) throw new Error("Perfil indisponível");
  return me;
}
