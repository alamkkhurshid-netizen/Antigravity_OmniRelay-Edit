"use client";

import { useRef } from "react";
import { MessageSquare } from "lucide-react";
import { dispatchAskCopilot, type AskCopilotPayload } from "@/lib/copilot/ask-copilot-event";

interface AskCopilotButtonProps {
  payload: AskCopilotPayload;
  label?: string;
  size?: "sm" | "md";
  className?: string;
  disabled?: boolean;
}

const BASE_CLASS =
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

const SIZE_CLASSES: Record<"sm" | "md", string> = {
  sm: "h-8 px-2.5 text-xs",
  md: "h-9 px-3 text-xs",
};

export function AskCopilotButton({
  payload,
  label = "Ask Copilot",
  size = "sm",
  className,
  disabled = false,
}: AskCopilotButtonProps) {
  const lastClickRef = useRef<number>(0);

  function handleClick() {
    const now = Date.now();
    if (now - lastClickRef.current < 1500) return;
    lastClickRef.current = now;
    dispatchAskCopilot(payload);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      className={`${BASE_CLASS} ${SIZE_CLASSES[size]}${className ? ` ${className}` : ""}`}
      aria-label={`Ask Copilot to explain: ${payload.title}`}
    >
      <MessageSquare className="size-3.5 text-[#0F766E]" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
