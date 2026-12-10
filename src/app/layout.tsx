import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";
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

// Downloaded at build time and served from our own domain (ADR 0007, ADR 0012)
// Cormorant Garamond isn't a variable font, so its weights are
// listed: light for large titles, the others for smaller headings.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-cormorant",
  display: "swap",
});
const jost = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap" });

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efe6d6" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1814" },
  ],
};

type RootLayoutProps = Readonly<{ children: ReactNode }>;

const RootLayout = ({ children }: RootLayoutProps) => (
  <html lang="en" className={`${cormorant.variable} ${jost.variable}`}>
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
