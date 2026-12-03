import { Suspense } from "react";
import { HomeGate } from "@/app/home-gate";

export default function Home() {
  return (
    <Suspense fallback={<p className="p-6">Loading...</p>}>
      <HomeGate />
    </Suspense>
  );
}
