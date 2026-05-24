"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#071016] p-6 text-slate-100">
      <div className="max-w-lg rounded-lg border border-white/10 bg-slate-950 p-6">
        <AlertTriangle className="mb-4 h-8 w-8 text-rose-300" />
        <h1 className="text-xl font-semibold text-white">Something went wrong</h1>
        <p className="mt-3 text-sm text-slate-300">{error.message}</p>
        <Button className="mt-5" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
