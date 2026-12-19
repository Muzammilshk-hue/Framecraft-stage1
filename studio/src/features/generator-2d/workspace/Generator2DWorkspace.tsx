/**
 * Generator 2D Workspace - Scene list with previews, editing, reordering, approval.
 * Manages the complete storyboard workflow for the 2D Generator.
 */

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { ArrowLeft, Check, X, Eye, Edit, Trash2, Plus, GripVertical, Sparkles, Loader2, Download } from "lucide-react";
import { ScenePreviewPlayer } from "../../scene-preview/ScenePreviewPlayer";
import { ScenePreview } from "../../scene-preview/ScenePreview";
import type { SceneJSON } from "../../../contracts/scene-schema";
import { GeneratorEditor } from "../GeneratorEditor";
import { exportGenerator2DVideo, inspectGenerator2DExportSupport } from "../export";

interface StoryboardScene {
  id: string;
  scene: SceneJSON;
  approved: boolean;
  order: number;
  narrationText?: string;
  narrationAudio?: string;
}

interface Generator2DWorkspaceProps {
  initialScenes?: StoryboardScene[];
  onScenesChange?: (scenes: StoryboardScene[]) => void;
  onExport?: (scenes: StoryboardScene[]) => void;
  onBack: () => void;
}

const STORAGE_KEY = "framecraft-generator2d-storyboard";

