import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "CondominIA" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
