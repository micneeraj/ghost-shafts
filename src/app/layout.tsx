import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { RoutesProvider } from "@/components/providers/routes-provider";
import { SiteHeader } from "@/components/site-header";

const display = Bricolage_Grotesque({
  variable: "--font-display-face",
  subsets: ["latin"],
  weight: ["500", "700", "800"],
});
const body = Inter({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ghost Shafts", template: "%s · Ghost Shafts" },
  description:
    "Old maps remember what trails forget. Check your route against recorded USGS mine features from historical topographic maps.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <RoutesProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <footer className="site-footer border-t border-border/70 mt-16">
            <div className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted-foreground flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-display text-base text-foreground">Built by Neeraj Kumar</p>
              <p className="max-w-xl leading-relaxed">
                Mine locations come from USGS historical-map digitization. A recorded point is not a current condition.
                Data sources and limits are listed on the{" "}
                <Link
                  href="/method"
                  className="underline decoration-accent/60 underline-offset-4 hover:text-foreground"
                >
                  Method &amp; Limits
                </Link>{" "}
                page.
              </p>
            </div>
          </footer>
        </RoutesProvider>
      </body>
    </html>
  );
}
