"use client";

import { useActionState, useState } from "react";
import { FIELD_LABELS, SKIP_REASONS } from "../_lib/format";
import { importLeadsFile, uploadLeadsFile } from "./actions";
import type { ImportState, UploadState } from "./actions";

const ACCEPT = ".xlsx,.csv,.pdf,.docx,.txt,.md";
const FIELD_ORDER = ["name", "phone", "email", "company", "role", "source", "notes"] as const;
const idle = { status: "idle" } as const;
const MAPPING_HINT = "Ajuste qual coluna alimenta cada campo.";
const FILE_HELP =
  "Planilhas (.xlsx, .csv) viram lista de leads. PDF, Word, texto e Markdown são convertidos para o agente ler. Até 10 MB.";

export function UploadFlow() {
  const [round, setRound] = useState(0);
  return <Flow key={round} onReset={() => setRound((n) => n + 1)} />;
}

function Flow({ onReset }: { onReset: () => void }) {
  const [upload, uploadAction, uploading] = useActionState<UploadState, FormData>(
    uploadLeadsFile,
    idle,
  );
  const [imported, importAction, importing] = useActionState<ImportState, FormData>(
    importLeadsFile,
    idle,
  );

  if (imported.status === "done") {
    const { created, skipped } = imported;
    const summary = `${created.length} lead(s) criado(s), ${skipped.length} ignorado(s).`;
    return (
      <div className="flex flex-col gap-3" role="status">
        <p className="font-semibold">{summary}</p>
        {skipped.length > 0 ? (
          <ul className="list-disc pl-5 text-muted">
            {skipped.map((item, i) => (
              <li key={`${item.name}-${i}`}>
                {item.name}: {SKIP_REASONS[item.reason] ?? item.reason}
              </li>
            ))}
          </ul>
        ) : null}
        <div>
          <button type="button" className="btn" onClick={onReset}>
            Enviar outro arquivo
          </button>
        </div>
      </div>
    );
  }

  if (upload.status === "text") {
    return (
      <div className="flex flex-col gap-3" role="status">
        <p className="font-semibold">Arquivo convertido.</p>
        <p>
          Peça ao seu agente para extrair os leads com a skill <code>sonar-ingest</code>.
        </p>
        <p className="text-sm text-muted">{`Texto normalizado em ${upload.normalizedPath}`}</p>
        <div>
          <button type="button" className="btn" onClick={onReset}>
            Enviar outro arquivo
          </button>
        </div>
      </div>
    );
  }

  if (upload.status === "table") {
    return (
      <form action={importAction} className="flex flex-col gap-5">
        <input type="hidden" name="stored" value={upload.stored} />
        <div>
          <p className="font-semibold">Confira as colunas antes de importar</p>
          <p className="text-muted">{`${upload.rowCount} linha(s) encontradas. ${MAPPING_HINT}`}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FIELD_ORDER.map((field) => {
            const detected = upload.mapping[field];
            return (
              <div key={field}>
                <label htmlFor={`map_${field}`} className="label">
                  {FIELD_LABELS[field]}
                </label>
                <select
                  id={`map_${field}`}
                  name={`map_${field}`}
                  className="field"
                  defaultValue={detected === undefined ? "" : String(detected)}
                >
                  <option value="">(não usar)</option>
                  {upload.headers.map((header, i) => (
                    <option key={i} value={i}>
                      {header || `Coluna ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-max text-left text-sm">
            <caption className="sr-only">Primeiras linhas do arquivo</caption>
            <thead className="bg-sunken">
              <tr>
                {upload.headers.map((header, i) => (
                  <th key={i} scope="col" className="px-3 py-2 font-semibold">
                    {header || `Coluna ${i + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {upload.previewRows.map((row, r) => (
                <tr key={r}>
                  {upload.headers.map((_, c) => (
                    <td key={c} className="px-3 py-2">
                      {row[c]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {imported.status === "error" ? (
          <p role="alert" className="text-danger">
            {imported.message}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary" disabled={importing}>
            {importing ? "Importando…" : "Importar leads"}
          </button>
          <button type="button" className="btn" onClick={onReset} disabled={importing}>
            Cancelar
          </button>
        </div>
      </form>
    );
  }

  return (
    <form action={uploadAction} className="flex flex-col gap-3">
      <div>
        <label htmlFor="file" className="label">
          Arquivo com os leads
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept={ACCEPT}
          required
          aria-describedby="file-help"
          className="field py-1.5"
        />
        <p id="file-help" className="mt-1 text-sm text-muted">
          {FILE_HELP}
        </p>
      </div>
      {upload.status === "error" ? (
        <p role="alert" className="text-danger">
          {upload.message}
        </p>
      ) : null}
      <div>
        <button type="submit" className="btn btn-primary" disabled={uploading}>
          {uploading ? "Lendo o arquivo…" : "Enviar e conferir"}
        </button>
      </div>
    </form>
  );
}
