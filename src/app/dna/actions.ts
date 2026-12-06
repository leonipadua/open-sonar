"use server";

import { revalidatePath } from "next/cache";
import { applyDnaTemplate, writeDna } from "@/core/action";

export type DnaFormState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

function refresh() {
  revalidatePath("/");
  revalidatePath("/dna");
}

export async function saveDna(_prev: DnaFormState, formData: FormData): Promise<DnaFormState> {
  const markdown = formData.get("markdown");
  if (typeof markdown !== "string" || markdown.trim() === "") {
    return { status: "error", message: "O DNA não pode ficar vazio." };
  }
  try {
    writeDna(markdown);
  } catch {
    return { status: "error", message: "Não foi possível salvar. O texto passa de 200 KB?" };
  }
  refresh();
  return { status: "saved" };
}

export async function createDnaFromTemplate(
  _prev: DnaFormState,
  formData: FormData,
): Promise<DnaFormState> {
  const template = formData.get("template");
  try {
    applyDnaTemplate(typeof template === "string" ? template : "");
  } catch {
    return { status: "error", message: "Não foi possível usar esse modelo." };
  }
  refresh();
  return { status: "saved" };
}
