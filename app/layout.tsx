import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Threat Intelligence Tarot",
  description: "Explore MITRE ATT&CK adversary groups, techniques, and tactics through a tarot-inspired intelligence deck.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

