import { describe, expect, it } from "vitest";

import { buildQrPayload, canCancel, effectiveStatus, parseSlots, slotInstant, slotState, type BusyRange } from "@/lib/florida";

const range = (date: string, start: string, end: string, is_mine = false): BusyRange => ({
  start_at: slotInstant(date, start).toISOString(),
  end_at: slotInstant(date, end).toISOString(),
  is_mine,
});
const before = new Date("2027-01-01T12:00:00-03:00");

describe("agenda sem conflito", () => {
  it("bloco da piscina reservado por outro morador aparece como ocupado, sem dados pessoais", () => {
    const busy = [range("2027-01-10", "08:00", "14:00")];
    expect(slotState("2027-01-10", { label: "Manhã", start: "08:00", end: "14:00" }, busy, before)).toBe("busy");
    expect(slotState("2027-01-10", { label: "Tarde", start: "14:00", end: "20:00" }, busy, before)).toBe("available");
    expect(Object.keys(busy[0] ?? {})).toEqual(["start_at", "end_at", "is_mine"]);
  });

  it("salão em período integral ocupa também os períodos parciais", () => {
    const busy = [range("2027-01-10", "10:00", "22:00")];
    expect(slotState("2027-01-10", { label: "Almoço", start: "10:00", end: "16:00" }, busy, before)).toBe("busy");
    expect(slotState("2027-01-10", { label: "Noite", start: "16:00", end: "22:00" }, busy, before)).toBe("busy");
  });

  it("marca a própria reserva e os horários já encerrados", () => {
    const busy = [range("2027-01-10", "14:00", "20:00", true)];
    expect(slotState("2027-01-10", { label: "Tarde", start: "14:00", end: "20:00" }, busy, before)).toBe("mine");
    expect(slotState("2026-12-31", { label: "Manhã", start: "08:00", end: "14:00" }, [], before)).toBe("past");
  });

  it("usa o horário de Brasília para montar o bloco", () => {
    expect(slotInstant("2027-01-10", "08:00").toISOString()).toBe("2027-01-10T11:00:00.000Z");
  });
});

describe("regras de reserva", () => {
  it("cancelamento só até o prazo antes do início", () => {
    const start = "2027-01-10T14:00:00-03:00";
    expect(canCancel("confirmed", start, 2, new Date("2027-01-10T11:59:00-03:00"))).toBe(true);
    expect(canCancel("confirmed", start, 2, new Date("2027-01-10T12:01:00-03:00"))).toBe(false);
    expect(canCancel("checked_in", start, 2, new Date("2027-01-09T10:00:00-03:00"))).toBe(false);
  });

  it("reserva com check-in vira concluída quando o horário termina", () => {
    const end = "2027-01-10T20:00:00-03:00";
    expect(effectiveStatus("checked_in", end, new Date("2027-01-10T19:00:00-03:00"))).toBe("checked_in");
    expect(effectiveStatus("checked_in", end, new Date("2027-01-10T20:30:00-03:00"))).toBe("completed");
  });

  it("o QR nunca leva o ID da reserva, só o token temporário", () => {
    expect(buildQrPayload("abc123")).toBe("CF1:abc123");
  });

  it("ignora horários mal configurados", () => {
    expect(parseSlots([{ label: "Ok", start: "08:00", end: "14:00" }, { start: "20:00", end: "10:00" }, "x"])).toEqual([
      { label: "Ok", start: "08:00", end: "14:00" },
    ]);
  });
});
