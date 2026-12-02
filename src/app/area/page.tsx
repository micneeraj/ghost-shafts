import type { Metadata } from "next";
import { AreaView } from "./area-view";

export const metadata: Metadata = { title: "Area Scan" };

export default function Page() {
  return <AreaView />;
}
