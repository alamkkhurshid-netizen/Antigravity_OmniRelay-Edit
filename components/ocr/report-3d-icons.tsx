"use client";

import React from "react";
import type { LabSystemGroup } from "@/lib/ocr/types";

/**
 * Custom glossy 3D SVG badges (layered gradients + specular highlight + soft drop shadow)
 * for Synthycon Doctor Smart Report View & Patient Care Pass.
 */
export function Organ3DBadge({
  group,
  size = 28,
}: {
  group: LabSystemGroup | "rx" | "lifestyle" | "doctor" | "pdf";
  size?: number;
}) {
  const palette: Record<string, { a: string; b: string; glyph: string }> = {
    kidney: { a: "#FB7185", b: "#9F1239", glyph: "M9 8c-2 0-3 2-3 4s1 4 3 4c1.2 0 2-.8 2-2s-.6-2-1.5-2M15 8c2 0 3 2 3 4s-1 4-3 4c-1.2 0-2-.8-2-2s.6-2 1.5-2" },
    diabetes: { a: "#FBBF24", b: "#B45309", glyph: "M12 6c-2.5 3.4-4 5.5-4 7.5a4 4 0 0 0 8 0c0-2-1.5-4.1-4-7.5z" },
    lipids: { a: "#F472B6", b: "#9D174D", glyph: "M12 18s-5.5-3.4-5.5-7.2A3.3 3.3 0 0 1 12 8.4a3.3 3.3 0 0 1 5.5 2.4C17.5 14.6 12 18 12 18z" },
    blood: { a: "#EF4444", b: "#991B1B", glyph: "M12 6.5c-2.6 3.5-4 5.6-4 7.5a4 4 0 0 0 8 0c0-1.9-1.4-4-4-7.5z" },
    liver: { a: "#34D399", b: "#065F46", glyph: "M6.5 13.5C6.5 9.8 9.2 8 13.5 8c2.2 0 4 1 4 2.8 0 2.5-3 4.7-7.5 5.2-2.2.2-3.5-.8-3.5-2.5z" },
    thyroid: { a: "#60A5FA", b: "#1E40AF", glyph: "M8 9c1.5 0 2.5 1.5 4 1.5S14.5 9 16 9c1.2 0 2 1.2 2 3s-.8 3-2 3c-1.5 0-2.5-1.5-4-1.5S9.5 15 8 15c-1.2 0-2-1.2-2-3s.8-3 2-3z" },
    other: { a: "#818CF8", b: "#3730A3", glyph: "M8 12h8M12 8v8" },
    rx: { a: "#38BDF8", b: "#0369A1", glyph: "M8 8h5a2.5 2.5 0 0 1 0 5H8V8zm4 5l4 4" },
    lifestyle: { a: "#2DD4BF", b: "#0F766E", glyph: "M7 13l3 3 7-7" },
    doctor: { a: "#818CF8", b: "#312E81", glyph: "M9 7v4a3 3 0 0 0 6 0V7M12 14v3.5a2 2 0 0 0 4 0V15" },
    pdf: { a: "#F87171", b: "#991B1B", glyph: "M8 6h5l3 3v9H8V6zm5 0v3h3" },
  };
  const cfg = palette[group] ?? palette.other;
  const uid = `g3d_${group}_${size}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className="shrink-0 drop-shadow-[0_3px_5px_rgba(15,23,42,0.22)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={uid} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={cfg.a} />
          <stop offset="100%" stopColor={cfg.b} />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="21" height="21" rx="7" fill={`url(#${uid})`} />
      <ellipse cx="9" cy="6" rx="6" ry="2.2" fill="rgba(255,255,255,0.28)" />
      <path
        d={cfg.glyph}
        fill="none"
        stroke="white"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
