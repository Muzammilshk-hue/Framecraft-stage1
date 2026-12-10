import type { PhotoAdjustments, PhotoAsset, PhotoProject } from "../contracts/photo-project";

export function photoFilterCss(adjustments: PhotoAdjustments): string {
  const brightness = Math.max(0.15, 1 + adjustments.brightness / 100);
  const contrast = Math.max(0.15, 1 + adjustments.contrast / 100);
  const saturation = Math.max(0, 1 + adjustments.saturation / 100);
  const warmth = Math.max(0, adjustments.warmth / 100);
  const cool = Math.min(0, adjustments.warmth / 100);
  return [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturation.toFixed(3)})`,
    `sepia(${(warmth * 0.26).toFixed(3)})`,
    cool < 0 ? `hue-rotate(${(cool * 18).toFixed(2)}deg)` : "",
  ].filter(Boolean).join(" ");
}

type DecodedImage = {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose: () => void;
};

async function decodeAsset(asset: PhotoAsset): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(asset.blob);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      dispose: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(asset.blob);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const candidate = new Image();
      candidate.onload = () => resolve(candidate);
      candidate.onerror = () => reject(new Error(`The image ${asset.name} could not be decoded.`));
      candidate.src = objectUrl;
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      dispose: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export async function drawPhotoProject(canvas: HTMLCanvasElement, project: PhotoProject): Promise<void> {
  canvas.width = project.canvas.width;
  canvas.height = project.canvas.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The photo canvas could not be created.");

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = project.canvas.background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const decoded = new Map<string, DecodedImage>();
  try {
    for (const layer of project.layers) {
      const asset = assets.get(layer.assetId);
      if (!asset) continue;
      let image = decoded.get(asset.id);
      if (!image) {
        image = await decodeAsset(asset);
        decoded.set(asset.id, image);
      }

      const baseScale = Math.max(canvas.width / image.width, canvas.height / image.height);
      const scale = baseScale * layer.transform.scale;
      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;
      context.save();
      context.globalAlpha = layer.opacity;
      context.filter = photoFilterCss(layer.adjustments);
      context.translate(
        canvas.width / 2 + (layer.transform.x / 100) * (canvas.width / 2),
        canvas.height / 2 + (layer.transform.y / 100) * (canvas.height / 2),
      );
      context.rotate((layer.transform.rotation * Math.PI) / 180);
      context.drawImage(image.source, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      context.restore();
    }
  } finally {
    for (const image of decoded.values()) image.dispose();
  }

  for (const text of project.texts) {
    context.save();
    context.globalAlpha = text.opacity;
    context.fillStyle = text.color;
    context.textAlign = text.align;
    context.textBaseline = "middle";
    context.font = `${text.fontWeight} ${Math.round(text.size * canvas.height)}px ${text.fontFamily}, sans-serif`;
    context.shadowColor = "rgba(0, 0, 0, 0.45)";
    context.shadowBlur = Math.max(2, canvas.height * 0.008);
    context.fillText(text.text, text.x * canvas.width, text.y * canvas.height);
    context.restore();
  }
}

export async function renderPhotoProjectPng(project: PhotoProject): Promise<Blob> {
  const canvas = document.createElement("canvas");
  await drawPhotoProject(canvas, project);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The photo could not be encoded as PNG."));
    }, "image/png", project.exportDefaults.quality);
  });
}
