import type { Metadata, Viewport } from "next";
import { Nunito, Quicksand } from "next/font/google";
import type { ReactNode } from "react";
import { site } from "@/content/site";
import "@/styles/layers.css";
import "@/styles/reset.css";
import "@/styles/tokens.css";
import "@/styles/base.css";
import { SiteFooter } from "./_components/SiteFooter";
import { SiteHeader } from "./_components/SiteHeader";
import { SkipLink } from "./_components/SkipLink";
import styles from "./layout.module.css";

// Downloaded at build time and served from our own domain (ADR 0007)
const quicksand = Quicksand({ subsets: ["latin"], variable: "--font-quicksand", display: "swap" });
const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1815" },
  ],
};

type RootLayoutProps = Readonly<{ children: ReactNode }>;

const RootLayout = ({ children }: RootLayoutProps) => (
  <html lang="en" className={`${quicksand.variable} ${nunito.variable}`}>
    <body className={styles.body}>
      <SkipLink targetId="main" />
      <SiteHeader />
      <main className={styles.main} id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </body>
  </html>
);

export default RootLayout;
