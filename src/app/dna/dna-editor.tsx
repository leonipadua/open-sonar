"use client";

import { useActionState, useState } from "react";
import type { ReactNode } from "react";
import { saveDna } from "./actions";
import type { DnaFormState } from "./actions";

const idle: DnaFormState = { status: "idle" };

export function DnaEditor({ initial, children }: { initial: string; children: ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(saveDna, idle);

  if (!editing) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            Editar
          </button>
        </div>
        {children}
      </div>
    );
  }

  return (
    <form action={action} className="flex max-w-3xl flex-col gap-3">
      <label htmlFor="markdown" className="label">
        Conteúdo do company_dna.md (Markdown)
      </label>
      <textarea
        id="markdown"
        name="markdown"
        defaultValue={initial}
        rows={28}
        spellCheck={false}
        className="field font-mono text-sm leading-relaxed"
      />
      {state.status === "error" ? (
        <p role="alert" className="text-danger">
          {state.message}
        </p>
      ) : null}
      {state.status === "saved" ? (
        <p role="status" className="text-ok">
          Salvo.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" className="btn" onClick={() => setEditing(false)} disabled={pending}>
          Voltar para a leitura
        </button>
      </div>
    </form>
  );
}
