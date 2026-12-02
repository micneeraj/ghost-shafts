import type { Metadata } from "next";
import { CheckView } from "./check-view";

export const metadata: Metadata = { title: "Route Check" };

export default function Page() {
  return <CheckView />;
}
