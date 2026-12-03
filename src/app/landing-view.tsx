"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useRoutes } from "@/components/providers/routes-provider";
import { Button } from "@/components/ui/button";
import { loadDemoRoutes } from "@/lib/client/demo";
import { readGpxFiles, MAX_FILE_BYTES } from "@/lib/client/upload";

const fade = (d: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: d, ease: "easeOut" as const },
});

export function LandingView() {
  const router = useRouter();
  const { setRoutes, addRoutes } = useRoutes();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function tryDemo() {
    setBusy(true);
    setError(null);
    try {
      setRoutes(await loadDemoRoutes());
      router.push("/compare");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The demo could not be loaded.");
      setBusy(false);
    }
  }

  async function handleFiles(list: FileList | File[] | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    setBusy(true);
    setError(null);
    const { routes, errors } = await readGpxFiles(files, "u");
    if (errors.length) setError(errors.join(" "));
    if (routes.length === 0) {
      setBusy(false);
      return;
    }
    addRoutes(routes);
    router.push("/check");
  }

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="ghost-texture pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-16 md:grid-cols-[1.15fr_1fr] md:items-center md:min-h-[85svh] md:pt-24">
          <div>
            <motion.p {...fade(0)} className="text-xs uppercase tracking-[0.25em] text-tier1">
              USGS historical mine records · United States
            </motion.p>
            <motion.h1 {...fade(0.08)} className="font-display mt-4 text-5xl leading-[1.02] sm:text-6xl">
              Old maps remember what trails forget.
            </motion.h1>
            <motion.p {...fade(0.16)} className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground">
              Upload a GPX route. Ghost Shafts checks it against USGS mine features digitized from historical
              topographic maps (1886–2006) and lists each recorded point within 50 m of your trail, with the sheet it
              came from.
            </motion.p>
            <motion.div {...fade(0.24)} className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={tryDemo} disabled={busy} className="h-11 px-5 text-base">
                {busy ? "Loading demo…" : "Compare the Central City routes"}
              </Button>
              <a
                href="/method"
                className="text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground"
              >
                What this can and can’t tell you
              </a>
            </motion.div>
            <motion.p {...fade(0.3)} className="mt-6 max-w-xl text-sm text-muted-foreground">
              The demo loads two real routes from Central City, Colorado. Route A follows the Fast Money and Hard Money
              trails and has one recorded mine shaft within 50 m. Route B follows the Easy Money trail and has none.
            </motion.p>
          </div>

          <motion.div {...fade(0.2)} className="flex flex-col gap-4">
            <label
              htmlFor="gpx-input"
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`group flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring ${dragOver ? "border-accent bg-accent/10" : "border-border bg-card/60 hover:border-foreground/30"}`}
            >
              <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" className="mb-4">
                <circle
                  cx="28"
                  cy="28"
                  r="25"
                  fill="none"
                  stroke="#f5b841"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
                <path
                  d="M28 16v22M17 27l11 11 11-11"
                  fill="none"
                  stroke="#ece9e1"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="font-display text-xl">Drop one or more GPX routes</span>
              <span className="mt-2 max-w-xs text-sm text-muted-foreground">
                Or click to choose files. Multiple tracks and segments are kept separate. Max 10 MB each.
              </span>
              <input
                id="gpx-input"
                type="file"
                accept=".gpx,application/gpx+xml"
                multiple
                className="sr-only"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
            {error && (
              <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                {error}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Files stay in your browser. Only the bounding box of each route is sent to the USGS services via this
              site’s proxy.
            </p>
          </motion.div>
        </div>
      </section>

      {/* How it reads */}
      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            [
              "1 · Match",
              "Every recorded point from the USGS Mine Symbols layer within 50 m of any part of your route is listed.",
            ],
            [
              "2 · Trace",
              "Each record shows its type, distance, the historical map it was digitized from, and a link to the USGS source record.",
            ],
            [
              "3 · Read it honestly",
              "A recorded point is a map symbol from 1886–2006. Its condition today is unknown. Zero results are shown as zero.",
            ],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-border bg-card/70 p-5">
              <p className="font-display text-lg">{t}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          Max file size {Math.round(MAX_FILE_BYTES / 1048576)} MB per GPX.
        </p>
      </section>
    </div>
  );
}

