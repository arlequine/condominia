import type { Metadata } from "next";
import type { ReactNode } from "react";
import { currentTheme } from "../web/theme.ts";
import "./globals.css";

export const metadata: Metadata = { title: "CondominIA" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={await currentTheme()}>
      <body>{children}</body>
    </html>
  );
}
