export type BrowserCapabilities = {
  secureContext: boolean;
  webCodecs: boolean;
  webGpuApi: boolean;
  savePicker: boolean;
  opfs: boolean;
  streamedExport: boolean;
  userAgent: string;
  indexedDb?: boolean;
  storageEstimate?: boolean;
  fileSystemAccess?: boolean;
  storagePersist?: boolean;
};

type StudioNavigator = Navigator & {
  gpu?: unknown;
  storage?: StorageManager & { getDirectory?: () => Promise<FileSystemDirectoryHandle> };
};

type StudioWindow = Window & {
  showSaveFilePicker?: unknown;
  showOpenFilePicker?: unknown;
};

export function detectBrowserCapabilities(): BrowserCapabilities {
  const extendedNavigator = navigator as StudioNavigator;
  const extendedWindow = window as StudioWindow;
  const webCodecs = "VideoDecoder" in window && "VideoEncoder" in window;
  const savePicker = typeof extendedWindow.showSaveFilePicker === "function";
  const opfs = typeof extendedNavigator.storage?.getDirectory === "function";

  return {
    secureContext: window.isSecureContext,
    webCodecs,
    webGpuApi: Boolean(extendedNavigator.gpu),
    savePicker,
    opfs,
    streamedExport: savePicker || opfs,
    userAgent: navigator.userAgent,
    indexedDb: typeof extendedWindow.indexedDB !== "undefined",
    storageEstimate: typeof extendedNavigator.storage?.estimate === "function",
    fileSystemAccess: typeof extendedWindow.showOpenFilePicker === "function",
    storagePersist: typeof extendedNavigator.storage?.persist === "function",
  };
}

export function getExportBlockers(input: {
  capabilities: BrowserCapabilities;
  hasVideoTrack: boolean;
  canDecodeVideo: boolean;
  canEncodeVideo: boolean;
  hasAudioTrack: boolean;
  canDecodeAudio: boolean;
  canEncodeAudio: boolean;
  includeAudio: boolean;
}): string[] {
  const blockers: string[] = [];
  if (!input.capabilities.secureContext) blockers.push("A secure browser context is required for local file export.");
  if (!input.capabilities.streamedExport) blockers.push("This browser has no supported streamed file destination.");
  if (!input.capabilities.webCodecs) blockers.push("WebCodecs is unavailable; export is disabled to avoid an unvalidated fallback.");
  if (!input.hasVideoTrack) blockers.push("The selected file could not be parsed by the media engine.");
  if (input.hasVideoTrack && !input.canDecodeVideo) blockers.push("This video codec cannot be decoded by the browser media engine.");
  if (input.hasVideoTrack && !input.canEncodeVideo) blockers.push("H.264 video encoding is unavailable for this clip size.");
  if (input.includeAudio && input.hasAudioTrack && !input.canDecodeAudio) blockers.push("The source audio codec cannot be decoded.");
  if (input.includeAudio && input.hasAudioTrack && !input.canEncodeAudio) blockers.push("AAC audio encoding is unavailable; turn off audio only if a silent export is acceptable.");
  return blockers;
}
