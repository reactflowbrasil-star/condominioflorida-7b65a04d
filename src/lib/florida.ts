import type { Database, Json } from "@/integrations/supabase/types";

export type Role = Database["public"]["Enums"]["app_role"];
export type AreaCode = Database["public"]["Enums"]["area_code"];
export type ReservationStatus = Database["public"]["Enums"]["reservation_status"];
export type CheckinResult = Database["public"]["Enums"]["checkin_result"];
export type InfractionStatus = Database["public"]["Enums"]["infraction_status"];
export type Area = Database["public"]["Tables"]["areas"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export const TIME_ZONE = "America/Sao_Paulo";
/** Brasília não tem horário de verão: o deslocamento é fixo. */
const SP_OFFSET = "-03:00";
export const QR_PREFIX = "CF1:";

export interface Slot {
  label: string;
  start: string;
  end: string;
}

export interface BusyRange {
  start_at: string;
  end_at: string;
  is_mine: boolean;
}

export type SlotState = "available" | "mine" | "busy" | "past";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseSlots(config: Json): Slot[] {
  if (!Array.isArray(config)) return [];
  const slots: Slot[] = [];
  for (const item of config) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const start = item["start"];
    const end = item["end"];
    const label = item["label"];
    if (typeof start !== "string" || typeof end !== "string") continue;
    if (!HHMM.test(start) || !HHMM.test(end) || end <= start) continue;
    slots.push({ label: typeof label === "string" && label ? label : `${start}–${end}`, start, end });
  }
  return slots;
}

/** Data de hoje (AAAA-MM-DD) no fuso do condomínio. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

export function dateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dateFromKey(key: string): Date {
  const [y = 1970, m = 1, d = 1] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysToKey(key: string, days: number): string {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

export function slotInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00${SP_OFFSET}`);
}

export function dayBounds(date: string): { from: string; to: string } {
  return {
    from: slotInstant(date, "00:00").toISOString(),
    to: slotInstant(addDaysToKey(date, 1), "00:00").toISOString(),
  };
}

/**
 * Estado de um bloco na agenda. Um bloco fica ocupado quando qualquer reserva
 * ativa da área se sobrepõe a ele (ex.: salão integral ocupa almoço e noite).
 */
export function slotState(date: string, slot: Slot, busy: BusyRange[], now: Date = new Date()): SlotState {
  const start = slotInstant(date, slot.start).getTime();
  const end = slotInstant(date, slot.end).getTime();
  const overlapping = busy.filter(
    (b) => new Date(b.start_at).getTime() < end && new Date(b.end_at).getTime() > start,
  );
  if (overlapping.some((b) => b.is_mine)) return "mine";
  if (overlapping.length > 0) return "busy";
  if (end <= now.getTime()) return "past";
  return "available";
}

/** Reserva com check-in cujo horário terminou é exibida como concluída. */
export function effectiveStatus(
  status: ReservationStatus,
  endAt: string,
  now: Date = new Date(),
): ReservationStatus {
  if (status === "checked_in" && new Date(endAt).getTime() <= now.getTime()) return "completed";
  return status;
}

export function isActiveReservation(status: ReservationStatus, endAt: string, now: Date = new Date()): boolean {
  const s = effectiveStatus(status, endAt, now);
  if (s === "checked_in") return true;
  return (s === "confirmed" || s === "pending") && new Date(endAt).getTime() > now.getTime();
}

export function canCancel(
  status: ReservationStatus,
  startAt: string,
  cancelDeadlineHours: number,
  now: Date = new Date(),
): boolean {
  if (status !== "confirmed" && status !== "pending") return false;
  return now.getTime() <= new Date(startAt).getTime() - cancelDeadlineHours * 3_600_000;
}

export function buildQrPayload(token: string): string {
  return `${QR_PREFIX}${token}`;
}

export function formatShortCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

const timeFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  weekday: "short",
  day: "2-digit",
  month: "short",
});
const longFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
export const formatDay = (iso: string) => dayFmt.format(new Date(iso)).replace(/\./g, "");
export const formatRange = (startIso: string, endIso: string) => `${formatTime(startIso)} – ${formatTime(endIso)}`;
export const formatDateKeyLong = (key: string) => longFmt.format(dateFromKey(key));
export const formatDateTime = (iso: string) => `${formatDay(iso)} · ${formatTime(iso)}`;

export const STATUS_LABEL: Record<ReservationStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmada",
  checked_in: "Check-in feito",
  completed: "Concluída",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

export const CHECKIN_LABEL: Record<CheckinResult, string> = {
  success: "Acesso liberado",
  invalid: "Inválido",
  expired: "Expirado",
  duplicate: "Já utilizado",
  out_of_window: "Fora do horário",
};

export const INFRACTION_LABEL: Record<InfractionStatus, string> = {
  open: "Aberta",
  notified: "Notificada",
  resolved: "Resolvida",
};

export const ROLE_LABEL: Record<Role, string> = {
  condomino: "Condômino",
  gerente: "Gerente",
  admin: "Administração",
};

export const isStaffRole = (role: Role | null | undefined) => role === "gerente" || role === "admin";
export const homeForRole = (role: Role | null | undefined) => (isStaffRole(role) ? "/painel" : "/inicio");

export function firstName(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}

export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", hour12: false }).format(now));
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

/** Mensagem amigável: regras do banco chegam em português; o resto vira um aviso genérico. */
export function friendlyError(error: unknown): string {
  if (error && typeof error === "object") {
    const code = "code" in error ? String(error.code) : "";
    const message = "message" in error ? String(error.message) : "";
    if (code === "P0001" && message) return message;
    if (/Invalid login credentials/i.test(message)) return "E-mail ou senha incorretos.";
    if (/Email not confirmed/i.test(message)) return "Confirme seu e-mail antes de entrar.";
    if (/already registered/i.test(message)) return "Este e-mail já está cadastrado.";
    if (/Password should be/i.test(message)) return "A senha deve ter pelo menos 6 caracteres.";
    if (/rate limit/i.test(message)) return "Muitas tentativas. Aguarde um instante e tente de novo.";
    if (/Failed to fetch|NetworkError/i.test(message)) return "Sem conexão. Verifique sua internet e tente de novo.";
  }
  return "Não foi possível concluir. Tente novamente.";
}
