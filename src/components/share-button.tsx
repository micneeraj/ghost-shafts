"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { permalinkFor } from "@/lib/client/share";
import type { Route } from "@/lib/engine/types";

export function ShareButton({ routes }: { routes: Route[] }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function make() {
    const url = permalinkFor(window.location.origin, routes);
    setLink(url);
    navigator.clipboard?.writeText(url).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button variant="outline" size="sm" onClick={make} disabled={routes.length === 0}>
        Share report link
      </Button>
      {link && (
        <div className="w-full max-w-md text-right">
          <label className="sr-only" htmlFor="permalink">
            Permalink
          </label>
          <input
            id="permalink"
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground"
          />
          <p className="mt-1 text-xs text-muted-foreground" role="status">
            {copied
              ? "Copied. The route geometry is inside the link; no data is stored on a server."
              : "Copy this link. The route geometry is inside it; nothing is stored on a server."}
          </p>
        </div>
      )}
    </div>
  );
}
