import { createFileRoute, Navigate, Outlet } from "@tanstack/react-router";

import { useMe } from "@/hooks/use-auth";
import { isStaffRole } from "@/lib/florida";

// A proteção real está no banco: estas telas só leem e gravam dados liberados para a gerência.
export const Route = createFileRoute("/_authenticated/_gerencia")({
  component: GerenciaLayout,
});

function GerenciaLayout() {
  const me = useMe();
  if (!isStaffRole(me.role)) return <Navigate to="/inicio" replace />;
  return <Outlet />;
}
