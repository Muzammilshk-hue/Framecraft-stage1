import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import "../styles/studio-editor.css";
import { planProjectExport } from "../core/export-adapter";
import type { ActionResult, ImportOutcome } from "../core/project-session";
import { clipEndTick, frameAt, TICKS_PER_SECOND, timelineEndTick, type VisualFrame } from "../core/timeline-queries";
import type { ExportProgress, ExportResult } from "../engine/export-video";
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
import { readEditorMode, isGenerator2DMode } from "./editor-mode";
import { studioSession, useStudioSession } from "./studio-session";
import { ContextualPanels, BottomEditingToolbar } from "../features/editor/ContextualPanels";
import { Generator2DWorkspace } from "../features/generator-2d";

type SavedExport = SavedExportSummary & { objectUrl: string; cleanup?: () => Promise<void> };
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
  const editorMode = readEditorMode();
  const isGen2D = isGenerator2DMode(editorMode);

  if (isGen2D) {
    return (
      <Generator2DWorkspace
        onBack={() => {
          if (window.parent !== window) {
            window.parent.postMessage({ type: "FRAMECRAFT_GENERATOR2D_CLOSE" }, window.location.origin);
          }
        }}
      />
    );
  }

  const snapshot = useStudioSession();
  const { project, projects, missingAssetIds, previewUrls, activity, save } = snapshot;
  const [playhead, setPlayhead] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [zoomIndex] = useState(DEFAULT_ZOOM_INDEX);
  const [snapEnabled] = useState(true);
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
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [editingPanel, setEditingPanel] = useState<"speed" | "volume" | "opacity" | "transform" | null>(null);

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
  const exportPlan = project ? planProjectExport(project) : null;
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

  const importMedia = async (files: File[], projectTitle = "Untitled edit", projectId?: string, dedupe = false) => {
    const current = studioSession.getSnapshot().project;
    if (!current || (projectId && current.projectId !== projectId)) {
      const opened = projectId
        ? await studioSession.openOrCreateProject(projectId, projectTitle)
        : await studioSession.createProject(projectTitle);
      if (!opened.success) {
        setLocalNotice(opened.message);
        return { success: false, message: opened.message };
      }
    }
    setLocalNotice(`Importing ${files.length} file${files.length === 1 ? "" : "s"}…`);
    const outcomes = await studioSession.importFiles(files, { dedupe });
    const message = describeOutcomes(outcomes);
    setLocalNotice(message);
    return {
      success: outcomes.length > 0 && outcomes.every((outcome) => outcome.success),
      message,
      assetId: outcomes.find((outcome) => outcome.success && outcome.assetId)?.assetId,
    };
  };

  const importMediaRef = useRef(importMedia);
  importMediaRef.current = importMedia;

  const receivedParentProjects = useRef(new Set<string>());

  useEffect(() => {
    const receiveProject = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;

      if (!data) return;

      if (data.type === "FRAMECRAFT_PARENT_HELLO") {
        window.parent.postMessage(
          { type: "FRAMECRAFT_STUDIO_READY" },
          window.location.origin,
        );
        return;
      }

      if (
        data.type !== "FRAMECRAFT_IMPORT_FILE" ||
        typeof data.projectId !== "string" ||
        !(data.file instanceof File)
      ) return;

      if (receivedParentProjects.current.has(data.projectId)) return;
      receivedParentProjects.current.add(data.projectId);

      void (async () => {
        const result = await importMediaRef.current(
          [data.file],
          typeof data.projectName === "string" ? data.projectName : "FrameCraft project",
          data.projectId,
          true,
        );
        // Opening a parent project should land on a usable timeline, but must not add duplicate clips on reopen.
        const importedProject = studioSession.getSnapshot().project;
        if (result.success && result.assetId && importedProject && importedProject.projectId === data.projectId && timelineEndTick(importedProject) === 0) {
          await studioSession.addAssetToTimeline(result.assetId, { startTick: 0 });
        }
        window.parent.postMessage(
          {
            type: "FRAMECRAFT_IMPORT_RESULT",
            projectId: data.projectId,
            success: result.success,
            message: result.message,
          },
          window.location.origin,
        );
      })();
    };

    window.addEventListener("message", receiveProject);

    if (window.parent !== window) {
      window.parent.postMessage(
        { type: "FRAMECRAFT_STUDIO_READY" },
        window.location.origin,
      );
    }

    return () => window.removeEventListener("message", receiveProject);
  }, []);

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

  const adjustClipTrim = async () => {
    const target = primarySelection;
    if (!target) return setLocalNotice("Select a clip to trim.");
    const frames = window.prompt("Trim end by (frames)", "1");
    if (frames === null) return;
    const n = Math.round(Number(frames));
    if (!Number.isFinite(n) || n <= 0) return setLocalNotice("Enter a valid number of frames.");
    const oneFrame = Math.round(TICKS_PER_SECOND / 30);
    const currentEnd = clipEndTick(target.clip);
    const targetTick = Math.max(target.clip.startTick + oneFrame, currentEnd - n * oneFrame);
    await runCommand(() => studioSession.trimClip(target.clip.id, "end", targetTick));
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
      if (savedExport) {
        URL.revokeObjectURL(savedExport.objectUrl);
        void savedExport.cleanup?.();
      }
    };
  }, [savedExport]);

  const exportVideo = async () => {
    if (!project || !exportPlan?.success) return;
    const includeAudio = exportPlan.includeAudio;
    const totalSeconds = exportPlan.durationSeconds;
    const controller = new AbortController();
    exportController.current = controller;
    setIsExporting(true);
    setExportBlocker(null);
    setSavedExport(null);
    setExportProgress({ completedSeconds: 0, totalSeconds, videoFrames: 0, audioSamples: 0, bytesWritten: 0 });
    const startedAt = performance.now();
    try {
      const exporter = await import("../engine/export-video");
      const support = await exporter.inspectExportSupport(project, includeAudio);
      if (!support.canEncodeVideo) throw new Error(support.reason ?? "This browser cannot encode H.264 video.");
      const result: ExportResult = await exporter.exportProjectVideo({
        project,
        resolveAssetFile: (assetId) => studioSession.resolveAssetFile(assetId),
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
        cleanup: result.cleanup,
      });
      if (window.parent !== window) {
        window.parent.postMessage(
          {
            type: "FRAMECRAFT_EXPORT_RESULT",
            projectId: project.projectId,
            success: true,
            message: `${result.fileName} rendered and validated (${result.expectedDuration.toFixed(1)} s).`,
            fileName: result.fileName,
            durationSeconds: result.expectedDuration,
            bytesWritten: result.bytesWritten,
          },
          window.location.origin,
        );
      }
    } catch (error) {
      const message = controller.signal.aborted ? "Export cancelled." : error instanceof Error ? error.message : "Export failed.";
      setExportBlocker(message);
      if (window.parent !== window) {
        window.parent.postMessage(
          {
            type: "FRAMECRAFT_EXPORT_RESULT",
            projectId: project.projectId,
            success: false,
            message,
          },
          window.location.origin,
        );
      }
    } finally {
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
      data-editor-mode={editorMode}
      className={`studio-shell${isDraggingFile ? " is-drop-target" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <header className="studio-header">
        <button
          type="button"
          className="button button-subtle mobile-library-toggle"
          aria-expanded={mobileLibraryOpen}
          aria-controls="studio-library"
          onClick={() => setMobileLibraryOpen((open) => !open)}
        >
          {mobileLibraryOpen ? "Close library" : "Library"}
        </button>
        <div className="brand-compact">
          <span className="brand-mark" aria-hidden="true">F</span>
          <div>
            <strong>FRAMECRAFT</strong>
            <span>STUDIO</span>
          </div>
        </div>
        <div className="header-actions-compact">
          <button
            type="button"
            className="button button-subtle"
            aria-pressed={showInspector}
            aria-label={showInspector ? "Hide inspector" : "Show inspector"}
            onClick={() => setShowInspector((open) => !open)}
          >
            {showInspector ? "✕ Inspector" : "☰ Inspector"}
          </button>
          <button type="button" className="button button-gold" disabled={!exportReady || isExporting} onClick={() => void exportVideo()}>
            Export
          </button>
        </div>
      </header>

      <div className="studio-body">
        <aside id="studio-library" className={`rail${mobileLibraryOpen ? " is-mobile-open" : ""}`} aria-label="Projects and media">
          <button type="button" className="rail-close" onClick={() => setMobileLibraryOpen(false)}>Close library</button>
          <ProjectPanel
            projects={projects}
            currentProjectId={project?.projectId ?? null}
            onCreate={(title) => void createProject(title)}
            onOpen={(projectId) => {
              setMobileLibraryOpen(false);
              void openProject(projectId);
            }}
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
          {!project ? (
            <div className="empty-state">
              <p className="eyebrow">Start a local project</p>
              <h1>Bring a moment into focus.</h1>
              <p>Import video, audio, or images from this device. Originals stay local; only project metadata is saved in this browser.</p>
              <button type="button" className="button button-gold" onClick={() => void createProject("Untitled edit")}>New project</button>
              <p className="empty-hint">or drop media files anywhere on this page</p>
            </div>
          ) : (
            <div className="editor-workspace">
              {/* Large preview area */}
              <div className="preview-zone">
                <ProgramPreview
                  frame={frame}
                  previewUrl={previewUrl}
                  isPlaying={isPlaying}
                  hasClips={endTick > 0}
                  canvasWidth={project?.canvas.width}
                  canvasHeight={project?.canvas.height}
                />

                <div className="transport" role="group" aria-label="Playback">
                  <button type="button" className="button button-subtle transport-play" aria-pressed={isPlaying} onClick={togglePlayback}>
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                  <span className="timecode" aria-live="off">{formatTimecode(playhead)} / {formatTimecode(endTick)}</span>
                </div>
              </div>

              {/* Multitrack timeline */}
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
          )}

          {/* Bottom contextual editing toolbar */}
          <BottomEditingToolbar
            selection={primarySelection ? { clip: primarySelection.clip, trackId: primarySelection.track.id } : null}
            activePanel={editingPanel}
            setActivePanel={setEditingPanel}
            isPlaying={isPlaying}
            togglePlayback={togglePlayback}
            onSplit={splitAtPlayhead}
            onTrim={adjustClipTrim}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            onExport={exportVideo}
            exportReady={exportReady}
            isExporting={isExporting}
          />

          {/* Contextual editing panel: slide-up overlay for speed, volume, opacity, transform */}
          {editingPanel && primarySelection && (
            <ContextualPanels
              selection={{ clip: primarySelection.clip, trackId: primarySelection.track.id }}
              activePanel={editingPanel}
              onSetSpeed={(clipId, speed) => void runCommand(() => studioSession.setClipSpeed(clipId, speed))}
              onSetGain={(clipId, gain) => void runCommand(() => studioSession.setClipAudio(clipId, gain))}
              onSetTransform={(clipId, transform) => void runCommand(() => studioSession.setClipTransform(clipId, transform))}
              onClose={() => setEditingPanel(null)}
            />
          )}
        </section>

        {/* Inspector: bottom sheet overlay, closed by default on phones */}
        {project && showInspector && (
          <aside className="inspector inspector-bottom-sheet" aria-label="Inspector">
            <button type="button" className="inspector-sheet-close" onClick={() => setShowInspector(false)}>✕ Close inspector</button>
            <ClipInspector
              selection={primarySelection}
              tracks={project.tracks}
              selectedCount={liveSelection.length}
              onMoveToTrack={(trackId) => primarySelection && void runCommand(() => studioSession.moveClips([primarySelection.clip.id], 0, trackId))}
              onReorder={(toIndex) => primarySelection && void runCommand(() => studioSession.reorderClip(primarySelection.clip.id, toIndex))}
              onSetSpeed={(clipId, speed) => primarySelection && void runCommand(() => studioSession.setClipSpeed(clipId, speed))}
              onSetTransform={(clipId, transform) => primarySelection && void runCommand(() => studioSession.setClipTransform(clipId, transform))}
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
        )}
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
        <span>
          FRAMECRAFT STUDIO · {editorMode === "professional" ? "PROFESSIONAL MODE" : "FAMILY MODE"} · SHARED ENGINE
        </span>
        <span>Not certified for Android devices</span>
      </footer>
    </main>
  );
}
