import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import "../styles/studio-editor.css";
import { planSingleSourceExport } from "../core/export-adapter";
import type { ActionResult, ImportOutcome } from "../core/project-session";
import { frameAt, TICKS_PER_SECOND, timelineEndTick, type VisualFrame } from "../core/timeline-queries";
import type { ExportProgress, ExportResult } from "../engine/export-video";
import type { MediaSession } from "../engine/media-session";
import { ActivityPanel } from "../features/activity/ActivityPanel";
import { ExportCard, type SavedExportSummary } from "../features/export/ExportCard";
import { ClipInspector, findClipSelection, RuntimeChecks, SessionDiagnostics } from "../features/inspector/Inspector";
import { MediaBin } from "../features/media/MediaBin";
import { RelinkDialog } from "../features/media/RelinkDialog";
import { ProgramPreview } from "../features/preview/Preview";
import { ProjectPanel } from "../features/project/ProjectPanel";
import { DEFAULT_ZOOM_INDEX, clampZoomIndex, ZOOM_LEVELS_PX_PER_SECOND, formatTimecode } from "../features/timeline/timeline-model";
import { MultitrackTimeline, type TrackFlag } from "../features/timeline/Timeline";
import { IndexedDbStudioStore } from "../storage/indexed-db";
import { freeDerivedCacheIfLow, type StorageHealth } from "../storage/storage-policy";
import { detectBrowserCapabilities, type BrowserCapabilities } from "./capabilities";
import { readMemorySnapshot, type MemorySnapshot } from "./diagnostics";
import { studioSession, useStudioSession } from "./studio-session";

type SavedExport = SavedExportSummary & { objectUrl: string };
type ShortcutHandler = (event: KeyboardEvent) => void;

function describeOutcomes(outcomes: ImportOutcome[]): string {
  const imported = outcomes.filter((outcome) => outcome.success).length;
  const failed = outcomes.filter((outcome) => !outcome.success);
  if (failed.length === 0) return `${imported} file${imported === 1 ? "" : "s"} imported to the media bin.`;
  return `${imported} imported, ${failed.length} failed: ${failed[0].message}`;
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("button, a, [role='button'], [role='slider']"));
}

