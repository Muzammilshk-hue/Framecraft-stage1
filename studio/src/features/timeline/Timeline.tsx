import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { Clip, StudioProjectContract, Track } from "../../contracts/studio-project";
import { clipEndTick, TICKS_PER_SECOND } from "../../core/timeline-queries";
import {
  formatTimecode,
  pxToTick,
  rulerStepSeconds,
  snapCandidates,
  snapTick,
  tickToPx,
  timelineSpanTicks,
} from "./timeline-model";

const TRACK_ROW_PX = 52;
const CONTENT_PADDING_PX = 240;

type TrimEdge = "start" | "end";
type Drag =
  | { kind: "move"; clipIds: string[]; originX: number; minStart: number; deltaTicks: number; candidates: number[] }
  | { kind: "trim"; clipId: string; edge: TrimEdge; originX: number; baseTick: number; targetTick: number; candidates: number[] }
  | { kind: "scrub" };

export type TrackFlag = "muted" | "locked";

export type MultitrackTimelineProps = {
  project: StudioProjectContract;
  playheadTick: number;
  pxPerSecond: number;
  selectedClipIds: readonly string[];
  snapEnabled: boolean;
  assetNames: Readonly<Record<string, string>>;
  onSelectClip: (clipId: string, additive: boolean) => void;
  onSeek: (tick: number) => void;
  onMoveClips: (clipIds: string[], deltaTicks: number) => void;
  onTrimClip: (clipId: string, edge: TrimEdge, targetTick: number) => void;
  onTrackFlag: (trackId: string, flag: TrackFlag, value: boolean) => void;
  onMoveTrack: (trackId: string, direction: -1 | 1) => void;
};

function findClip(project: StudioProjectContract, clipId: string): Clip | undefined {
  for (const track of project.tracks) {
    const clip = track.clips.find(({ id }) => id === clipId);
    if (clip) return clip;
  }
  return undefined;
}

function trackLabel(track: Track): string {
  return `${track.name}${track.locked ? ", locked" : ""}${track.muted ? ", muted" : ""}`;
}

