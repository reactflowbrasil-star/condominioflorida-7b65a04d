import { supabase } from "@/integrations/supabase/client";
import type { BusyRange, CheckinResult, InfractionStatus, Role } from "@/lib/florida";
import { dayBounds } from "@/lib/florida";

export interface Me {
  id: string;
  email: string;
  nome: string;
  bloco: string;
  apto: string;
  ativo: boolean;
  role: Role;
}

const ROLE_RANK: Record<Role, number> = { condomino: 0, gerente: 1, admin: 2 };

export async function fetchMe(userId: string, email: string): Promise<Me> {
  const [profile, roles] = await Promise.all([
    supabase.from("profiles").select("id, nome, bloco, apto, ativo").eq("id", userId).single(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (profile.error) throw profile.error;
  if (roles.error) throw roles.error;
  const role = roles.data.reduce<Role>((best, r) => (ROLE_RANK[r.role] > ROLE_RANK[best] ? r.role : best), "condomino");
  return { ...profile.data, email, role };
}

export async function fetchAreas() {
  const { data, error } = await supabase.from("areas").select("*").order("code");
  if (error) throw error;
  return data;
}

export async function fetchAvailability(areaId: string, from: string, to: string): Promise<BusyRange[]> {
  const { data, error } = await supabase.rpc("get_availability", { _area_id: areaId, _from: from, _to: to });
  if (error) throw error;
  return data;
}

export async function createReservation(input: {
  areaId: string;
  date: string;
  start: string;
  end: string;
  notes: string;
}) {
  const { data, error } = await supabase.rpc("create_reservation", {
    _area_id: input.areaId,
    _date: input.date,
    _slot_start: input.start,
    _slot_end: input.end,
    _notes: input.notes,
  });
  if (error) throw error;
  return data;
}

export async function cancelReservation(id: string) {
  const { error } = await supabase.rpc("cancel_reservation", { _reservation_id: id });
  if (error) throw error;
}

const RESERVATION_SELECT =
  "id, user_id, start_at, end_at, status, notes, created_at, areas(id, code, nome, cancel_deadline_hours, checkin_tolerance_min)";

export async function fetchMyReservations(userId: string) {
  const { data, error } = await supabase
    .from("reservations")
    .select(RESERVATION_SELECT)
    .eq("user_id", userId)
    .order("start_at", { ascending: false })
    .order("id")
    .limit(200);
  if (error) throw error;
  return data;
}
export type MyReservation = Awaited<ReturnType<typeof fetchMyReservations>>[number];

export async function fetchReservationStatus(id: string) {
  const { data, error } = await supabase.from("reservations").select("status").eq("id", id).single();
  if (error) throw error;
  return data.status;
}

export interface QrToken {
  token: string;
  short_code: string;
  expires_at: string;
}

export async function generateQrToken(reservationId: string): Promise<QrToken> {
  const { data, error } = await supabase.rpc("generate_qr_token", { _reservation_id: reservationId });
  if (error) throw error;
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d["token"] !== "string" || typeof d["short_code"] !== "string" || typeof d["expires_at"] !== "string") {
    throw new Error("Resposta inesperada ao gerar o QR Code.");
  }
  return { token: d["token"], short_code: d["short_code"], expires_at: d["expires_at"] };
}

export interface CheckinOutcome {
  result: CheckinResult;
  reason: string;
  reservation?: { nome: string; bloco: string; apto: string; area: string; start_at: string; end_at: string };
}

export async function validateQr(code: string): Promise<CheckinOutcome> {
  const { data, error } = await supabase.rpc("validate_qr_checkin", { _code: code });
  if (error) throw error;
  return data as unknown as CheckinOutcome;
}

export async function fetchMyInfractions(userId: string) {
  const { data, error } = await supabase
    .from("infractions")
    .select("id, descricao, status, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data;
}

export async function updateMyName(userId: string, nome: string) {
  const { error } = await supabase.from("profiles").update({ nome }).eq("id", userId);
  if (error) throw error;
}

// ---------- Gerência ----------

export async function fetchDayReservations(date: string) {
  const { from, to } = dayBounds(date);
  const { data, error } = await supabase
    .from("reservations")
    .select("id, start_at, end_at, status, notes, areas(id, code, nome), profiles(nome, bloco, apto)")
    .gte("start_at", from)
    .lt("start_at", to)
    .order("start_at")
    .order("id");
  if (error) throw error;
  return data;
}
export type StaffReservation = Awaited<ReturnType<typeof fetchDayReservations>>[number];

async function countReservations(from: string, to: string, statuses: ("confirmed" | "checked_in" | "completed" | "no_show" | "pending")[]) {
  const { count, error } = await supabase
    .from("reservations")
    .select("id", { count: "exact", head: true })
    .gte("start_at", from)
    .lt("start_at", to)
    .in("status", statuses);
  if (error) throw error;
  return count ?? 0;
}

export async function fetchKpis(date: string) {
  const { from, to } = dayBounds(date);
  const [total, checkedIn, pending, noShow] = await Promise.all([
    countReservations(from, to, ["pending", "confirmed", "checked_in", "completed", "no_show"]),
    countReservations(from, to, ["checked_in", "completed"]),
    countReservations(from, to, ["pending", "confirmed"]),
    supabase.from("no_show_candidates").select("reservation_id", { count: "exact", head: true }),
  ]);
  if (noShow.error) throw noShow.error;
  return { total, checkedIn, pending, noShow: noShow.count ?? 0 };
}

export async function fetchNoShowCandidates() {
  const { data, error } = await supabase
    .from("no_show_candidates")
    .select("*")
    .order("end_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}
export type NoShowCandidate = Awaited<ReturnType<typeof fetchNoShowCandidates>>[number];

export async function registerInfraction(reservationId: string, descricao: string, markNoShow: boolean) {
  const { error } = await supabase.rpc("register_infraction", {
    _reservation_id: reservationId,
    _descricao: descricao,
    _mark_no_show: markNoShow,
  });
  if (error) throw error;
}

export async function fetchInfractions() {
  const { data, error } = await supabase
    .from("infractions")
    .select(
      "id, descricao, status, created_at, morador:profiles!infractions_user_id_fkey(nome, bloco, apto), reservations(start_at, end_at, areas(nome))",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data;
}
export type InfractionRow = Awaited<ReturnType<typeof fetchInfractions>>[number];

export async function updateInfractionStatus(id: string, status: InfractionStatus) {
  const { error } = await supabase.from("infractions").update({ status }).eq("id", id);
  if (error) throw error;
}

export async function fetchRecentCheckins(date: string) {
  const { from, to } = dayBounds(date);
  const { data, error } = await supabase
    .from("check_ins")
    .select("id, scanned_at, result, reason, reservations(areas(nome), profiles(nome, bloco, apto))")
    .gte("scanned_at", from)
    .lt("scanned_at", to)
    .order("scanned_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return data;
}

export async function setAreaActive(id: string, ativa: boolean) {
  const { error } = await supabase.from("areas").update({ ativa }).eq("id", id);
  if (error) throw error;
}
