import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Check an approval receipt · BriefReady",
  description: "Paste a client's reply to see which version they answered, when, and whether anything was changed since.",
};

export default function ReceiptLayout({ children }: { children: ReactNode }) {
  return children;
}
