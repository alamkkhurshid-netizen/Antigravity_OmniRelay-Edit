"use client";

import { useEffect } from "react";
import { AlertCircle } from "lucide-react";
import { AskCopilotButton } from "@/components/copilot/ask-copilot-button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Workspace Error:", error);
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="flex flex-col items-center max-w-md p-8 text-center bg-white border rounded-2xl shadow-sm border-slate-200">
        <div className="flex items-center justify-center w-12 h-12 mb-4 rounded-full bg-red-100 text-red-600">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="mb-2 text-xl font-bold text-slate-900">Something went wrong</h2>
        <p className="mb-6 text-sm text-slate-500">
          We encountered an error loading this workspace page. You can try refreshing the page or checking your connection.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={() => reset()}
            className="inline-flex h-8 items-center justify-center px-4 text-xs font-semibold text-white transition-colors rounded-lg bg-[#2E37A4] hover:bg-[#232a82] cursor-pointer"
          >
            Try again
          </button>
          <AskCopilotButton
            payload={{
              title: "Workspace page error",
              message: "A workspace page failed to load. Explain safe troubleshooting steps without exposing stack traces.",
              sourcePage: "/app",
              alertCode: "page_load_error",
              destinationHref: "/app",
            }}
          />
        </div>
      </div>
    </div>
  );
}
