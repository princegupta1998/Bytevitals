"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // In production Next.js hides server error details; show the useful hints instead.
  const detailed = error.message && !/Server Components render/i.test(error.message);

  return (
    <div className="mx-auto max-w-xl rounded-xl border border-red-200 bg-red-50 p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0">
          <h2 className="font-semibold text-red-800">This page couldn&apos;t load</h2>
          {detailed ? (
            <p className="mt-1 break-words text-sm text-red-700">{error.message}</p>
          ) : (
            <p className="mt-1 text-sm text-red-700">Something went wrong on the server. Try again — if it keeps happening, check these:</p>
          )}
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-700">
            <li>
              After updating ByteVitals, run the newest file in <code className="rounded bg-red-100 px-1">supabase/migrations/</code> in the Supabase SQL
              Editor.
            </li>
            <li>Check the Vercel logs (Project → Logs) for the full error.</li>
          </ul>
          {error.digest && <p className="mt-3 font-mono text-xs text-red-500">Error ID: {error.digest}</p>}
          <button
            onClick={reset}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      </div>
    </div>
  );
}