export function App() {
  const snapshot = useStudioSession();
  const { project, projects, canUndo, canRedo, missingAssetIds, previewUrls, activity, save } = snapshot;
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>([]);
  const [relinkAssetId, setRelinkAssetId] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [capabilities] = useState<BrowserCapabilities>(() => detectBrowserCapabilities());
  const [storage] = useState(() => new IndexedDbStudioStore());
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [memory, setMemory] = useState<MemorySnapshot | null>(null);
  const [longTaskCount, setLongTaskCount] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportBlocker, setExportBlocker] = useState<string | null>(null);
  const [savedExport, setSavedExport] = useState<SavedExport | null>(null);
  const exportController = useRef<AbortController | null>(null);
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const shortcutRef = useRef<ShortcutHandler>(() => undefined);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const pxPerSecond = ZOOM_LEVELS_PX_PER_SECOND[clampZoomIndex(zoomIndex)];
  const endTick = project ? timelineEndTick(project) : 0;
  const frame: VisualFrame | null = project ? frameAt(project, playhead) : null;
  const previewUrl = frame ? previewUrls[frame.asset.id] ?? null : null;
  const assetNames = useMemo(
    () => Object.fromEntries((project?.assets ?? []).map((asset) => [asset.id, asset.name])),
    [project],
  );
  const liveSelection = useMemo(
    () => selectedClipIds.filter((clipId) => findClipSelection(project, clipId, assetNames)),
    [selectedClipIds, project, assetNames],
  );
  const primarySelection = findClipSelection(project, liveSelection[0], assetNames);
  const exportPlan = project ? planSingleSourceExport(project) : null;
  const exportReady = exportPlan?.success === true;
  const notice = localNotice ?? snapshot.notice ?? save.message;

  const report = (result: ActionResult) => {
    if (!result.success) {
      setLocalNotice(result.message);
      return;
    }
    setLocalNotice(result.clampedTick !== undefined ? "Trim stopped at the neighbouring clip edge." : result.message ?? null);
  };

  const seekTo = (tick: number) => {
    const clamped = Math.min(Math.max(tick, 0), Math.max(endTick, 0));
    setPlayhead(clamped);
    void studioSession.ensureFramePreview(clamped);
  };

  const createProject = async (title: string) => {
    setIsPlaying(false);
    setSelectedClipIds([]);
    report(await studioSession.createProject(title));
    seekTo(0);
  };

  const openProject = async (projectId: string) => {
    setIsPlaying(false);
    setSelectedClipIds([]);
    report(await studioSession.openProject(projectId));
    seekTo(0);
  };

  const importMedia = async (files: File[]) => {
    if (!project) {
      const created = await studioSession.createProject("Untitled edit");
      if (!created.success) return setLocalNotice(created.message);
    }
    setLocalNotice(`Importing ${files.length} file${files.length === 1 ? "" : "s"}…`);
    setLocalNotice(describeOutcomes(await studioSession.importFiles(files)));
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) void importMedia(files);
  };

  const addToTimeline = async (assetId: string) => {
    const result = await studioSession.addAssetToTimeline(assetId, { startTick: endTick });
    report(result);
    if (result.success) void studioSession.ensureFramePreview(playhead);
  };

  const selectClip = (clipId: string, additive: boolean) => {
    setSelectedClipIds((current) => {
      if (!additive) return [clipId];
      return current.includes(clipId) ? current.filter((id) => id !== clipId) : [...current, clipId];
    });
  };

  const runCommand = async (command: () => Promise<ActionResult>) => {
    report(await command());
  };

  const splitAtPlayhead = async () => {
    const target = primarySelection;
    if (!target) return setLocalNotice("Select a clip to split.");
    await runCommand(() => studioSession.splitClip(target.clip.id, playhead));
  };

  const deleteSelected = async () => {
    if (liveSelection.length === 0) return;
    await runCommand(() => studioSession.deleteClips(liveSelection));
    setSelectedClipIds([]);
  };

  const duplicateSelected = async () => {
    if (liveSelection.length === 0) return;
    await runCommand(() => studioSession.duplicateClips(liveSelection));
  };

  const mergeSelected = async () => {
    if (liveSelection.length < 2) return setLocalNotice("Select two or more adjacent clips to merge.");
    await runCommand(() => studioSession.mergeClips(liveSelection));
  };

  const togglePlayback = () => {
    if (!project || endTick <= 0) return setLocalNotice("Add a clip to the timeline to play it.");
    setIsPlaying((playing) => !playing);
  };

  useEffect(() => {
    if (!isPlaying || !project) return;
    let frameId = 0;
    let lastTimestamp = performance.now();
    let tick = playheadRef.current;
    const step = (timestamp: number) => {
      tick += ((timestamp - lastTimestamp) / 1000) * TICKS_PER_SECOND;
      lastTimestamp = timestamp;
      if (tick >= endTick) {
        setPlayhead(endTick);
        setIsPlaying(false);
        return;
      }
      const rounded = Math.round(tick);
      setPlayhead(rounded);
      void studioSession.ensureFramePreview(rounded);
      frameId = requestAnimationFrame(step);
    };
    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [isPlaying, project, endTick]);

  useEffect(() => {
    shortcutRef.current = (event) => {
      if (isTextEntry(event.target)) return;
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (modifier && key === "z") {
        event.preventDefault();
        void runCommand(() => (event.shiftKey ? studioSession.redo() : studioSession.undo()));
        return;
      }
      if (modifier && key === "y") {
        event.preventDefault();
        void runCommand(() => studioSession.redo());
        return;
      }
      if (modifier && key === "d") {
        event.preventDefault();
        void duplicateSelected();
        return;
      }
      if (modifier) return;
      if (event.key === " " && !isInteractiveTarget(event.target)) {
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        void deleteSelected();
      } else if (key === "s") {
        void splitAtPlayhead();
      } else if (key === "m") {
        void mergeSelected();
      }
    };
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => shortcutRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const sample = async () => {
      const next = await readMemorySnapshot();
      if (!cancelled) setMemory(next);
    };
    void sample();
    const interval = window.setInterval(() => void sample(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes("longtask")) return;
    const observer = new PerformanceObserver((list) => setLongTaskCount((count) => count + list.getEntries().length));
    observer.observe({ entryTypes: ["longtask"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (save.status !== "saved") return;
    let cancelled = false;
    void freeDerivedCacheIfLow(storage).then(({ health }) => {
      if (!cancelled) setStorageHealth(health);
    });
    return () => {
      cancelled = true;
    };
  }, [save.status, storage]);

  useEffect(() => {
    return () => {
      if (savedExport) URL.revokeObjectURL(savedExport.objectUrl);
    };
  }, [savedExport]);

  const exportVideo = async () => {
    if (!project || !exportPlan?.success) return;
    const file = await studioSession.resolveAssetFile(exportPlan.assetId);
    if (!file) return setExportBlocker("Relink the source video before exporting.");
    const totalSeconds = exportPlan.segments.reduce((sum, segment) => sum + (segment.sourceEnd - segment.sourceStart), 0);
    const controller = new AbortController();
    exportController.current = controller;
    setIsExporting(true);
    setExportBlocker(null);
    setSavedExport(null);
    setExportProgress({ completedSeconds: 0, totalSeconds, videoFrames: 0, audioSamples: 0, bytesWritten: 0 });
    let sourceUrl: string | null = null;
    let media: MediaSession | null = null;
    const startedAt = performance.now();
    try {
      const [{ readNativeVideoMetadata, inspectMediaFile }, exporter] = await Promise.all([
        import("../engine/media-session"),
        import("../engine/export-video"),
      ]);
      sourceUrl = URL.createObjectURL(file);
      media = await inspectMediaFile(file, sourceUrl, await readNativeVideoMetadata(sourceUrl));
      const includeAudio = Boolean(media.audioTrack);
      const support = await exporter.inspectExportSupport(media, includeAudio);
      if (!support.canEncodeVideo) throw new Error(support.reason ?? "This browser cannot encode H.264 video.");
      const result: ExportResult = await exporter.exportEditedVideo({
        session: media,
        segments: exportPlan.segments,
        includeAudio,
        support,
        signal: controller.signal,
        onProgress: setExportProgress,
      });
      setSavedExport({
        objectUrl: URL.createObjectURL(result.file),
        fileName: result.fileName,
        sizeLabel: `${(result.bytesWritten / 1_000_000).toFixed(1)} MB`,
        durationLabel: `${result.expectedDuration.toFixed(1)} s`,
        elapsedSeconds: (performance.now() - startedAt) / 1000,
        savedWithPicker: result.savedWithPicker,
        downloadUrl: "",
      });
      result.cleanup?.();
    } catch (error) {
      setExportBlocker(controller.signal.aborted ? "Export cancelled." : error instanceof Error ? error.message : "Export failed.");
    } finally {
      media?.input?.dispose();
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      exportController.current = null;
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const downloadExport = () => {
    if (!savedExport) return;
    const anchor = document.createElement("a");
    anchor.href = savedExport.objectUrl;
    anchor.download = savedExport.fileName;
    anchor.click();
  };

  const relinkAsset = project?.assets.find((asset) => asset.id === relinkAssetId) ?? null;

  return (
    <main
      className={`studio-shell${isDraggingFile ? " is-drop-target" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <header className="studio-header">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">F</span>
          <div>
            <strong>FRAMECRAFT</strong>
            <span>STUDIO</span>
          </div>
        </div>
        <div className="header-status" role="status" aria-live="polite">
          <span className={`save-dot save-${save.status}`} aria-hidden="true" />
          {save.status === "pending" ? "Saving…" : save.status === "error" ? "Save failed" : project ? "Saved locally" : "No project"}
        </div>
        <div className="header-actions">
          <button type="button" className="button button-subtle" disabled={!canUndo} onClick={() => void runCommand(() => studioSession.undo())}>Undo</button>
          <button type="button" className="button button-subtle" disabled={!canRedo} onClick={() => void runCommand(() => studioSession.redo())}>Redo</button>
          <button type="button" className="button button-gold" disabled={!exportReady || isExporting} onClick={() => void exportVideo()}>
            Export video
          </button>
        </div>
      </header>

      <div className="studio-body">
        <aside className="rail" aria-label="Projects and media">
          <ProjectPanel
            projects={projects}
            currentProjectId={project?.projectId ?? null}
            onCreate={(title) => void createProject(title)}
            onOpen={(projectId) => void openProject(projectId)}
          />
          <MediaBin
            assets={project?.assets ?? []}
            missingAssetIds={missingAssetIds}
            onImport={(files) => void importMedia(files)}
            onAddToTimeline={(assetId) => void addToTimeline(assetId)}
            onRemove={(assetId) => void studioSession.removeAsset(assetId).then(report)}
            onRelink={setRelinkAssetId}
          />
        </aside>

        <section className="editor" aria-label="Video editor">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <span>Studio</span>
            <span aria-hidden="true">/</span>
            <strong>{project?.title ?? "No project open"}</strong>
          </nav>

          {!project ? (
            <div className="empty-state">
              <p className="eyebrow">Start a local project</p>
              <h1>Bring a moment into focus.</h1>
              <p>Import video, audio, or images from this device. Originals stay local; only project metadata is saved in this browser.</p>
              <button type="button" className="button button-gold" onClick={() => void createProject("Untitled edit")}>New project</button>
              <p className="empty-hint">or drop media files anywhere on this page</p>
            </div>
          ) : (
            <div className="editor-workbench">
              <div className="editor-center">
                <ProgramPreview frame={frame} previewUrl={previewUrl} isPlaying={isPlaying} hasClips={endTick > 0} />

                <div className="transport" role="group" aria-label="Playback">
                  <button type="button" className="button button-subtle transport-play" aria-pressed={isPlaying} onClick={togglePlayback}>
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                  <span className="timecode" aria-live="off">{formatTimecode(playhead)} / {formatTimecode(endTick)}</span>
                  <div className="editing-tools" role="toolbar" aria-label="Editing">
                    <button type="button" className="text-button" onClick={() => void splitAtPlayhead()} disabled={!primarySelection}>Split (S)</button>
                    <button type="button" className="text-button" onClick={() => void mergeSelected()} disabled={liveSelection.length < 2}>Merge (M)</button>
                    <button type="button" className="text-button" onClick={() => void duplicateSelected()} disabled={liveSelection.length === 0}>Duplicate</button>
                    <button type="button" className="text-button" onClick={() => void deleteSelected()} disabled={liveSelection.length === 0}>Delete</button>
                  </div>
                  <div className="view-tools">
                    <button type="button" className="text-button" aria-pressed={snapEnabled} onClick={() => setSnapEnabled((value) => !value)}>Snap</button>
                    <button type="button" className="text-button" aria-label="Zoom out" disabled={zoomIndex === 0} onClick={() => setZoomIndex((value) => clampZoomIndex(value - 1))}>−</button>
                    <button type="button" className="text-button" aria-label="Zoom in" disabled={zoomIndex >= ZOOM_LEVELS_PX_PER_SECOND.length - 1} onClick={() => setZoomIndex((value) => clampZoomIndex(value + 1))}>+</button>
                  </div>
                </div>

                <MultitrackTimeline
                  project={project}
                  playheadTick={playhead}
                  pxPerSecond={pxPerSecond}
                  selectedClipIds={liveSelection}
                  snapEnabled={snapEnabled}
                  assetNames={assetNames}
                  onSelectClip={selectClip}
                  onSeek={seekTo}
                  onMoveClips={(clipIds, delta) => void runCommand(() => studioSession.moveClips(clipIds, delta))}
                  onTrimClip={(clipId, edge, target) => void runCommand(() => studioSession.trimClip(clipId, edge, target))}
                  onTrackFlag={(trackId: string, flag: TrackFlag, value: boolean) => void runCommand(() => studioSession.setTrackFlag(trackId, flag, value))}
                  onMoveTrack={(trackId, direction) => void runCommand(() => studioSession.moveTrack(trackId, direction))}
                />

                {notice && <p className="notice-line" role="status">{notice}</p>}
              </div>

              <aside className="inspector" aria-label="Inspector">
                <ClipInspector
                  selection={primarySelection}
                  tracks={project.tracks}
                  selectedCount={liveSelection.length}
                  onMoveToTrack={(trackId) => primarySelection && void runCommand(() => studioSession.moveClips([primarySelection.clip.id], 0, trackId))}
                  onReorder={(toIndex) => primarySelection && void runCommand(() => studioSession.reorderClip(primarySelection.clip.id, toIndex))}
                />
                <section className="inspector-section export-section" aria-labelledby="export-title">
                  <div className="section-heading"><span id="export-title">Export</span></div>
                  <ExportCard
                            blockedReason={exportBlocker ?? (exportPlan && !exportPlan.success ? exportPlan.message : null)}
                    isExporting={isExporting}
                    progress={exportProgress}
                    saved={savedExport}
                    onCancel={() => exportController.current?.abort()}
                    onDownload={downloadExport}
                  />
                </section>
                <RuntimeChecks capabilities={capabilities} storageHealth={storageHealth} h264Status={isExporting ? "Rendering" : "Checked on export"} />
                <SessionDiagnostics memory={memory} longTaskCount={longTaskCount} />
                <ActivityPanel events={activity} />
              </aside>
            </div>
          )}
        </section>
      </div>

      <RelinkDialog
        key={relinkAssetId ?? "none"}
        asset={relinkAsset}
        onClose={() => setRelinkAssetId(null)}
        onRelink={async (file, force) => {
          if (!relinkAssetId) return { success: false, message: "No asset selected." } as ActionResult;
          return studioSession.relinkAsset(relinkAssetId, file, { force });
        }}
      />

      <footer className="studio-footer">
        <span>FRAMECRAFT STUDIO · PHASE 3 MULTITRACK</span>
        <span>Not certified for Android devices</span>
      </footer>
    </main>
  );
}
