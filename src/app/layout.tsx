import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NavFallback, NavLinks } from "./_components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Open Sonar", template: "%s · Open Sonar" },
  description:
    "Lead nurturing personalizado com o seu agente de IA, com aprovação humana antes de qualquer envio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-10 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
        >
          Pular para o conteúdo
        </a>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-3">
            <Link href="/" className="text-base font-semibold tracking-tight text-ink">
              Open Sonar
            </Link>
            <nav aria-label="Principal">
              <Suspense fallback={<NavFallback />}>
                <NavLinks />
              </Suspense>
            </nav>
          </div>
        </header>
        <main id="conteudo" className="mx-auto max-w-6xl px-6 py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
