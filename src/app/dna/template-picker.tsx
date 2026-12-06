"use client";

import { useActionState } from "react";
import { createDnaFromTemplate } from "./actions";
import type { DnaFormState } from "./actions";

const idle: DnaFormState = { status: "idle" };

export function TemplatePicker({ templates }: { templates: { id: string; title: string }[] }) {
  const [state, action, pending] = useActionState(createDnaFromTemplate, idle);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <div>
        <label htmlFor="template" className="label">
          Modelo
        </label>
        <select id="template" name="template" className="field" defaultValue={templates[0]?.id}>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.title}
            </option>
          ))}
        </select>
      </div>
      {state.status === "error" ? (
        <p role="alert" className="text-danger">
          {state.message}
        </p>
      ) : null}
      <div>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Copiando…" : "Começar deste modelo"}
        </button>
      </div>
    </form>
  );
}
