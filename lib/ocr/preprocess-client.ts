"use client";

import type { OcrFilterMode, OcrNormalizedPoint } from "./types";

export type ClinicalScanOptions = {
  corners?: [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint];
  rotateDeg?: 0 | 90 | 180 | 270;
  filterMode?: OcrFilterMode;
  maxDim?: number;
  jpegQuality?: number;
};

const DEFAULT_CORNERS: [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

async function loadImageElement(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image"));
      el.src = objectUrl;
    });
    return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function renderRotatedCanvas(img: HTMLImageElement, rotateDeg: 0 | 90 | 180 | 270): HTMLCanvasElement {
  const swap = rotateDeg === 90 || rotateDeg === 270;
  const w = Math.max(1, swap ? img.naturalHeight || img.height : img.naturalWidth || img.width);
  const h = Math.max(1, swap ? img.naturalWidth || img.width : img.naturalHeight || img.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  const drawW = img.naturalWidth || img.width;
  const drawH = img.naturalHeight || img.height;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  return canvas;
}

/**
 * Inverse bilinear warp from 4 normalized corner points [TL, TR, BR, BL]
 * onto a clean rectangular document canvas, mimicking CamScanner sheet flattening.
 */
function warpPerspectiveCanvas(
  srcCanvas: HTMLCanvasElement,
  corners: [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint],
  maxDim: number
): HTMLCanvasElement {
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const pts = corners.map((p) => ({
    x: Math.max(0, Math.min(sw - 1, p.x * sw)),
    y: Math.max(0, Math.min(sh - 1, p.y * sh)),
  })) as [OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint, OcrNormalizedPoint];

  const [tl, tr, br, bl] = pts;
  const isIdentity =
    Math.abs(tl.x) < 2 &&
    Math.abs(tl.y) < 2 &&
    Math.abs(tr.x - (sw - 1)) < 2 &&
    Math.abs(tr.y) < 2 &&
    Math.abs(br.x - (sw - 1)) < 2 &&
    Math.abs(br.y - (sh - 1)) < 2 &&
    Math.abs(bl.x) < 2 &&
    Math.abs(bl.y - (sh - 1)) < 2;

  const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
  const bottomW = Math.hypot(br.x - bl.x, br.y - bl.y);
  const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
  const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);

  const rawOutW = Math.max(64, Math.round(Math.max(topW, bottomW)));
  const rawOutH = Math.max(64, Math.round(Math.max(leftH, rightH)));
  const scale = Math.min(1, maxDim / Math.max(rawOutW, rawOutH));
  const outW = Math.max(64, Math.round(rawOutW * scale));
  const outH = Math.max(64, Math.round(rawOutH * scale));

  if (isIdentity) {
    const resized = document.createElement("canvas");
    resized.width = outW;
    resized.height = outH;
    const rCtx = resized.getContext("2d");
    if (rCtx) {
      rCtx.fillStyle = "#FFFFFF";
      rCtx.fillRect(0, 0, outW, outH);
      rCtx.drawImage(srcCanvas, 0, 0, outW, outH);
    }
    return resized;
  }

  const srcCtx = srcCanvas.getContext("2d");
  if (!srcCtx) return srcCanvas;
  const srcData = srcCtx.getImageData(0, 0, sw, sh).data;

  const dstCanvas = document.createElement("canvas");
  dstCanvas.width = outW;
  dstCanvas.height = outH;
  const dstCtx = dstCanvas.getContext("2d");
  if (!dstCtx) return srcCanvas;
  const dstImg = dstCtx.createImageData(outW, outH);
  const dst = dstImg.data;

  for (let y = 0; y < outH; y++) {
    const v = outH > 1 ? y / (outH - 1) : 0;
    const invV = 1 - v;
    for (let x = 0; x < outW; x++) {
      const u = outW > 1 ? x / (outW - 1) : 0;
      const invU = 1 - u;

      const sx = invU * invV * tl.x + u * invV * tr.x + u * v * br.x + invU * v * bl.x;
      const sy = invU * invV * tl.y + u * invV * tr.y + u * v * br.y + invU * v * bl.y;

      const x0 = Math.max(0, Math.min(sw - 1, Math.floor(sx)));
      const y0 = Math.max(0, Math.min(sh - 1, Math.floor(sy)));
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4;
      const i11 = (y1 * sw + x1) * 4;
      const di = (y * outW + x) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      dst[di] = srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11;
      dst[di + 1] = srcData[i00 + 1] * w00 + srcData[i10 + 1] * w10 + srcData[i01 + 1] * w01 + srcData[i11 + 1] * w11;
      dst[di + 2] = srcData[i00 + 2] * w00 + srcData[i10 + 2] * w10 + srcData[i01 + 2] * w01 + srcData[i11 + 2] * w11;
      dst[di + 3] = 255;
    }
  }

  dstCtx.putImageData(dstImg, 0, 0);
  return dstCanvas;
}

/**
 * Estimates slow-varying paper lighting & shadows via downsampled multi-pass smooth canvas
 * and applies illumination division ("Magic Clean" / "Crisp B&W") so hand shadows vanish
 * while blue/black ink and colored stamps stay legible.
 */
