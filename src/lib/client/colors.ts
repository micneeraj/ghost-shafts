import type { Tier } from "@/lib/engine/types";

/** Hex values for MapLibre paint (CSS variables are not available inside the canvas). */
export const ROUTE_HEX = ["#2ee6c5", "#8fb4ff", "#c79bff", "#f2a0c8"];
export const TIER_HEX: Record<Tier, string> = { 1: "#f5b841", 2: "#e8793a", 3: "#d9c39a", 4: "#8b949e" };
export const TIER_RADIUS: Record<Tier, number> = { 1: 7, 2: 6, 3: 5, 4: 4.5 };