/** Multitrack editor. Drag operations preview locally and commit one command on release. */
export function MultitrackTimeline({
  project,
  playheadTick,
  pxPerSecond,
  selectedClipIds,
  snapEnabled,
  assetNames,
  onSelectClip,
  onSeek,
  onMoveClips,
  onTrimClip,
  onTrackFlag,
  onMoveTrack,
}: MultitrackTimelineProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const tracks = [...project.tracks].sort((a, b) => a.order - b.order);
  const spanTicks = timelineSpanTicks(project);
  const contentWidth = tickToPx(spanTicks, pxPerSecond) + CONTENT_PADDING_PX;
  const rulerStep = rulerStepSeconds(pxPerSecond);
  const rulerMarks = Array.from({ length: Math.floor(spanTicks / TICKS_PER_SECOND / rulerStep) + 1 }, (_, index) => index * rulerStep);

  const updateDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const tickFromClientX = (clientX: number): number => {
    const rect = contentRef.current?.getBoundingClientRect();
    return pxToTick(Math.max(0, clientX - (rect?.left ?? 0)), pxPerSecond);
  };

  const startClipDrag = (event: ReactPointerEvent<HTMLButtonElement>, clip: Clip) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    const additive = event.shiftKey || event.metaKey || event.ctrlKey;
    if (additive) {
      onSelectClip(clip.id, true);
      return;
    }
    const clipIds = selectedClipIds.includes(clip.id) ? [...selectedClipIds] : [clip.id];
    if (!selectedClipIds.includes(clip.id)) onSelectClip(clip.id, false);
    const movingStarts = clipIds.map((id) => findClip(project, id)?.startTick ?? clip.startTick);
    event.currentTarget.setPointerCapture(event.pointerId);
    updateDrag({
      kind: "move",
      clipIds,
      originX: event.clientX,
      minStart: Math.min(...movingStarts),
      deltaTicks: 0,
      candidates: snapCandidates(project, playheadTick, new Set(clipIds)),
    });
  };

  const startTrim = (event: ReactPointerEvent<HTMLSpanElement>, clip: Clip, edge: TrimEdge) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    const baseTick = edge === "start" ? clip.startTick : clipEndTick(clip);
    event.currentTarget.setPointerCapture(event.pointerId);
    updateDrag({
      kind: "trim",
      clipId: clip.id,
      edge,
      originX: event.clientX,
      baseTick,
      targetTick: baseTick,
      candidates: snapCandidates(project, playheadTick, new Set([clip.id])),
    });
  };

  const startScrub = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateDrag({ kind: "scrub" });
    onSeek(tickFromClientX(event.clientX));
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const current = dragRef.current;
    if (!current) return;
    if (current.kind === "scrub") {
      onSeek(tickFromClientX(event.clientX));
      return;
    }
    const deltaPx = event.clientX - current.originX;
    if (current.kind === "move") {
      const rawStart = Math.max(0, current.minStart + pxToTick(deltaPx, pxPerSecond));
      const start = snapEnabled ? snapTick(rawStart, current.candidates, pxPerSecond) : rawStart;
      updateDrag({ ...current, deltaTicks: start - current.minStart });
      return;
    }
    const rawTarget = Math.max(0, current.baseTick + pxToTick(deltaPx, pxPerSecond));
    const target = snapEnabled ? snapTick(rawTarget, current.candidates, pxPerSecond) : rawTarget;
    updateDrag({ ...current, targetTick: target });
  };

  const finishDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const current = dragRef.current;
    if (!current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    updateDrag(null);
    if (current.kind === "move" && current.deltaTicks !== 0) onMoveClips(current.clipIds, current.deltaTicks);
    if (current.kind === "trim" && current.targetTick !== current.baseTick) onTrimClip(current.clipId, current.edge, current.targetTick);
  };

  const displayedStart = (clip: Clip): number => {
    if (drag?.kind === "move" && drag.clipIds.includes(clip.id)) return clip.startTick + drag.deltaTicks;
    if (drag?.kind === "trim" && drag.clipId === clip.id && drag.edge === "start") return drag.targetTick;
    return clip.startTick;
  };

  const displayedEnd = (clip: Clip): number => {
    if (drag?.kind === "move" && drag.clipIds.includes(clip.id)) return clipEndTick(clip) + drag.deltaTicks;
    if (drag?.kind === "trim" && drag.clipId === clip.id && drag.edge === "end") return drag.targetTick;
    return clipEndTick(clip);
  };

  return (
    <section className="timeline" aria-label="Multitrack timeline">
      <div className="timeline-scroll">
        <div className="timeline-ruler-row">
          <div className="timeline-header-cell" aria-hidden="true">Timeline</div>
          <div
            className="timeline-ruler"
            role="slider"
            tabIndex={0}
            aria-label="Playhead position"
            aria-valuemin={0}
            aria-valuemax={Math.round(spanTicks / TICKS_PER_SECOND * 100) / 100}
            aria-valuenow={Math.round(playheadTick / TICKS_PER_SECOND * 100) / 100}
            aria-valuetext={formatTimecode(playheadTick)}
            style={{ width: contentWidth }}
            onPointerDown={startScrub}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
          >
            {rulerMarks.map((seconds) => (
              <span key={seconds} className="ruler-mark" style={{ left: tickToPx(seconds * TICKS_PER_SECOND, pxPerSecond) }}>
                {formatTimecode(seconds * TICKS_PER_SECOND)}
              </span>
            ))}
            <span className="playhead-line" style={{ left: tickToPx(playheadTick, pxPerSecond) }} aria-hidden="true" />
          </div>
        </div>

        {tracks.map((track, trackIndex) => (
          <div key={track.id} className={`timeline-track-row track-${track.kind}`}>
            <div className="timeline-header-cell track-header" aria-label={trackLabel(track)}>
              <span className="track-name">{track.name}</span>
              <span className="track-controls">
                <button type="button" className="track-button" aria-pressed={track.muted} aria-label={`Mute ${track.name}`} onClick={() => onTrackFlag(track.id, "muted", !track.muted)}>M</button>
                <button type="button" className="track-button" aria-pressed={track.locked} aria-label={`Lock ${track.name}`} onClick={() => onTrackFlag(track.id, "locked", !track.locked)}>L</button>
                <button type="button" className="track-button" aria-label={`Move ${track.name} up`} disabled={trackIndex === 0} onClick={() => onMoveTrack(track.id, -1)}>↑</button>
                <button type="button" className="track-button" aria-label={`Move ${track.name} down`} disabled={trackIndex === tracks.length - 1} onClick={() => onMoveTrack(track.id, 1)}>↓</button>
              </span>
            </div>
            <div
              className="timeline-lane"
              style={{ width: contentWidth, height: TRACK_ROW_PX }}
              ref={trackIndex === 0 ? contentRef : undefined}
              onPointerDown={startScrub}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
            >
              {track.clips.map((clip) => {
                const start = displayedStart(clip);
                const end = displayedEnd(clip);
                const selected = selectedClipIds.includes(clip.id);
                const name = assetNames[clip.assetId] ?? "Media";
                return (
                  <button
                    key={clip.id}
                    type="button"
                    className={`clip-block${selected ? " is-selected" : ""}`}
                    style={{ left: tickToPx(start, pxPerSecond), width: Math.max(tickToPx(end - start, pxPerSecond), 8) }}
                    aria-pressed={selected}
                    aria-label={`${name}, ${formatTimecode(start)} to ${formatTimecode(end)}${track.locked ? ", locked" : ""}`}
                    disabled={track.locked}
                    onPointerDown={(event) => startClipDrag(event, clip)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                    onClick={(event) => {
                      if (event.detail === 0) onSelectClip(clip.id, event.shiftKey);
                    }}
                  >
                    <span className="clip-trim clip-trim-start" aria-hidden="true" onPointerDown={(event) => startTrim(event, clip, "start")} />
                    <span className="clip-label">{name}</span>
                    <span className="clip-trim clip-trim-end" aria-hidden="true" onPointerDown={(event) => startTrim(event, clip, "end")} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="timeline-hint">Drag clips to move, drag their edges to trim, click the ruler to scrub. Hold Shift to add clips to the selection.</p>
    </section>
  );
}
