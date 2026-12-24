"use client";

/**
 * Compresses large phone-camera prescription/report photos cleanly in the browser
 * before upload while leaving PDFs, HEIC/HEIF, and already-compact files untouched.
 */
export async function compressMedicalImageForUpload(file: File): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") return file;

  const compressibleMimes = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
  if (!compressibleMimes.has(file.type.toLowerCase())) return file;
  if (file.size <= 350 * 1024) return file;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = objectUrl;
      });

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
      const targetWidth = Math.max(1, Math.round((img.width || maxDim) * scale));
      const targetHeight = Math.max(1, Math.round((img.height || maxDim) * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((out) => resolve(out), "image/jpeg", 0.82)
      );

      if (!blob || blob.size <= 0 || blob.size >= file.size) return file;

      const baseName = file.name.replace(/\.[^.]+$/, "") || "report";
      return new File([blob], `${baseName}.jpg`, {
        type: "image/jpeg",
        lastModified: file.lastModified,
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
