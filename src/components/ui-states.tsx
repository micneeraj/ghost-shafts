import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { NO_FEATURES_TEXT } from "@/lib/engine";

export function LoadingBlock({ label = "Checking the USGS mine dataset…" }: { label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-3/4" />
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4">
      <p className="font-medium text-foreground">{message}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        This is a service error, not a result. No features are shown as zero.
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Retry USGS request
        </Button>
      )}
    </div>
  );
}

export function ZeroResult({ routeName }: { routeName?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-foreground/20 bg-card/60 p-5">
      <p className="font-display text-lg text-foreground">No recorded mine features</p>
      <p className="mt-1 text-sm text-muted-foreground">{NO_FEATURES_TEXT}</p>
      {routeName && <p className="mt-2 text-xs text-muted-foreground">{routeName}</p>}
    </div>
  );
}

export function EmptyRoutes() {
  return (
    <div className="rounded-2xl border border-border bg-card/70 p-8 text-center">
      <p className="font-display text-xl">No routes loaded yet</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Load the Central City demo or drop one or more GPX files on the home page.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Link
          href="/check?demo=1"
          className="whitespace-nowrap rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Try the Central City demo
        </Link>
        <Link href="/" className="whitespace-nowrap rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary">
          Upload GPX
        </Link>
      </div>
    </div>
  );
}
