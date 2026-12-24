"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Crop, Loader2, RotateCw, Sparkles, X } from "lucide-react";
import {
  prepareClinicalScanImage,
  renderClinicalScanToDataUrl,
} from "@/lib/ocr/preprocess-client";
import type { OcrFilterMode, OcrNormalizedPoint } from "@/lib/ocr/types";

const FULL_CORNERS: [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint] = [
  { x: 0.03, y: 0.03 },
  { x: 0.97, y: 0.03 },
  { x: 0.97, y: 0.97 },
  { x: 0.03, y: 0.97 },
];

export function ClinicalScanCropper({
  file,
  mode,
  title,
  onCancel,
  onReady,
}: {
  file: File;
  mode: "rx" | "lab";
  title?: string;
  onCancel: () => void;
  onReady: (result: {
    file: File;
    base64: string;
    mimeType: string;
    previewUrl: string | null;
    filterMode: OcrFilterMode;
  }) => void;
}) {
  const isPdf = file.type === "application/pdf";
  const [stage, setStage] = useState<"crop" | "enhance">(isPdf ? "enhance" : "crop");
  const [rotateDeg, setRotateDeg] = useState<0 | 90 | 180 | 270>(0);
  const [corners, setCorners] = useState<
    [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint]
  >(FULL_CORNERS);
  const [filterMode, setFilterMode] = useState<OcrFilterMode>(
    mode === "rx" ? "magic_color" : "magic_color"
  );
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const [enhancedPreviewUrl, setEnhancedPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeCornerIdx, setActiveCornerIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Render rotated raw preview when rotation or file changes
  useEffect(() => {
    if (isPdf) return;
    let cancelled = false;
    void renderClinicalScanToDataUrl(file, {
      rotateDeg,
      filterMode: "original",
      maxDim: 900,
    }).then((url) => {
      if (!cancelled) setRawPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [file, isPdf, rotateDeg]);

  // Render enhanced CamScanner preview when in enhance stage
  useEffect(() => {
    if (isPdf || stage !== "enhance") return;
    let cancelled = false;
    const t = window.setTimeout(() => setRendering(true), 0);
    void renderClinicalScanToDataUrl(file, {
      corners,
      rotateDeg,
      filterMode,
      maxDim: 1100,
    })
      .then((url) => {
        if (!cancelled) setEnhancedPreviewUrl(url);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [corners, file, filterMode, isPdf, rotateDeg, stage]);

  function updateCornerFromPointer(clientX: number, clientY: number) {
    if (activeCornerIdx === null || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const next = [...prev] as [
        OcrNormalizedPoint,
        OcrNormalizedPoint,
        OcrNormalizedPoint,
        OcrNormalizedPoint,
      ];
      next[activeCornerIdx] = { x: Number(nx.toFixed(4)), y: Number(ny.toFixed(4)) };
      return next;
    });
  }

  async function handleConfirm() {
    if (exporting) return;
    setExporting(true);
    try {
      const prepared = await prepareClinicalScanImage(file, {
        corners,
        rotateDeg,
        filterMode,
        maxDim: 1800,
      });
      onReady({
        file: prepared.file,
        base64: prepared.base64,
        mimeType: prepared.mimeType,
        previewUrl: enhancedPreviewUrl || rawPreviewUrl,
        filterMode,
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-2xl bg-[#071426] text-white shadow-2xl border border-slate-700/80"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-teal-400">
              {mode === "rx" ? "Smart Rx Document Scanner" : "Smart Diagnostic Report Scanner"}
            </p>
            <h3 className="text-sm font-bold text-white">
              {title || (isPdf ? "Ready to Analyze PDF" : stage === "crop" ? "Crop & Align Sheet" : "Ink & Contrast Enhance")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close scanner"
            className="grid size-8 place-items-center rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto bg-slate-950 p-4 flex items-center justify-center">
          {isPdf ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 text-center max-w-sm space-y-2">
              <Sparkles className="mx-auto size-8 text-teal-400" />
              <div className="text-sm font-bold text-white truncate">{file.name}</div>
              <div className="text-xs text-slate-300">
                Multi-page PDF ready ({(file.size / 1024).toFixed(0)} KB). Clinical AI will extract key biomarkers and out-of-range alerts cleanly.
              </div>
            </div>
          ) : stage === "crop" ? (
            <div
              ref={containerRef}
              onPointerMove={(e) => {
                if (activeCornerIdx !== null) updateCornerFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => setActiveCornerIdx(null)}
              onPointerLeave={() => setActiveCornerIdx(null)}
              className="relative inline-block max-h-[58vh] select-none touch-none overflow-hidden rounded-xl border border-slate-700"
            >
              {rawPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={rawPreviewUrl}
                  alt="Document scan preview"
                  draggable={false}
                  className="block max-h-[58vh] w-auto object-contain"
                />
              ) : (
                <div className="flex h-64 w-64 items-center justify-center text-xs text-slate-400">
                  <Loader2 className="size-5 animate-spin mr-2" /> Loading photo...
                </div>
              )}

              {rawPreviewUrl && (
                <>
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <polygon
                      points={corners.map((c) => `${c.x * 100},${c.y * 100}`).join(" ")}
                      fill="rgba(25, 154, 142, 0.14)"
                      stroke="#2dd4bf"
                      strokeWidth="0.9"
                    />
                  </svg>
                  {corners.map((pt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Corner ${idx + 1}`}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                        setActiveCornerIdx(idx);
                      }}
                      style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 size-6 rounded-full border-2 border-white bg-teal-500 shadow-lg cursor-grab active:cursor-grabbing"
                    />
                  ))}
                </>
              )}
            </div>
          ) : (
            <div className="relative max-h-[58vh] overflow-hidden rounded-xl border border-slate-700 bg-white">
              {rendering ? (
                <div className="flex h-64 w-64 items-center justify-center bg-slate-900 text-xs text-slate-300">
                  <Loader2 className="size-5 animate-spin mr-2 text-teal-400" /> Cleaning shadows & ink...
                </div>
              ) : enhancedPreviewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={enhancedPreviewUrl}
                  alt="Enhanced clinical document"
                  className="block max-h-[58vh] w-auto object-contain"
                />
              ) : null}
            </div>
          )}
        </div>

        <footer className="border-t border-slate-800 bg-[#0B1B31] px-4 py-3 space-y-3">
          {!isPdf && stage === "crop" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRotateDeg((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <RotateCw className="size-3.5" /> Rotate 90°
                </button>
                <button
                  type="button"
                  onClick={() => setCorners(FULL_CORNERS)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <Crop className="size-3.5" /> Reset Full
                </button>
              </div>
              <button
                type="button"
                onClick={() => setStage("enhance")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-500 cursor-pointer"
              >
                <Sparkles className="size-3.5" /> Clean Shadows & Preview →
              </button>
            </div>
          )}

          {!isPdf && stage === "enhance" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "magic_color", label: "Magic Clean" },
                    { id: "crisp_bw", label: "Crisp B&W Ink" },
                    { id: "original", label: "Original" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterMode(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      filterMode === opt.id
                        ? "bg-teal-500 text-slate-950"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStage("crop")}
                  className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Adjust Crop
                </button>
                <button
                  type="button"
                  disabled={exporting || rendering}
                  onClick={() => void handleConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-teal-400 disabled:opacity-50 cursor-pointer"
                >
                  {exporting ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                  {exporting ? "Preparing..." : "Scan Now"}
                </button>
              </div>
            </div>
          )}

          {isPdf && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-teal-400 disabled:opacity-50 cursor-pointer"
              >
                {exporting ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                Analyze PDF Now
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
