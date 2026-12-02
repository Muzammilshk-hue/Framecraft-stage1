import type { Clip, MediaAsset, StudioProjectContract, Track } from "../contracts/studio-project";

export type MediaCapability = { supported: boolean; reason?: string; codec?: string };
export type MediaProbe = {
  videoDecode: MediaCapability;
  audioDecode: MediaCapability;
  videoEncode: MediaCapability;
  audioEncode: MediaCapability;
  streamingOutput: MediaCapability;
  maxRecommendedPixels?: number;
};
export type MediaSource = { asset: MediaAsset; openReadable(): Promise<ReadableStream<Uint8Array>>; release(): Promise<void> };
export type MediaMetadata = { durationTicks?: number; width?: number; height?: number; videoCodec?: string; audioCodec?: string; hasAudio: boolean };
export type DecodedVideoFrame = { timestampTicks: number; close(): void; nativeFrame?: unknown };
export type DecodedAudioChunk = { timestampTicks: number; close(): void; nativeChunk?: unknown };
export type RenderedChunk = { timestampTicks: number; byteLength: number; close(): void; data?: Uint8Array };
export type RenderProgress = { stage: "decode" | "compose" | "encode" | "mux" | "validate"; completed: number; total?: number; bytesWritten?: number };

/** Adapters must stream/bound reads and queues; they must not call arrayBuffer() on the whole source. */
export interface MediaEngineAdapter {
  probe(source?: MediaSource): Promise<MediaProbe>;
  inspect(source: MediaSource, signal?: AbortSignal): Promise<MediaMetadata>;
  decodeVideo(source: MediaSource, range: { startTick: number; endTick: number }, signal?: AbortSignal): AsyncIterable<DecodedVideoFrame>;
  decodeAudio(source: MediaSource, range: { startTick: number; endTick: number }, signal?: AbortSignal): AsyncIterable<DecodedAudioChunk>;
  createEncoder(settings: EngineEncodeSettings): Promise<MediaEncoderSession>;
}

export type EngineEncodeSettings = { width: number; height: number; frameRate: number; videoCodec: string; audioCodec?: string; quality: string };
export interface MediaEncoderSession {
  encodeVideo(frame: DecodedVideoFrame, signal?: AbortSignal): Promise<void>;
  encodeAudio(chunk: DecodedAudioChunk, signal?: AbortSignal): Promise<void>;
  finish(signal?: AbortSignal): Promise<AsyncIterable<RenderedChunk>>;
  cancel(reason?: string): Promise<void>;
  dispose(): Promise<void>;
}

export type RenderGraphInput = { project: StudioProjectContract; track: Track; clip: Clip; timestampTicks: number };
export type RenderGraphCapabilities = { effectTypes: string[]; transitionTypes: string[]; supportsText: boolean; supportsTransforms: boolean; supportsAudioMix: boolean };
export interface RenderGraph {
  capabilities(): RenderGraphCapabilities;
  renderVideoFrame(input: RenderGraphInput, signal?: AbortSignal): Promise<DecodedVideoFrame>;
  renderAudioChunk(input: { project: StudioProjectContract; tracks: Track[]; startTick: number; endTick: number }, signal?: AbortSignal): Promise<DecodedAudioChunk>;
  dispose(): Promise<void>;
}

export type ExportJobRequest = { project: StudioProjectContract; settings: EngineEncodeSettings; destination: WritableStream<Uint8Array> };
export type ExportJobResult = { bytesWritten: number; durationTicks: number; width: number; height: number; videoCodec: string; audioCodec?: string };
export interface ExportJob {
  run(request: ExportJobRequest, options: { signal: AbortSignal; onProgress(progress: RenderProgress): void }): Promise<ExportJobResult>;
  cancel(reason?: string): Promise<void>;
}
export interface MediaEngineFactory { createAdapter(): MediaEngineAdapter; createRenderGraph(): RenderGraph; createExportJob(): ExportJob }

export type AssetImportRequest = { source: MediaSource; signal?: AbortSignal };
export type AssetImportResult = { asset: MediaAsset; metadata: MediaMetadata };
export interface MediaAssetImporter { import(request: AssetImportRequest): Promise<AssetImportResult>; release(assetId: string): Promise<void> }
