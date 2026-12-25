import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";

import { useMe } from "@/hooks/use-auth";
import { isStaffRole } from "@/lib/florida";

export const Route = createFileRoute("/_authenticated/_morador")({
  component: MoradorLayout,
});

function MoradorLayout() {
  const me = useMe();
  if (isStaffRole(me.role)) return <Navigate to="/painel" replace />;
  return <Outlet />;
}
