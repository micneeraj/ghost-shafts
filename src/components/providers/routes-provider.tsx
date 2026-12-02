"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Route } from "@/lib/engine/types";

const KEY = "gs.routes.v1";

interface RoutesCtx {
  routes: Route[];
  ready: boolean;
  setRoutes: (r: Route[]) => void;
  addRoutes: (r: Route[]) => void;
  clear: () => void;
}

const Ctx = createContext<RoutesCtx | null>(null);

export function RoutesProvider({ children }: { children: React.ReactNode }) {
  const [routes, setRoutesState] = useState<Route[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      // Hydrating from sessionStorage has to happen after mount (no storage on the server).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setRoutesState(JSON.parse(raw) as Route[]);
    } catch {
      /* ignore corrupt session data */
    }
    setReady(true);
  }, []);

  const persist = useCallback((next: Route[]) => {
    setRoutesState(next);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage full or disabled: routes still live in memory */
    }
  }, []);

  const setRoutes = useCallback((r: Route[]) => persist(r), [persist]);
  const addRoutes = useCallback(
    (r: Route[]) =>
      setRoutesState((prev) => {
        const next = [...prev, ...r];
        try {
          sessionStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      }),
    [],
  );
  const clear = useCallback(() => persist([]), [persist]);

  const value = useMemo(
    () => ({ routes, ready, setRoutes, addRoutes, clear }),
    [routes, ready, setRoutes, addRoutes, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRoutes(): RoutesCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRoutes must be used inside RoutesProvider");
  return v;
}
