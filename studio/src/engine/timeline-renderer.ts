import {
  ALL_FORMATS,
  BlobSource,
  Input,
  VideoSampleSink,
  type InputAudioTrack,
  type InputVideoTrack,
  type VideoSample,
} from "mediabunny";
import type { Clip, MediaAsset, StudioProjectContract, TitleSettings } from "../contracts/studio-project";
import { sourceTickAt, transformAt } from "../core/composition";
import { TICKS_PER_SECOND, visualLayersAt } from "../core/timeline-queries";
import { MAX_SOURCE_CACHE_BYTES } from "./media-session";

export type ResolveAssetFile = (assetId: string) => Promise<File | null>;
export type CanvasLike = HTMLCanvasElement | OffscreenCanvas;
export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type ExportAsset = {
  asset: MediaAsset;
  file: File;
  input: Input | null;
  videoTrack: InputVideoTrack | null;
  audioTrack: InputAudioTrack | null;
  videoSink: VideoSampleSink | null;
  image: CanvasImageSource | null;
  imageClose: (() => void) | null;
  error: string | null;
};

export function createCanvas(width: number, height: number): CanvasLike {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Opens one source file and exposes the tracks needed by the renderer. */
export async function openExportAsset(asset: MediaAsset, file: File): Promise<ExportAsset> {
  if (asset.kind === "image") {
    if (typeof createImageBitmap === "function") {
      try {
        const image = await createImageBitmap(file);
        return {
          asset,
          file,
          input: null,
          videoTrack: null,
          audioTrack: null,
          videoSink: null,
          image,
          imageClose: () => image.close(),
          error: null,
        };
      } catch {
        // Fall through to an HTML image for browsers without image bitmap support.
      }
    }
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      return {
        asset,
        file,
        input: null,
        videoTrack: null,
        audioTrack: null,
        videoSink: null,
        image,
        imageClose: () => URL.revokeObjectURL(objectUrl),
        error: null,
      };
    } catch (error) {
      URL.revokeObjectURL(objectUrl);
      return {
        asset,
        file,
        input: null,
        videoTrack: null,
        audioTrack: null,
        videoSink: null,
        image: null,
        imageClose: null,
        error: error instanceof Error ? error.message : "The image could not be decoded.",
      };
    }
  }

  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file, { maxCacheSize: MAX_SOURCE_CACHE_BYTES }) });
  try {
    if (!(await input.canRead())) {
      input.dispose();
      return {
        asset,
        file,
        input: null,
        videoTrack: null,
        audioTrack: null,
        videoSink: null,
        image: null,
        imageClose: null,
        error: "The exporter could not read this media container.",
      };
    }
    const videoTrack = asset.kind === "video" ? await input.getPrimaryVideoTrack() : null;
    const audioTrack = await input.getPrimaryAudioTrack();
    if (asset.kind === "video" && (!videoTrack || !(await videoTrack.canDecode()))) {
      input.dispose();
      return {
        asset,
        file,
        input: null,
        videoTrack: null,
        audioTrack: null,
        videoSink: null,
        image: null,
        imageClose: null,
        error: "The exported video track could not be decoded in this browser.",
      };
    }
    return {
      asset,
      file,
      input,
      videoTrack,
      audioTrack,
      videoSink: videoTrack ? new VideoSampleSink(videoTrack) : null,
      image: null,
      imageClose: null,
      error: null,
    };
  } catch (error) {
    input.dispose();
    return {
      asset,
      file,
      input: null,
      videoTrack: null,
      audioTrack: null,
      videoSink: null,
      image: null,
      imageClose: null,
      error: error instanceof Error ? error.message : "The media source could not be opened.",
    };
  }
}

export function disposeExportAsset(asset: ExportAsset): void {
  asset.imageClose?.();
  asset.input?.dispose();
}

/** Sequentially decodes one clip's source frame range without re-seeking on every output frame. */
class ClipVideoReader {
  private iterator: AsyncGenerator<VideoSample, void, unknown>;
  private current: VideoSample | null = null;
  private done = false;

  constructor(sink: VideoSampleSink, clip: Clip) {
    const start = clip.sourceInTick / TICKS_PER_SECOND;
    const end = clip.sourceOutTick / TICKS_PER_SECOND;
    this.iterator = sink.samples(start, end, { verifyKeyPackets: false });
  }

  async sampleAt(sourceSeconds: number): Promise<VideoSample | null> {
    while (!this.done) {
      if (!this.current) {
        const next = await this.iterator.next();
        if (next.done) {
          this.done = true;
          break;
        }
        this.current = next.value;
      }
      const start = this.current.timestamp;
      const end = start + Math.max(this.current.duration, 0);
      if (sourceSeconds < end || this.current.duration <= 0) return this.current;
      this.current.close();
      this.current = null;
    }
    return null;
  }

  close(): void {
    this.current?.close();
    this.current = null;
    void this.iterator.return(undefined);
  }
}

function cropPixels(clip: Clip, width: number, height: number) {
  const crop = clip.transform?.crop;
  if (!crop) return { left: 0, top: 0, width, height };
  const left = Math.max(0, Math.min(width - 1, Math.round(crop.left * width)));
  const top = Math.max(0, Math.min(height - 1, Math.round(crop.top * height)));
  const right = Math.max(0, Math.min(width - 1, Math.round(crop.right * width)));
  const bottom = Math.max(0, Math.min(height - 1, Math.round(crop.bottom * height)));
  return {
    left,
    top,
    width: Math.max(1, width - left - right),
    height: Math.max(1, height - top - bottom),
  };
}

