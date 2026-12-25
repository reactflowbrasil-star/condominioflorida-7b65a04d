import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  CalendarRange,
  Home,
  LayoutDashboard,
  ScanLine,
  Ticket,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Brand } from "@/components/brand";
import { useMe } from "@/hooks/use-auth";
import { isStaffRole, ROLE_LABEL } from "@/lib/florida";

type NavPath = "/inicio" | "/agenda" | "/reservas" | "/perfil" | "/painel" | "/scanner" | "/agenda-geral" | "/ocorrencias";
interface NavItem {
  to: NavPath;
  label: string;
  icon: LucideIcon;
}

const RESIDENT_NAV: NavItem[] = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/reservas", label: "Minhas Reservas", icon: Ticket },
  { to: "/perfil", label: "Perfil", icon: UserRound },
];

const STAFF_NAV: NavItem[] = [
  { to: "/painel", label: "Painel", icon: LayoutDashboard },
  { to: "/scanner", label: "Scanner QR", icon: ScanLine },
  { to: "/agenda-geral", label: "Agenda Geral", icon: CalendarRange },
  { to: "/ocorrencias", label: "Ocorrências", icon: TriangleAlert },
];

function initials(nome: string) {
  const parts = nome.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const staff = isStaffRole(me.role);
  const nav = staff ? STAFF_NAV : RESIDENT_NAV;

  return (
    <div className="min-h-dvh bg-background">
      {/* Barra lateral: tablet e desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar p-5 md:flex">
        <Brand className="text-sidebar-foreground" />
        <nav aria-label="Principal" className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" }}
            >
              <Icon className="size-5 shrink-0" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <Link
          to="/perfil"
          className="grid min-h-[44px] grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-xl p-2 transition-colors hover:bg-sidebar-accent"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
            {initials(me.nome)}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{me.nome}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {staff ? ROLE_LABEL[me.role] : `Bloco ${me.bloco} · Apto ${me.apto}`}
            </span>
          </span>
        </Link>
      </aside>

      {/* Topo: celular */}
      <header className="sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border/70 bg-background/90 px-4 py-2 backdrop-blur-md md:hidden">
        <Brand subtitle={staff ? ROLE_LABEL[me.role] : `Bloco ${me.bloco} · Apto ${me.apto}`} />
        <Link
          to="/perfil"
          aria-label="Abrir perfil"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
        >
          {initials(me.nome)}
        </Link>
      </header>

      <main className="pb-safe-nav mx-auto w-full max-w-3xl px-4 pt-5 md:ml-64 md:max-w-none md:px-10 md:pb-12 md:pt-10">
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </main>

      {/* Navegação inferior: celular */}
      <nav
        aria-label="Principal"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 shadow-soft backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-4">
          {nav.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="group flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium leading-tight text-muted-foreground transition-colors"
                activeProps={{ className: "text-primary font-semibold", "aria-current": "page" }}
              >
                <span className="flex h-7 w-12 items-center justify-center rounded-full transition-colors group-aria-[current=page]:bg-accent">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-center">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
