import type { Metadata } from "next";
import { LandingView } from "./landing-view";

export const metadata: Metadata = {
  title: "Old maps remember what trails forget",
  description:
    "Check a GPX route against the USGS database of mine features digitized from 1886–2006 topographic maps.",
};

export default function Page() {
  return <LandingView />;
}
