import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Check your voice note · BriefReady",
  robots: { index: false },
};

export default function TranscriptLayout({ children }: { children: ReactNode }) {
  return children;
}
