"use client";

import { useRef, useState, useTransition } from "react";
import { approveAll } from "./actions";
import { NOT_SENT_NOTE } from "./status";

export function ApproveAll({ date, pendingCount }: { date: string; pendingCount: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (pendingCount === 0 && !done) return null;

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await approveAll(date);
      if (result.ok) {
        setDone(result.message ?? "Aprovados.");
        dialog.current?.close();
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {pendingCount > 0 ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => dialog.current?.showModal()}
        >
          {`Aprovar todos os pendentes (${pendingCount})`}
        </button>
      ) : null}
      {done ? (
        <p role="status" className="text-sm text-ok">
          {done}
        </p>
      ) : null}
      <dialog
        ref={dialog}
        aria-labelledby="aprovar-todos-titulo"
        onClose={() => setError(null)}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-ink backdrop:bg-ink/40"
      >
        <h2 id="aprovar-todos-titulo" className="text-lg font-semibold">
          {`Aprovar ${pendingCount} follow-up(s)?`}
        </h2>
        <p className="mt-2">
          Cada pendente será aprovado com a mensagem que está salva agora. Edições que você ainda
          não aprovou no cartão não entram: aprove o cartão antes, se quiser usar a edição.
        </p>
        <p className="mt-2 text-muted">{NOT_SENT_NOTE}</p>
        {error ? (
          <p role="alert" className="mt-3 text-danger">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => dialog.current?.close()}
          >
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={confirm}>
            {pending ? "Aprovando…" : "Sim, aprovar todos"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
