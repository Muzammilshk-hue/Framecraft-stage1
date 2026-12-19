import type { Clip, StudioProjectContract, Track, TransformSettings } from "../../contracts/studio-project";
import { formatMemory, type MemorySnapshot } from "../../app/diagnostics";
import type { BrowserCapabilities } from "../../app/capabilities";
import type { StorageHealth } from "../../storage/storage-policy";
import { formatTimecode } from "../timeline/timeline-model";

export type ClipSelection = { clip: Clip; track: Track; index: number; assetName: string };

export function findClipSelection(project: StudioProjectContract | null, clipId: string | undefined, assetNames: Readonly<Record<string, string>>): ClipSelection | null {
  if (!project || !clipId) return null;
  for (const track of project.tracks) {
    const index = track.clips.findIndex(({ id }) => id === clipId);
    if (index >= 0) return { clip: track.clips[index], track, index, assetName: assetNames[track.clips[index].assetId] ?? "Media" };
  }
  return null;
}

export function ClipInspector({
  selection,
  tracks,
  selectedCount,
  onMoveToTrack,
  onReorder,
  onSetSpeed,
  onSetTransform,
}: {
  selection: ClipSelection | null;
  tracks: readonly Track[];
  selectedCount: number;
  onMoveToTrack: (trackId: string) => void;
  onReorder: (toIndex: number) => void;
  onSetSpeed?: (clipId: string, speed: number) => void;
  onSetTransform?: (clipId: string, transform: Partial<TransformSettings>) => void;
}) {
  return (
    <section className="inspector-section" aria-labelledby="clip-inspector-title">
      <div className="section-heading"><span id="clip-inspector-title">Selection</span><span className="mini-status">{selectedCount}</span></div>
      {!selection ? (
        <p className="inspector-empty">Select a clip on the timeline to inspect it.</p>
      ) : (
        <>
          <p className="file-name" title={selection.assetName}>{selection.assetName}</p>
          <dl className="spec-list">
            <div><dt>Track</dt><dd>{selection.track.name}</dd></div>
            <div><dt>Start</dt><dd>{formatTimecode(selection.clip.startTick)}</dd></div>
            <div><dt>Source in</dt><dd>{formatTimecode(selection.clip.sourceInTick)}</dd></div>
            <div><dt>Source out</dt><dd>{formatTimecode(selection.clip.sourceOutTick)}</dd></div>
            <div>
              <dt>Speed</dt>
              <dd style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="range"
                  min="0.25"
                  max="4"
                  step="0.05"
                  value={selection.clip.speed ?? 1}
                  onChange={(event) => onSetSpeed?.(selection.clip.id, Number(event.currentTarget.value))}
                  aria-label={`Clip speed ${(selection.clip.speed ?? 1) * 100}%`}
                  style={{ flex: 1 }}
                />
                <span style={{ fontSize: "10px", color: "var(--studio-muted)", fontFamily: "var(--mono)" }}>{Math.round((selection.clip.speed ?? 1) * 100)}%</span>
              </dd>
            </div>
            <div>
              <dt>Opacity</dt>
              <dd style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={selection.clip.transform?.opacity ?? 1}
                  onChange={(event) => onSetTransform?.(selection.clip.id, { opacity: Number(event.currentTarget.value) })}
                  aria-label={`Clip opacity ${Math.round((selection.clip.transform?.opacity ?? 1) * 100)}%`}
                  style={{ flex: 1 }}
                />
                <span style={{ fontSize: "10px", color: "var(--studio-muted)", fontFamily: "var(--mono)" }}>{Math.round((selection.clip.transform?.opacity ?? 1) * 100)}%</span>
              </dd>
            </div>
          </dl>
          <label className="field-label">
            Move to track
            <select
              className="select-input"
              value={selection.track.id}
              disabled={selectedCount !== 1}
              onChange={(event) => onMoveToTrack(event.currentTarget.value)}
            >
              {tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
            </select>
          </label>
          <div className="reorder-actions">
            <button type="button" className="button button-subtle" disabled={selectedCount !== 1 || selection.index === 0} onClick={() => onReorder(selection.index - 1)}>Earlier in track</button>
            <button type="button" className="button button-subtle" disabled={selectedCount !== 1 || selection.index >= selection.track.clips.length - 1} onClick={() => onReorder(selection.index + 1)}>Later in track</button>
          </div>
        </>
      )}
    </section>
  );
}

export function RuntimeChecks({
  capabilities,
  storageHealth,
  h264Status,
}: {
  capabilities: BrowserCapabilities | null;
  storageHealth: StorageHealth | null;
  h264Status: string;
}) {
  return (
    <section className="inspector-section capability-section" aria-labelledby="runtime-checks-title">
      <div className="section-heading"><span id="runtime-checks-title">Runtime checks</span><span className="mini-status">LIVE</span></div>
      <ul className="capability-list">
        <li><span>Secure context</span><strong className={capabilities?.secureContext ? "good" : "caution"}>{capabilities?.secureContext ? "Ready" : "Required"}</strong></li>
        <li><span>WebCodecs</span><strong className={capabilities?.webCodecs ? "good" : "caution"}>{capabilities?.webCodecs ? "Detected" : "Unavailable"}</strong></li>
        <li><span>H.264 export</span><strong>{h264Status}</strong></li>
        <li><span>Project persistence</span><strong className={capabilities?.indexedDb ? "good" : "caution"}>{capabilities?.indexedDb ? "IndexedDB" : capabilities ? "Unavailable" : "Checking…"}</strong></li>
        <li><span>Storage quota</span><strong className={storageHealth?.level === "healthy" ? "good" : storageHealth?.level === "critical" ? "caution" : ""}>{storageHealth?.usage.percent === null || !storageHealth ? "Not reported" : `${Math.round(storageHealth.usage.percent)}% used`}</strong></li>
        <li><span>Local file handles</span><strong>{capabilities?.fileSystemAccess ? "Available" : capabilities ? "Relink on reopen" : "Checking…"}</strong></li>
      </ul>
      <p className="support-caveat">{storageHealth?.message ?? "Checking browser storage."} API detection is not a device compatibility claim. Physical Android testing is still required.</p>
    </section>
  );
}

export function SessionDiagnostics({ memory, longTaskCount }: { memory: MemorySnapshot | null; longTaskCount: number }) {
  return (
    <div className="diagnostics-card">
      <div className="section-heading"><span>Diagnostics</span><span className="mini-status">SESSION</span></div>
      <dl className="spec-list compact">
        <div><dt>Memory observed</dt><dd>{memory ? formatMemory(memory.usedBytes) : "Measuring…"}</dd></div>
        <div><dt>Memory source</dt><dd>{memory?.source === "user-agent" ? "browser process estimate" : memory?.source === "js-heap" ? "JS heap only" : "not exposed"}</dd></div>
        {memory?.deviceMemoryHintGb !== null && memory?.deviceMemoryHintGb !== undefined && <div><dt>Device memory hint</dt><dd>{memory.deviceMemoryHintGb} GB (coarse)</dd></div>}
        <div><dt>Long tasks observed</dt><dd>{longTaskCount}</dd></div>
      </dl>
      <p className="diagnostic-note">Browser memory APIs may be unavailable. Device-memory hints are not usage measurements.</p>
    </div>
  );
}