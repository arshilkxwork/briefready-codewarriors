import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://briefready-lyart-nine.vercel.app/"),
  title: "BriefReady: turn a vague client request into a checked brief",
  description:
    "Paste a client's request. BriefReady separates what they confirmed from what's unclear or missing, quotes their words, and writes the questions to send back.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
