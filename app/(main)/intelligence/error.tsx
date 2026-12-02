"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function IntelligenceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-xl mx-auto my-12 p-6 border-2 border-amber-200 bg-amber-50 rounded-3xl text-center space-y-3">
      <div className="inline-flex p-3 bg-amber-100 text-amber-700 rounded-2xl">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h2 className="font-serif text-2xl font-normal text-[#163829] tracking-[-0.01em]">
        Unable to Load Learning Intelligence
      </h2>
      <p className="text-xs text-neutral-600">
        {error.message || "Could not fetch your session history or ML backend status."}
      </p>
      <Button onClick={reset} variant="secondary" size="sm" className="gap-x-1.5 font-bold">
        <RefreshCw className="h-3.5 w-3.5" />
        Try Again
      </Button>
    </div>
  );
}
