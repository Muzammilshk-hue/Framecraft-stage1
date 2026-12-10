import { useEffect, useRef } from "react";
import { TICKS_PER_SECOND, type VisualFrame } from "../../core/timeline-queries";

export type ProgramPreviewProps = {
  frame: VisualFrame | null;
  previewUrl: string | null;
  isPlaying: boolean;
  hasClips: boolean;
  canvasWidth?: number;
  canvasHeight?: number;
};

function emptyMessage(hasClips: boolean, frame: VisualFrame | null, previewUrl: string | null): string {
  if (!hasClips) return "Add media to the timeline to preview it.";
  if (!frame) return "No visual clip at the playhead.";
  if (!previewUrl) return "Loading preview…";
  return "";
}

/** Shows the visual clip at the playhead. Timeline audio clips are not mixed into this preview yet. */
export function ProgramPreview({ frame, previewUrl, isPlaying, hasClips, canvasWidth, canvasHeight }: ProgramPreviewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const sourceSeconds = frame ? frame.sourceTick / TICKS_PER_SECOND : 0;
  const showVideo = Boolean(frame && previewUrl && frame.asset.kind === "video");
  const showImage = Boolean(frame && previewUrl && frame.asset.kind === "image");
  const aspect =
    canvasWidth && canvasHeight && canvasHeight > 0 ? canvasWidth / canvasHeight : 16 / 9;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !showVideo) return;
    const tolerance = isPlaying ? 1.0 : 0.05;
    if (Math.abs(video.currentTime - sourceSeconds) > tolerance) video.currentTime = sourceSeconds;
  }, [sourceSeconds, showVideo, isPlaying]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !showVideo) return;
    if (isPlaying) void video.play().catch(() => undefined);
    else video.pause();
  }, [isPlaying, showVideo]);

  return (
    <figure className="program-preview" aria-label="Program preview" style={{ aspectRatio: aspect }}>
      {showVideo && frame && (
        <video ref={videoRef} className="program-media" src={previewUrl ?? undefined} playsInline preload="auto" aria-label={`Preview of ${frame.asset.name}`} />
      )}
      {showImage && frame && <img className="program-media" src={previewUrl ?? undefined} alt={frame.asset.name} />}
      {!showVideo && !showImage && <p className="program-empty">{emptyMessage(hasClips, frame, previewUrl)}</p>}
    </figure>
  );
}
