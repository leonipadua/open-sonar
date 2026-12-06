"use server";

import { revalidatePath } from "next/cache";
import { approveAllPending, decide } from "@/core/action";
import { isBatchDate } from "./batch-date";

export type ReviewResult = { ok: true; message?: string } | { ok: false; message: string };

const MAX_MESSAGE = 5000;
const MAX_REASON = 500;

function refresh(date: string) {
  revalidatePath("/");
  revalidatePath("/lote");
  revalidatePath(`/lote/${date}`);
  revalidatePath(`/lote/${date}/imprimir`);
}

function fail(error: unknown): ReviewResult {
  return { ok: false, message: error instanceof Error ? error.message : "Algo deu errado." };
}

export async function approveItem(
  date: string,
  slug: string,
  message: string,
): Promise<ReviewResult> {
  if (!isBatchDate(date) || typeof slug !== "string" || typeof message !== "string") {
    return { ok: false, message: "Pedido inválido." };
  }
  const text = message.trim();
  if (text === "") return { ok: false, message: "A mensagem não pode ficar vazia." };
  if (text.length > MAX_MESSAGE) return { ok: false, message: "A mensagem está longa demais." };
  try {
    decide(slug, date, "approve", { message: text });
  } catch (error) {
    return fail(error);
  }
  refresh(date);
  return { ok: true };
}

export async function rejectItem(
  date: string,
  slug: string,
  reason: string,
): Promise<ReviewResult> {
  if (!isBatchDate(date) || typeof slug !== "string" || typeof reason !== "string") {
    return { ok: false, message: "Pedido inválido." };
  }
  try {
    decide(slug, date, "reject", { reason: reason.trim().slice(0, MAX_REASON) || undefined });
  } catch (error) {
    return fail(error);
  }
  refresh(date);
  return { ok: true };
}

export async function approveAll(date: string): Promise<ReviewResult> {
  if (!isBatchDate(date)) return { ok: false, message: "Pedido inválido." };
  try {
    const { approved } = approveAllPending(date);
    refresh(date);
    return { ok: true, message: `${approved} follow-up(s) aprovado(s).` };
  } catch (error) {
    return fail(error);
  }
}
