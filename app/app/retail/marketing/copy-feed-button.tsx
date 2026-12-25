"use client";

import { useState } from "react";

export function CopyFeedButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="text-blue-600 hover:underline font-bold px-2 cursor-pointer"
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}
