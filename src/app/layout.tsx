import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Open Sonar",
  description:
    "Lead nurturing personalizado com o seu agente de IA, com aprovação humana antes de qualquer envio.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
