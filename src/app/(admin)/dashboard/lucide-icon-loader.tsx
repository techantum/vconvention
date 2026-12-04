"use client";

import Script from "next/script";

declare global {
  interface Window {
    lucide?: {
      createIcons: () => void;
    };
  }
}

export function LucideIconLoader() {
  return (
    <Script
      src="https://unpkg.com/lucide@latest"
      strategy="afterInteractive"
      onLoad={() => window.lucide?.createIcons()}
    />
  );
}
