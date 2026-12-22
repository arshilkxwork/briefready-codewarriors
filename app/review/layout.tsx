import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Review your project scope · BriefReady",
  robots: { index: false },
};

export default function ReviewLayout({ children }: { children: ReactNode }) {
  return children;
}