function applyDocumentEnhancement(canvas: HTMLCanvasElement, filterMode: OcrFilterMode): void {
  if (filterMode === "original") return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 8 || h < 8) return;

  // Step 1: Smooth low-res illumination field (~1/18th scale with heavy canvas smoothing)
  const bgW = Math.max(12, Math.min(96, Math.round(w / 18)));
  const bgH = Math.max(12, Math.min(96, Math.round(h / 18)));
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = bgW;
  bgCanvas.height = bgH;
  const bgCtx = bgCanvas.getContext("2d");
  if (!bgCtx) return;

  bgCtx.imageSmoothingEnabled = true;
  bgCtx.imageSmoothingQuality = "high";
  bgCtx.filter = "blur(4px)";
  bgCtx.drawImage(canvas, 0, 0, bgW, bgH);
  bgCtx.filter = "none";

  // Upsample smooth lighting map back to full resolution
  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = w;
  lightCanvas.height = h;
  const lightCtx = lightCanvas.getContext("2d");
  if (!lightCtx) return;
  lightCtx.imageSmoothingEnabled = true;
  lightCtx.imageSmoothingQuality = "high";
  lightCtx.drawImage(bgCanvas, 0, 0, w, h);

  const srcImg = ctx.getImageData(0, 0, w, h);
  const bgData = lightCtx.getImageData(0, 0, w, h).data;
  const px = srcImg.data;
  const total = px.length;

  for (let i = 0; i < total; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];

    const bgR = Math.max(36, bgData[i]);
    const bgG = Math.max(36, bgData[i + 1]);
    const bgB = Math.max(36, bgData[i + 2]);

    // Divide out local shadow tint while lifting paper whiteness
    let nr = (r * 248) / bgR;
    let ng = (g * 248) / bgG;
    let nb = (b * 248) / bgB;

    if (filterMode === "crisp_bw") {
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      const stretched = lum > 218 ? 255 : (lum - 138) * 1.68 + 138;
      const v = clampByte(stretched);
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
    } else {
      // Magic Clean: whiten paper cleanly while preserving ink contrast & colored stamps
      const avg = (nr + ng + nb) / 3;
      const maxC = Math.max(nr, ng, nb);
      const minC = Math.min(nr, ng, nb);
      const saturation = maxC - minC;
      if (avg > 216 && saturation < 28) {
        nr = 255;
        ng = 255;
        nb = 255;
      } else {
        nr = (nr - 128) * 1.22 + 122;
        ng = (ng - 128) * 1.22 + 122;
        nb = (nb - 128) * 1.22 + 122;
      }
      px[i] = clampByte(nr);
      px[i + 1] = clampByte(ng);
      px[i + 2] = clampByte(nb);
    }
  }

  ctx.putImageData(srcImg, 0, 0);
}

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || "");
      const idx = raw.indexOf("base64,");
      resolve(idx >= 0 ? raw.slice(idx + 7) : raw);
    };
    reader.onerror = () => reject(new Error("Could not encode scan"));
    reader.readAsDataURL(file);
  });
}

export async function renderClinicalScanToDataUrl(
  file: File,
  options: ClinicalScanOptions = {}
): Promise<string | null> {
  if (typeof window === "undefined" || file.type === "application/pdf") return null;
  const { img, cleanup } = await loadImageElement(file);
  try {
    const rotated = renderRotatedCanvas(img, options.rotateDeg ?? 0);
    const warped = warpPerspectiveCanvas(
      rotated,
      options.corners ?? DEFAULT_CORNERS,
      options.maxDim ?? 900
    );
    applyDocumentEnhancement(warped, options.filterMode ?? "magic_color");
    return warped.toDataURL("image/jpeg", options.jpegQuality ?? 0.84);
  } finally {
    cleanup();
  }
}

export async function prepareClinicalScanImage(
  file: File,
  options: ClinicalScanOptions = {}
): Promise<{ file: File; base64: string; mimeType: string }> {
  if (file.type === "application/pdf" || typeof window === "undefined") {
    const base64 = await fileToBase64(file);
    return {
      file,
      base64,
      mimeType: file.type || "application/pdf",
    };
  }

  const { img, cleanup } = await loadImageElement(file);
  try {
    const rotated = renderRotatedCanvas(img, options.rotateDeg ?? 0);
    const warped = warpPerspectiveCanvas(
      rotated,
      options.corners ?? DEFAULT_CORNERS,
      options.maxDim ?? 1800
    );
    applyDocumentEnhancement(warped, options.filterMode ?? "magic_color");

    const blob = await new Promise<Blob | null>((resolve) =>
      warped.toBlob((out) => resolve(out), "image/jpeg", options.jpegQuality ?? 0.88)
    );
    if (!blob || blob.size <= 0) {
      const base64 = await fileToBase64(file);
      return { file, base64, mimeType: file.type || "image/jpeg" };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "clinical-scan";
    const processedFile = new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: file.lastModified,
    });
    const base64 = await fileToBase64(processedFile);
    return {
      file: processedFile,
      base64,
      mimeType: "image/jpeg",
    };
  } catch {
    const base64 = await fileToBase64(file);
    return { file, base64, mimeType: file.type || "image/jpeg" };
  } finally {
    cleanup();
  }
}