function generateSceneId() {
  return `scene-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/** Parses the FrameAI Explainer response body safely: empty or non-JSON bodies yield null instead of throwing. */
async function parseExplainerResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function loadFromStorage(): StoryboardScene[] | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    console.warn("Failed to load storyboard from storage:", e);
  }
  return null;
}

function saveToStorage(scenes: StoryboardScene[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scenes));
  } catch (e) {
    console.warn("Failed to save storyboard to storage:", e);
  }
}

export function Generator2DWorkspace({ initialScenes, onScenesChange, onExport, onBack }: Generator2DWorkspaceProps) {
  const [scenes, setScenes] = useState<StoryboardScene[]>(() => {
    const stored = loadFromStorage();
    if (stored && stored.length > 0) return stored;
    return initialScenes ?? [];
  });
  const [activeTab, setActiveTab] = useState<"storyboard" | "editor" | "preview" | "export">("storyboard");
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(null);
  const [editingScene, setEditingScene] = useState<StoryboardScene | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [previewScene, setPreviewScene] = useState<SceneJSON | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [showFrameAI, setShowFrameAI] = useState(false);
  const [frameAIPrompt, setFrameAIPrompt] = useState("");
  const [frameAILoading, setFrameAILoading] = useState(false);
  const [frameAIError, setFrameAIError] = useState<string | null>(null);
  const dragOverSceneId = useRef<string | null>(null);

  useEffect(() => {
    saveToStorage(scenes);
    onScenesChange?.(scenes);

    if (window.parent !== window) {
      window.parent.postMessage(
        {
          type: "FRAMECRAFT_GENERATOR2D_SCENES_UPDATED",
          scenes: scenes.map((s) => ({ id: s.id, title: s.scene.title, approved: s.approved, order: s.order })),
        },
        window.location.origin,
      );
    }
  }, [scenes, onScenesChange]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "FRAMECRAFT_PARENT_HELLO") {
        window.parent.postMessage(
          { type: "FRAMECRAFT_STUDIO_READY" },
          window.location.origin,
        );
      }

      if (event.data?.type === "FRAMECRAFT_GENERATOR2D_INITIAL_SCENES") {
        const initialScenes = event.data.scenes ?? [];
        if (initialScenes.length > 0) {
          setScenes(initialScenes);
        }
      }
    };

    window.addEventListener("message", handleMessage);

    if (window.parent !== window) {
      window.parent.postMessage(
        { type: "FRAMECRAFT_STUDIO_READY" },
        window.location.origin,
      );
    }

    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const handleFrameAIGenerate = useCallback(async () => {
    if (!frameAIPrompt.trim() || frameAILoading) return;

    setFrameAILoading(true);
    setFrameAIError(null);
    setGenerating(true);
    setGenerationError(null);

    try {
      const response = await fetch("/api/frameai-explainer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: frameAIPrompt, mode: "generator-2d" }),
      });
      const data = await parseExplainerResponse(response);

      const payload = data as {
        error?: string;
        scenes?: unknown[];
        warnings?: unknown[];
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error || `FrameAI Explainer responded ${response.status}.`);
      }

      if (!payload || !Array.isArray(payload.scenes) || payload.scenes.length === 0) {
        throw new Error(payload?.error || "No valid scenes generated.");
      }

      const scenesPayload = payload.scenes as SceneJSON[];

      const newScenes: StoryboardScene[] = scenesPayload.map((scene: SceneJSON, index: number) => ({
        id: generateSceneId(),
        scene,
        approved: false,
        order: scenes.length + index,
        narrationText: "",
      }));

      setScenes((prev) => [...prev, ...newScenes]);
      setShowFrameAI(false);
      setFrameAIPrompt("");
      setActiveTab("storyboard");

      const warnings = payload?.warnings;
      if (warnings && warnings.length > 0) {
        console.warn("FrameAI warnings:", warnings);
      }
    } catch (error) {
      setFrameAIError(error instanceof Error ? error.message : "Failed to generate storyboard.");
    } finally {
      setFrameAILoading(false);
      setGenerating(false);
    }
  }, [frameAIPrompt, frameAILoading, scenes.length]);

  const handleApproveScene = useCallback((sceneId: string) => {
    setScenes((prev) =>
      prev.map((s) =>
        s.id === sceneId ? { ...s, approved: !s.approved } : s
      )
    );
  }, []);

  const handleDeleteScene = useCallback((sceneId: string) => {
    setScenes((prev) => prev.filter((s) => s.id !== sceneId));
  }, []);

  const handleDuplicateScene = useCallback((sceneId: string) => {
    setScenes((prev) => {
      const scene = prev.find((s) => s.id === sceneId);
      if (!scene) return prev;
      const duplicate: StoryboardScene = {
        ...scene,
        id: generateSceneId(),
        order: Math.max(...prev.map((s) => s.order), 0) + 1,
        approved: false,
      };
      return [...prev, duplicate];
    });
  }, []);

  const handleReorderScenes = useCallback((fromIndex: number, toIndex: number) => {
    setScenes((prev) => {
      const newScenes = [...prev];
      const [moved] = newScenes.splice(fromIndex, 1);
      newScenes.splice(toIndex, 0, moved);
      return newScenes.map((s, i) => ({ ...s, order: i }));
    });
  }, []);

  const handleEditScene = useCallback((scene: StoryboardScene) => {
    setEditingScene(scene);
    setActiveTab("editor");
  }, []);

  const handleSceneUpdated = useCallback((updatedScene: SceneJSON) => {
    if (!editingScene) return;
    setScenes((prev) =>
      prev.map((s) =>
        s.id === editingScene.id ? { ...s, scene: updatedScene, updatedAt: new Date().toISOString() } : s
      )
    );
  }, [editingScene]);

  const handlePreviewScene = useCallback((scene: SceneJSON) => {
    setPreviewScene(scene);
  }, []);

  const handleExport = useCallback(async () => {
    const approvedScenes = scenes.filter((s) => s.approved);
    if (approvedScenes.length === 0) {
      alert("Please approve at least one scene to export.");
      return;
    }
    setExporting(true);
    setExportProgress(0);
    setGenerationError(null);

    try {
      const support = await inspectGenerator2DExportSupport(
        approvedScenes.map((s) => s.scene),
        { includeAudio: false, resolution: "720p" }
      );
      if (!support.canEncodeVideo) {
        throw new Error(support.reason || "Video encoding not supported on this browser.");
      }

      const result = await exportGenerator2DVideo({
        scenes: approvedScenes.map((s) => s.scene),
        includeAudio: false,
        resolution: "720p",
        onProgress: (progress) => {
          setExportProgress(Math.min(99, Math.round((progress.completedSeconds / progress.totalSeconds) * 100)));
        },
      });

      const url = URL.createObjectURL(result.file);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onExport?.(approvedScenes);

      if (window.parent !== window) {
        window.parent.postMessage(
          {
            type: "FRAMECRAFT_GENERATOR2D_EXPORT_RESULT",
            success: true,
            fileName: result.fileName,
            message: `${result.fileName} rendered and validated (${result.expectedDuration.toFixed(1)} s).`,
          },
          window.location.origin,
        );
      }

      setExporting(false);
      setExportProgress(100);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Export failed.";
      setGenerationError(message);
      setExporting(false);
      setExportProgress(0);

      if (window.parent !== window) {
        window.parent.postMessage(
          {
            type: "FRAMECRAFT_GENERATOR2D_EXPORT_RESULT",
            success: false,
            message,
          },
          window.location.origin,
        );
      }
    }
  }, [scenes, onExport]);

  const handleDragOver = useCallback((e: React.DragEvent, sceneId: string) => {
    e.preventDefault();
    dragOverSceneId.current = sceneId;
  }, []);

  const handleDragLeave = useCallback(() => {
    dragOverSceneId.current = null;
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, targetSceneId: string) => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData("text/plain");
    if (!draggedId || draggedId === targetSceneId) {
      dragOverSceneId.current = null;
      return;
    }
    const fromIndex = scenes.findIndex((s) => s.id === draggedId);
    const toIndex = scenes.findIndex((s) => s.id === targetSceneId);
    if (fromIndex !== -1 && toIndex !== -1) {
      handleReorderScenes(fromIndex, toIndex);
    }
    dragOverSceneId.current = null;
  }, [scenes, handleReorderScenes]);

  const handleDragStart = useCallback((e: React.DragEvent, sceneId: string) => {
    e.dataTransfer.setData("text/plain", sceneId);
  }, []);

  const approvedScenes = useMemo(() => scenes.filter((s) => s.approved), [scenes]);

  const frameAIButtonClass = showFrameAI ? "button button-subtle bg-[#065F46]/60" : "button button-subtle";
  const exportButtonDisabled = exporting || approvedScenes.length === 0;
  const exportButtonContent = exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />;
  const generatingContent = generationError ? `Generating storyboard… Error: ${generationError}` : "Generating storyboard…";
  const exportingContent = (
    <>
      <div className="flex-1 h-1.5 bg-[#0a0a0a] rounded-full overflow-hidden">
        <div className="h-full bg-[#065F46] transition-all duration-300" style={{ width: `${exportProgress}%` }} />
      </div>
      <span>{Math.round(exportProgress)}%</span>
    </>
  );

  const editorTabClass = activeTab === "editor"
    ? "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition bg-[#065F46]/60 text-[#E6D5A8]"
    : "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition text-gray-400 hover:text-white";
  const storyboardTabClass = activeTab === "storyboard"
    ? "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition bg-[#065F46]/60 text-[#E6D5A8]"
    : "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition text-gray-400 hover:text-white";
  const previewTabClass = activeTab === "preview"
    ? "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition bg-[#065F46]/60 text-[#E6D5A8]"
    : "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition text-gray-400 hover:text-white";
  const exportTabClass = activeTab === "export"
    ? "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition bg-[#065F46]/60 text-[#E6D5A8]"
    : "flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition text-gray-400 hover:text-white";

  const leftPanelClass = activeTab === "editor"
    ? "w-full md:w-1/2 flex flex-col transition-all duration-300 md:w-1/2"
    : "w-full md:w-1/2 flex flex-col transition-all duration-300";

  return (
    <div className="w-full h-full flex flex-col bg-[#0a0a0a] text-white">
      <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#0a0a0a] border-b border-[#1a1a1a]">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-[#E6D5A8]">
            <ArrowLeft size={17} /> Back
          </button>
          <h1 className="text-sm font-bold text-[#E6D5A8]">Generator 2D</h1>
          <span className="text-xs text-gray-400">Illustrated Explainer Workspace</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={frameAIButtonClass}
            onClick={() => setShowFrameAI(!showFrameAI)}
          >
            <Sparkles size={14} /> FrameAI
          </button>
          <button type="button" className="button button-gold" onClick={handleExport} disabled={exportButtonDisabled}>
            {exportButtonContent} Export MP4
          </button>
        </div>
      </div>

      {showFrameAI && (
        <div className="px-3 py-3 bg-[#0a0a0a] border-b border-[#1a1a1a]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-bold text-[#E6D5A8]">Generate Storyboard with FrameAI</h2>
            <button type="button" className="button button-subtle text-xs" onClick={() => setShowFrameAI(false)}>✕</button>
          </div>
          <div className="flex gap-2">
            <textarea
              className="flex-1 bg-[#1a1a1a] border border-[#333] rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-[#E6D5A8] resize-none"
              value={frameAIPrompt}
              onChange={(e) => setFrameAIPrompt(e.target.value)}
              placeholder="Describe your explainer video topic... (e.g., 'How photosynthesis works', 'Introduction to compound interest', 'The water cycle explained')"
              rows={2}
              disabled={frameAILoading}
            />
            <button
              type="button"
              className="button button-gold whitespace-nowrap"
              onClick={handleFrameAIGenerate}
              disabled={frameAILoading || !frameAIPrompt.trim()}
            >
              {frameAILoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Generate
            </button>
          </div>
          {frameAIError && (
            <p className="mt-2 text-xs text-red-400">{frameAIError}</p>
          )}
        </div>
      )}

      <div className="flex border-b border-[#1a1a1a] bg-[#0a0a0a]">
        <button
          type="button"
          className={storyboardTabClass}
          onClick={() => setActiveTab("storyboard")}
        >
          <GripVertical size={14} /> Storyboard ({scenes.length})
        </button>
        <button
          type="button"
          className={editorTabClass}
          onClick={() => setActiveTab("editor")}
          disabled={!editingScene}
        >
          <Edit size={14} /> Editor
        </button>
        <button
          type="button"
          className={previewTabClass}
          onClick={() => setActiveTab("preview")}
        >
          <Eye size={14} /> Preview
        </button>
        <button
          type="button"
          className={exportTabClass}
          onClick={() => setActiveTab("export")}
        >
          <Download size={14} /> Export
        </button>
      </div>

      {generating && (
        <div className="px-3 py-2 bg-[#065F46]/20 border-b border-[#065F46]/40 text-[#E6D5A8] text-xs">
          {generatingContent}
        </div>
      )}

      {exporting && (
        <div className="px-3 py-2 bg-[#065F46]/20 border-b border-[#065F46]/40 text-[#E6D5A8] text-xs flex items-center gap-2">
          {exportingContent}
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className={leftPanelClass}>
          {activeTab === "storyboard" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {scenes.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-4 text-center text-gray-400">
                  <Sparkles size={48} className="mb-4 text-gray-600" />
                  <h3 className="text-lg font-bold text-gray-300 mb-2">No scenes yet</h3>
                  <p className="text-sm mb-4">Click "FrameAI" to generate a storyboard from your topic, or add scenes manually.</p>
                  <button type="button" className="button button-gold" onClick={() => setShowFrameAI(true)}>
                    <Sparkles size={14} /> Generate with FrameAI
                  </button>
                </div>
              ) : (
                <div className="flex-1 overflow-auto p-3">
                  <div className="space-y-2">
                    {scenes.map((sceneItem) => (
                      <SceneListItem
                        key={sceneItem.id}
                        scene={sceneItem}
                        scenes={scenes}
                        isDragOver={dragOverSceneId.current === sceneItem.id}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onApprove={handleApproveScene}
                        onEdit={handleEditScene}
                        onPreview={handlePreviewScene}
                        onDuplicate={handleDuplicateScene}
                        onDelete={handleDeleteScene}
                        onSelect={() => setSelectedSceneId(sceneItem.id)}
                        isSelected={selectedSceneId === sceneItem.id}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "editor" && editingScene && (
            <GeneratorEditor
              initialScene={editingScene.scene}
              onSceneChange={handleSceneUpdated}
              onExport={() => {}}
            />
          )}

          {activeTab === "preview" && (
            <div className="flex-1 flex flex-col">
              <div className="p-3 border-b border-[#1a1a1a] bg-[#0a0a0a]">
                <h2 className="text-sm font-bold text-[#E6D5A8]">Full Storyboard Preview</h2>
              </div>
              <div className="flex-1 overflow-auto p-4">
                {scenes.length === 0 ? (
                  <div className="text-center text-gray-400 py-8">No scenes to preview</div>
                ) : (
                  <div className="space-y-4">
                    {scenes.map((sceneItem, index) => (
                      <div key={sceneItem.id} className="bg-[#1a1a1a] border border-[#333] rounded overflow-hidden">
                        <div className="p-3 border-b border-[#333] flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-400">#{index + 1}</span>
                            <span className="text-sm font-bold text-white">{sceneItem.scene.title}</span>
                            {sceneItem.approved && <Check className="text-[#065F46]" size={14} />}
                          </div>
                          <span className="text-xs text-gray-400">{sceneItem.scene.durationSeconds}s</span>
                        </div>
                        <div className="p-3" style={{ aspectRatio: "16/9" }}>
                          <ScenePreview scene={sceneItem.scene} frameIndex={0} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "export" && (
            <div className="flex-1 flex flex-col p-4">
              <h2 className="text-sm font-bold text-[#E6D5A8] mb-4">Export Settings</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-2">Scenes to Export ({approvedScenes.length} approved)</label>
                  <div className="space-y-2 max-h-48 overflow-auto">
                    {scenes.map((sceneItem) => (
                      <label key={sceneItem.id} className="flex items-center gap-2 bg-[#1a1a1a] border border-[#333] rounded p-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sceneItem.approved}
                          onChange={() => handleApproveScene(sceneItem.id)}
                          className="accent-[#065F46]"
                        />
                        <span className="flex-1 truncate">{sceneItem.scene.title}</span>
                        <span className="text-gray-400">{sceneItem.scene.durationSeconds}s</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-300 mb-2">Total Duration: {approvedScenes.reduce((sum, s) => sum + s.scene.durationSeconds, 0)}s</label>
                </div>
                <button
                  type="button"
                  className="button button-gold w-full"
                  onClick={handleExport}
                  disabled={exporting || approvedScenes.length === 0}
                >
                  {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  {exporting ? `Exporting... ${Math.round(exportProgress)}%` : "Export Approved Scenes to MP4"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="w-full md:w-1/2 border-l border-[#1a1a1a] flex flex-col">
          {activeTab === "storyboard" && (
            <div className="flex-1 flex flex-col">
              <div className="p-3 border-b border-[#1a1a1a] bg-[#0a0a0a]">
                <h2 className="text-sm font-bold text-[#E6D5A8]">Scene Preview</h2>
              </div>
              <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
                {(() => {
                  if (!selectedSceneId) {
                    return (
                      <div className="text-center text-gray-400">
                        <p className="mb-2">Select a scene from the list to preview</p>
                      </div>
                    );
                  }
                  const sceneItem = scenes.find((s) => s.id === selectedSceneId);
                  if (!sceneItem) {
                    return (
                      <div className="text-center text-gray-400">
                        <p className="mb-2">Scene not found</p>
                      </div>
                    );
                  }
                  return (
                    <div>
                      <div className="mb-3">
                        <h3 className="text-sm font-bold text-white">{sceneItem.scene.title}</h3>
                        <p className="text-xs text-gray-400">{sceneItem.scene.durationSeconds}s • {sceneItem.scene.elements.length} elements</p>
                      </div>
                      <ScenePreview scene={sceneItem.scene} frameIndex={0} />
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === "editor" && editingScene && (
            <div className="flex-1 p-4 overflow-auto">
              <h2 className="text-sm font-bold text-[#E6D5A8] mb-4">Scene Details</h2>
              <div className="space-y-3 text-xs">
                <div className="bg-[#1a1a1a] border border-[#333] rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#E6D5A8]">Canvas</span>
                  </div>
                  <div className="text-gray-300 mt-1">
                    {editingScene.scene.canvas.width}×{editingScene.scene.canvas.height} • {editingScene.scene.canvas.aspectPreset}
                  </div>
                </div>
                <div className="bg-[#1a1a1a] border border-[#333] rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#E6D5A8]">Duration</span>
                  </div>
                  <div className="text-gray-300 mt-1">{editingScene.scene.durationSeconds}s @ {editingScene.scene.frameRate}fps</div>
                </div>
                <div className="bg-[#1a1a1a] border border-[#333] rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#E6D5A8]">Elements</span>
                  </div>
                  <div className="text-gray-300 mt-1">{editingScene.scene.elements.length} elements</div>
                </div>
                <div className="bg-[#1a1a1a] border border-[#333] rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#E6D5A8]">Layout</span>
                  </div>
                  <div className="text-gray-300 mt-1">{editingScene.scene.layout?.layoutId ?? "None"}</div>
                </div>
                <div className="bg-[#1a1a1a] border border-[#333] rounded p-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#E6D5A8]">Narration</span>
                  </div>
                  <div className="text-gray-300 mt-1">{editingScene.narrationText ? "Available" : "Not set"}</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "preview" && (
            <div className="flex-1 flex flex-col">
              <div className="p-3 border-b border-[#1a1a1a] bg-[#0a0a0a]">
                <h2 className="text-sm font-bold text-[#E6D5A8]">Animation Preview</h2>
              </div>
              <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
                {scenes.length === 0 ? (
                  <div className="text-center text-gray-400">No scenes to preview</div>
                ) : (
                  <ScenePreviewPlayer scene={previewScene || scenes[0]?.scene} />
                )}
              </div>
            </div>
          )}

          {activeTab === "export" && (
            <div className="flex-1 flex items-center justify-center p-4">
              <div className="text-center text-gray-400">
                <Download size={48} className="mx-auto mb-4 text-gray-600" />
                <p className="mb-2">Configure export settings and click Export to generate MP4</p>
                <p className="text-xs">Approved scenes: {approvedScenes.length} / {scenes.length}</p>
                <p className="text-xs mt-1">Total duration: {approvedScenes.reduce((sum, s) => sum + s.scene.durationSeconds, 0)}s</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SceneListItemProps {
  scene: StoryboardScene;
  scenes: StoryboardScene[];
  isDragOver: boolean;
  onDragStart: (e: React.DragEvent, sceneId: string) => void;
  onDragOver: (e: React.DragEvent, sceneId: string) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent, sceneId: string) => void;
  onApprove: (sceneId: string) => void;
  onEdit: (scene: StoryboardScene) => void;
  onPreview: (scene: SceneJSON) => void;
  onDuplicate: (sceneId: string) => void;
  onDelete: (sceneId: string) => void;
  onSelect: () => void;
  isSelected: boolean;
}

function SceneListItem({
  scene,
  scenes,
  isDragOver,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onApprove,
  onEdit,
  onPreview,
  onDuplicate,
  onDelete,
  onSelect,
  isSelected,
}: SceneListItemProps) {
  const sceneIndex = scenes.findIndex((s) => s.id === scene.id);
  const dragOverClass = isDragOver ? "border-[#065F46] bg-[#065F46]/10" : "";
  const selectedClass = isSelected ? "ring-2 ring-[#065F46]" : "";
  const itemClass = `group flex items-center gap-3 bg-[#1a1a1a] border border-[#333] rounded p-2 transition ${dragOverClass} ${selectedClass}`.trim();
  const approveButtonClass = "flex size-7 items-center justify-center rounded border border-[#333] text-gray-400 hover:border-[#065F46] hover:bg-[#065F46]/10 hover:text-[#065F46] transition";

  return (
    <div
      className={itemClass}
      draggable
      onDragStart={(e) => onDragStart(e, scene.id)}
      onDragOver={(e) => onDragOver(e, scene.id)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, scene.id)}
      onClick={onSelect}
    >
      <button
        type="button"
        className={approveButtonClass}
        onClick={(e) => { e.stopPropagation(); onApprove(scene.id); }}
        aria-label={scene.approved ? "Unapprove" : "Approve"}
      >
        {scene.approved ? <Check size={14} /> : <X size={14} />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-400">#{sceneIndex + 1}</span>
          <span className="truncate text-sm font-medium text-white">{scene.scene.title}</span>
          <span className="text-xs text-gray-400">{scene.scene.durationSeconds}s</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span>{scene.scene.elements.length} elements</span>
          <span>•</span>
          <span>{scene.scene.layout?.layoutId ?? "No layout"}</span>
        </div>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="p-1.5 rounded hover:bg-[#333] transition"
          onClick={(e) => { e.stopPropagation(); onPreview(scene.scene); }}
          aria-label="Preview"
        >
          <Eye size={14} />
        </button>
        <button
          type="button"
          className="p-1.5 rounded hover:bg-[#333] transition"
          onClick={(e) => { e.stopPropagation(); onEdit(scene); }}
          aria-label="Edit"
        >
          <Edit size={14} />
        </button>
        <button
          type="button"
          className="p-1.5 rounded hover:bg-[#333] transition"
          onClick={(e) => { e.stopPropagation(); onDuplicate(scene.id); }}
          aria-label="Duplicate"
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          className="p-1.5 rounded hover:bg-[#333] hover:text-red-400 transition"
          onClick={(e) => { e.stopPropagation(); onDelete(scene.id); }}
          aria-label="Delete"
        >
          <Trash2 size={14} />
        </button>
        <button
          type="button"
          className="p-1.5 rounded hover:bg-[#333] transition text-gray-400"
          aria-label="Drag to reorder"
        >
          <GripVertical size={14} />
        </button>
      </div>
    </div>
  );
}