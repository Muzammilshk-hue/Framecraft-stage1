import type { PhotoAsset } from "../contracts/photo-project";
import { createPhotoId } from "./photo-project";

async function bitmapDimensions(file: File): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dimensions;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error("The image could not be decoded."));
      image.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createPhotoAsset(file: File, now: string): Promise<PhotoAsset> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image file.`);
  const dimensions = await bitmapDimensions(file);
  if (!dimensions.width || !dimensions.height) throw new Error(`${file.name} has no usable image dimensions.`);
  return {
    id: createPhotoId("photo-asset"),
    name: file.name,
    mimeType: file.type || "image/*",
    sizeBytes: file.size,
    width: dimensions.width,
    height: dimensions.height,
    createdAt: now,
    blob: file,
  };
}