function drawImageWithFit(
  context: Context2D,
  image: CanvasImageSource,
  outputWidth: number,
  outputHeight: number,
  fit: "contain" | "cover",
  crop: { left: number; top: number; width: number; height: number },
): void {
  const scale = fit === "cover"
    ? Math.max(outputWidth / crop.width, outputHeight / crop.height)
    : Math.min(outputWidth / crop.width, outputHeight / crop.height);
  const drawWidth = crop.width * scale;
  const drawHeight = crop.height * scale;
  const dx = (outputWidth - drawWidth) / 2;
  const dy = (outputHeight - drawHeight) / 2;
  context.drawImage(image, crop.left, crop.top, crop.width, crop.height, dx, dy, drawWidth, drawHeight);
}

function drawTitle(
  context: Context2D,
  title: TitleSettings,
  width: number,
  height: number,
  projectWidth: number,
  opacity: number,
): void {
  const scale = width / Math.max(1, projectWidth);
  const fontSize = Math.max(10, title.fontSize * scale);
  const x = title.alignment === "left" ? width * 0.08 : title.alignment === "right" ? width * 0.92 : width / 2;
  context.save();
  context.globalAlpha = Math.min(1, Math.max(0, opacity));
  context.font = `${title.fontWeight} ${fontSize}px ${title.fontFamily}`;
  context.textAlign = title.alignment;
  context.textBaseline = "bottom";
  context.fillStyle = title.color;
  context.shadowColor = "rgba(0, 0, 0, 0.65)";
  context.shadowBlur = Math.max(2, 5 * scale);
  context.fillText(title.text, x, height * 0.88);
  context.restore();
}

/** Composites all visible tracks for each exported frame. */
export class ProjectVideoCompositor {
  private readonly readers = new Map<string, ClipVideoReader>();
  private readonly canvas: CanvasLike;
  private readonly context: Context2D;
  private readonly scratch: CanvasLike;
  private readonly scratchContext: Context2D;

  constructor(
    private readonly project: StudioProjectContract,
    private readonly outputWidth: number,
    private readonly outputHeight: number,
    private readonly assets: ReadonlyMap<string, ExportAsset>,
  ) {
    this.canvas = createCanvas(outputWidth, outputHeight);
    const context = this.canvas.getContext("2d") as Context2D | null;
    if (!context) throw new Error("The export canvas could not be created.");
    this.context = context;
    this.scratch = createCanvas(outputWidth, outputHeight);
    const scratchContext = this.scratch.getContext("2d") as Context2D | null;
    if (!scratchContext) throw new Error("The export canvas could not be created.");
    this.scratchContext = scratchContext;
  }

  getCanvas(): CanvasLike {
    return this.canvas;
  }

  async renderFrame(tick: number): Promise<number> {
    const context = this.context;
    context.save();
    context.fillStyle = this.project.canvas.background || "#000000";
    context.fillRect(0, 0, this.outputWidth, this.outputHeight);
    context.restore();

    let painted = 0;
    for (const layer of visualLayersAt(this.project, tick)) {
      const asset = this.assets.get(layer.asset.id);
      if (!asset) continue;
      const transform = transformAt(layer.clip, layer.localTick);
      const fit = layer.clip.transform?.fit ?? this.project.canvas.fit;
      const opacity = transform.opacity * layer.transitionOpacity;
      if (opacity <= 0) continue;

      this.scratchContext.clearRect(0, 0, this.outputWidth, this.outputHeight);
      let drewSource = false;
      if (asset.image) {
        const width = asset.image instanceof ImageBitmap ? asset.image.width : (asset.image as HTMLImageElement).naturalWidth;
        const height = asset.image instanceof ImageBitmap ? asset.image.height : (asset.image as HTMLImageElement).naturalHeight;
        const crop = cropPixels(layer.clip, width, height);
        drawImageWithFit(this.scratchContext, asset.image, this.outputWidth, this.outputHeight, fit, crop);
        drewSource = true;
      } else if (asset.videoSink) {
        let reader = this.readers.get(layer.clip.id);
        if (!reader) {
          reader = new ClipVideoReader(asset.videoSink, layer.clip);
          this.readers.set(layer.clip.id, reader);
        }
        const sourceSeconds = sourceTickAt(layer.clip, tick) / TICKS_PER_SECOND;
        const sample = await reader.sampleAt(sourceSeconds);
        if (sample) {
          const crop = cropPixels(layer.clip, sample.displayWidth, sample.displayHeight);
          sample.drawWithFit(this.scratchContext, { fit, crop });
          drewSource = true;
        }
      }
      if (!drewSource) continue;

      const scale = this.outputWidth / Math.max(1, this.project.canvas.width);
      context.save();
      context.globalAlpha = opacity;
      context.translate(
        this.outputWidth / 2 + transform.x * scale,
        this.outputHeight / 2 + transform.y * scale,
      );
      context.rotate((transform.rotationDegrees * Math.PI) / 180);
      context.scale(transform.scaleX, transform.scaleY);
      context.drawImage(this.scratch as CanvasImageSource, -this.outputWidth / 2, -this.outputHeight / 2);
      context.restore();
      if (layer.clip.title) {
        drawTitle(context, layer.clip.title, this.outputWidth, this.outputHeight, this.project.canvas.width, opacity);
      }
      painted += 1;
    }
    return painted;
  }

  dispose(): void {
    for (const reader of this.readers.values()) reader.close();
    this.readers.clear();
  }
}
