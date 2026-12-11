import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { getPublicAppName } from "@/config/env";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: getPublicAppName(),
  description: "Hotel room booking and management",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full w-full min-w-0 bg-surface font-sans text-on-surface antialiased">{children}</body>
    </html>
  );
}
