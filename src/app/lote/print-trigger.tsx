"use client";

import { useEffect } from "react";

/** Opens the browser's print dialog once the page is ready; the user saves it as PDF. */
export function PrintTrigger() {
  useEffect(() => {
    const id = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <button type="button" className="btn print:hidden" onClick={() => window.print()}>
      Imprimir ou salvar como PDF
    </button>
  );
}
