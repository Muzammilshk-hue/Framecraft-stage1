/**
 * Generator Editor - Scene element editing with live preview.
 * Allows editing stickman poses, props, transforms, layouts, and narration.
 */

import { useState, useCallback, useEffect } from "react";
import { Plus, Trash2, GripVertical, Download, Sparkles, Loader2 } from "lucide-react";
import { ScenePreview } from "../scene-preview/ScenePreview";
import type { SceneJSON, SceneElement, Transform2D } from "../../contracts/scene-schema";
import { WHITELISTED_POSE_IDS, WHITELISTED_PROP_IDS } from "../../contracts/scene-validation.zod";
import { WHITELISTED_ILLUSTRATION_POSE_IDS, WHITELISTED_ILLUSTRATION_PROP_IDS } from "../../contracts/illustration-assets";
import type { PoseId } from "../../scene/poses/stickman-poses";
import type { PropId } from "../../scene/props/reusable-props";
import type { IllustrationPoseId, IllustrationPropId } from "../../contracts/illustration-assets";

interface GeneratorEditorProps {
  initialScene: SceneJSON;
  onSceneChange: (scene: SceneJSON) => void;
  onExport: () => void;
}

const POSE_OPTIONS = WHITELISTED_POSE_IDS.filter((id: string) => id.startsWith("pose.stickman."));
const ILLUSTRATION_POSE_OPTIONS = WHITELISTED_ILLUSTRATION_POSE_IDS;
const PROP_OPTIONS = WHITELISTED_PROP_IDS;
const ILLUSTRATION_PROP_OPTIONS = WHITELISTED_ILLUSTRATION_PROP_IDS;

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

type ElementKind = SceneElement["kind"];

interface BaseElementData {
  kind: ElementKind;
  transform: Transform2D;
  layerId: string;
  zIndex: number;
}

interface StickmanData extends BaseElementData {
  kind: "stickman";
  rigId: "rig.stickman.default";
  poseId: string;
}

interface PropData extends BaseElementData {
  kind: "prop";
  propId: string;
}

interface IllustrationData extends BaseElementData {
  kind: "illustration";
  rigId: "rig.illustration.default";
  poseId: string;
}

interface IllustrationPropData extends BaseElementData {
  kind: "illustrationProp";
  propId: string;
}

type NewElementData = StickmanData | PropData | IllustrationData | IllustrationPropData;

function createStickmanElement(data: StickmanData): SceneElement {
  return { ...data, id: `el-${Date.now()}`, poseId: data.poseId as PoseId };
}

function createPropElement(data: PropData): SceneElement {
  return { ...data, id: `el-${Date.now()}`, propId: data.propId as PropId };
}

function createIllustrationElement(data: IllustrationData): SceneElement {
  return { ...data, id: `el-${Date.now()}`, poseId: data.poseId as IllustrationPoseId };
}

function createIllustrationPropElement(data: IllustrationPropData): SceneElement {
  return { ...data, id: `el-${Date.now()}`, propId: data.propId as IllustrationPropId };
}

export function GeneratorEditor({ initialScene, onSceneChange, onExport }: GeneratorEditorProps) {
  const [scene, setScene] = useState<SceneJSON>(initialScene);
  const [selectedElementIndex, setSelectedElementIndex] = useState<number | null>(null);
  const [showAddElement, setShowAddElement] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showFrameAI, setShowFrameAI] = useState(false);
  const [frameAIPrompt, setFrameAIPrompt] = useState("");
  const [frameAILoading, setFrameAILoading] = useState(false);
  const [frameAIError, setFrameAIError] = useState<string | null>(null);

  const frameCount = scene.durationSeconds * scene.frameRate;
  const maxFrame = Math.max(0, frameCount - 1);

  useEffect(() => {
    onSceneChange(scene);
  }, [scene, onSceneChange]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setFrameIndex((prev: number) => (prev >= maxFrame ? 0 : prev + 1));
    }, 1000 / scene.frameRate);
    return () => clearInterval(interval);
  }, [isPlaying, scene.frameRate, maxFrame]);

  const updateScene = useCallback((updater: (s: SceneJSON) => SceneJSON) => {
    setScene((prev: SceneJSON) => updater(prev));
  }, []);

  const addElement = useCallback((elementData: NewElementData) => {
    let newElement: SceneElement;
    switch (elementData.kind) {
      case "stickman":
        newElement = createStickmanElement(elementData);
        break;
      case "prop":
        newElement = createPropElement(elementData);
        break;
      case "illustration":
        newElement = createIllustrationElement(elementData);
        break;
      case "illustrationProp":
        newElement = createIllustrationPropElement(elementData);
        break;
      default:
        return;
    }
    updateScene((s: SceneJSON) => ({
      ...s,
      elements: [...s.elements, newElement],
    }));
    setShowAddElement(false);
  }, [updateScene]);

  const removeElement = useCallback((index: number) => {
    updateScene((s: SceneJSON) => ({
      ...s,
      elements: s.elements.filter((_: SceneElement, i: number) => i !== index),
    }));
    if (selectedElementIndex === index) setSelectedElementIndex(null);
    else if (selectedElementIndex !== null && selectedElementIndex > index) {
      setSelectedElementIndex(selectedElementIndex - 1);
    }
  }, [updateScene, selectedElementIndex]);

  const updateElement = useCallback((index: number, updates: Partial<SceneElement>) => {
    updateScene((s: SceneJSON) => ({
      ...s,
      elements: s.elements.map((el: SceneElement, i: number) => (i === index ? { ...el, ...updates } as SceneElement : el)),
    }));
  }, [updateScene]);

  const reorderElements = useCallback((fromIndex: number, toIndex: number) => {
    updateScene((s: SceneJSON) => {
      const newElements = [...s.elements];
      const [moved] = newElements.splice(fromIndex, 1);
      newElements.splice(toIndex, 0, moved);
      return { ...s, elements: newElements };
    });
  }, [updateScene]);

  const handleFrameAIGenerate = useCallback(async () => {
    if (!frameAIPrompt.trim() || frameAILoading) return;
    setFrameAILoading(true);
    setFrameAIError(null);
    try {
      const response = await fetch("/api/frameai-explainer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: frameAIPrompt, mode: "generator-2d-scene" }),
      });
      const data = await parseExplainerResponse(response);
      const payload = data as { error?: string; scene?: SceneJSON } | null;
      if (!response.ok) throw new Error(payload?.error || "Failed to generate scene.");
      if (!payload || !payload.scene) throw new Error(payload?.error || "No scene generated.");
      setScene(payload.scene);
      setShowFrameAI(false);
      setFrameAIPrompt("");
    } catch (error) {
      setFrameAIError(error instanceof Error ? error.message : "Failed to generate scene.");
    } finally {
      setFrameAILoading(false);
    }
  }, [frameAIPrompt, frameAILoading]);

  const element = selectedElementIndex !== null ? scene.elements[selectedElementIndex] : null;

  const frameAIButtonClass = showFrameAI ? "button button-subtle bg-[#065F46]/60" : "button button-subtle";

  return (
    <div className="w-full h-full flex flex-col bg-[#0a0a0a] text-white">
      <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[#0a0a0a] border-b border-[#1a1a1a]">
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-bold text-[#E6D5A8]">Scene Editor</h1>
          <span className="text-xs text-gray-400">{scene.title}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={frameAIButtonClass}
            onClick={() => setShowFrameAI(!showFrameAI)}
          >
            <Sparkles size={14} /> FrameAI
          </button>
          <button type="button" className="button button-gold" onClick={onExport}>
            <Download size={14} /> Export
          </button>
        </div>
      </div>

      {showFrameAI && (
        <div className="px-3 py-3 bg-[#0a0a0a] border-b border-[#1a1a1a]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-bold text-[#E6D5A8]">Generate Scene with FrameAI</h2>
            <button type="button" className="button button-subtle text-xs" onClick={() => setShowFrameAI(false)}>✕</button>
          </div>
          <div className="flex gap-2">
            <textarea
              className="flex-1 bg-[#1a1a1a] border border-[#333] rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-[#E6D5A8] resize-none"
              value={frameAIPrompt}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFrameAIPrompt(e.target.value)}
              placeholder="Describe this scene... (e.g., 'Stickman pointing at a lightbulb with text: Idea')"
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
          {frameAIError && <p className="mt-2 text-xs text-red-400">{frameAIError}</p>}
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <div className="w-full md:w-2/3 flex flex-col">
          <div className="p-3 border-b border-[#1a1a1a] bg-[#0a0a0a] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#E6D5A8]">Live Preview</h2>
            <div className="flex items-center gap-2">
              <button type="button" className="button button-subtle text-xs" onClick={() => setFrameIndex(0)}>⏮</button>
              <button type="button" className="button button-subtle text-xs" onClick={() => setIsPlaying(!isPlaying)}>
                {isPlaying ? "⏸" : "▶"}
              </button>
              <button type="button" className="button button-subtle text-xs" onClick={() => setFrameIndex((p: number) => Math.min(p + 1, maxFrame))}>⏭</button>
              <span className="text-xs text-gray-400">{frameIndex + 1} / {frameCount}</span>
              <input
                type="range"
                min={0}
                max={maxFrame}
                value={frameIndex}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFrameIndex(Number(e.target.value))}
                className="w-32 accent-[#065F46]"
              />
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center p-4" style={{ aspectRatio: "16/9" }}>
            <ScenePreview scene={scene} frameIndex={frameIndex} />
          </div>
        </div>

        <div className="w-full md:w-1/3 border-l border-[#1a1a1a] flex flex-col overflow-auto">
          <div className="p-3 border-b border-[#1a1a1a] bg-[#0a0a0a] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#E6D5A8]">Elements ({scene.elements.length})</h2>
            <button type="button" className="button button-gold text-xs" onClick={() => setShowAddElement(true)}>
              <Plus size={12} /> Add
            </button>
          </div>

          {showAddElement && (
            <AddElementDialog onClose={() => setShowAddElement(false)} onAdd={addElement} currentScene={scene} />
          )}

          <div className="flex-1 overflow-auto p-3">
            {scene.elements.length === 0 ? (
              <div className="text-center text-gray-400 py-8">No elements. Click Add to create one.</div>
            ) : (
              <div className="space-y-2">
                {scene.elements.map((el: SceneElement, index: number) => (
                  <ElementItem
                    key={index}
                    element={el}
                    index={index}
                    isSelected={selectedElementIndex === index}
                    onSelect={() => setSelectedElementIndex(index)}
                    onDelete={() => removeElement(index)}
                    onReorder={reorderElements}
                  />
                ))}
              </div>
            )}
          </div>

          {element && (
            <ElementProperties
              element={element}
              index={selectedElementIndex!}
              onUpdate={(updates: Partial<SceneElement>) => updateElement(selectedElementIndex!, updates)}
            />
          )}
        </div>
      </div>

      <div className="p-3 border-t border-[#1a1a1a] bg-[#0a0a0a] flex items-center justify-between">
        <div className="text-xs text-gray-400">
          Canvas: {scene.canvas.width}×{scene.canvas.height} • {scene.durationSeconds}s @ {scene.frameRate}fps
        </div>
        <div className="flex gap-2">
          <select
            value={scene.canvas.aspectPreset}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => updateScene((s: SceneJSON) => ({ ...s, canvas: { ...s.canvas, aspectPreset: e.target.value as "9:16" | "16:9" | "1:1" | "4:5" | "3:4" | "custom" } }))}
            className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-xs text-white"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
            <option value="3:4">3:4</option>
          </select>
          <input
            type="number"
            value={scene.durationSeconds}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateScene((s: SceneJSON) => ({ ...s, durationSeconds: Number(e.target.value) }))}
            min={1}
            max={60}
            className="w-16 bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-xs text-white"
          />
          <span className="text-xs text-gray-400">s</span>
        </div>
      </div>
    </div>
  );
}

interface AddElementDialogProps {
  onClose: () => void;
  onAdd: (el: NewElementData) => void;
  currentScene: SceneJSON;
}

function AddElementDialog({ onClose, onAdd, currentScene }: AddElementDialogProps) {
  const [kind, setKind] = useState<ElementKind>("stickman");
  const [poseId, setPoseId] = useState("pose.stickman.idle");
  const [propId, setPropId] = useState("coin");

  const updatePoseProp = useCallback(() => {
    if (kind === "stickman") setPoseId("pose.stickman.idle");
    else if (kind === "prop") setPropId("coin");
    else if (kind === "illustration") setPoseId("illustration.idle");
    else setPropId("illustration.coin");
  }, [kind]);

  useEffect(() => {
    updatePoseProp();
  }, [kind, updatePoseProp]);

  const kindButtonClass = (k: string) => `flex-1 text-xs py-1 rounded ${kind === k ? "bg-[#065F46] text-[#E6D5A8]" : "bg-[#333] text-gray-300"}`;

  const handleAdd = useCallback(() => {
    const baseTransform = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 };
    let elementData: NewElementData;
    if (kind === "stickman") {
      elementData = { kind, rigId: "rig.stickman.default", poseId, transform: baseTransform, layerId: "layer-1", zIndex: currentScene.elements.length };
    } else if (kind === "prop") {
      elementData = { kind, propId, transform: baseTransform, layerId: "layer-1", zIndex: currentScene.elements.length };
    } else if (kind === "illustration") {
      elementData = { kind, rigId: "rig.illustration.default", poseId, transform: baseTransform, layerId: "layer-1", zIndex: currentScene.elements.length };
    } else {
      elementData = { kind, propId, transform: baseTransform, layerId: "layer-1", zIndex: currentScene.elements.length };
    }
    onAdd(elementData);
  }, [kind, poseId, propId, onAdd, currentScene.elements.length]);

  return (
    <div className="p-3 border-b border-[#1a1a1a] bg-[#1a1a1a] space-y-2">
      <div className="flex gap-2">
        {["stickman", "prop", "illustration", "illustrationProp"].map((k: string) => (
          <button
            key={k}
            type="button"
            className={kindButtonClass(k)}
            onClick={() => setKind(k as ElementKind)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <select
          value={kind === "stickman" ? poseId : kind === "prop" ? propId : kind === "illustration" ? poseId : propId}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
            if (kind === "stickman" || kind === "illustration") setPoseId(e.target.value);
            else setPropId(e.target.value);
          }}
          className="flex-1 bg-[#333] border border-[#555] rounded px-2 py-1 text-xs text-white"
        >
          {kind === "stickman" && POSE_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("pose.stickman.", "")}</option>)}
          {kind === "prop" && PROP_OPTIONS.map((p: string) => <option key={p} value={p}>{p}</option>)}
          {kind === "illustration" && ILLUSTRATION_POSE_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("illustration.", "")}</option>)}
          {kind === "illustrationProp" && ILLUSTRATION_PROP_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("illustration.", "")}</option>)}
        </select>
        <button type="button" className="button button-gold text-xs" onClick={handleAdd}>
          Add
        </button>
        <button type="button" className="button button-subtle text-xs" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

interface ElementItemProps {
  element: SceneElement;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onReorder: (from: number, to: number) => void;
}

function ElementItem({
  element,
  index,
  isSelected,
  onSelect,
  onDelete,
  onReorder,
}: ElementItemProps) {
  const [dragging, setDragging] = useState(false);
  const dragOverClass = dragging ? "opacity-50" : "";
  const selectedClass = isSelected ? "ring-2 ring-[#065F46]" : "";
  const itemClass = `group flex items-center gap-2 bg-[#1a1a1a] border border-[#333] rounded p-2 transition ${dragOverClass} ${selectedClass}`.trim();

  return (
    <div
      className={itemClass}
      draggable
      onDragStart={(e: React.DragEvent) => { setDragging(true); e.dataTransfer.setData("text/plain", index.toString()); }}
      onDragEnd={() => setDragging(false)}
      onDragOver={(e: React.DragEvent) => { e.preventDefault(); }}
      onDrop={(e: React.DragEvent) => {
        e.preventDefault();
        const from = Number(e.dataTransfer.getData("text/plain"));
        const to = index;
        if (from !== to) onReorder(from, to);
      }}
      onClick={onSelect}
    >
      <GripVertical size={14} className="text-gray-500 cursor-grab" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-gray-400">#{index + 1}</span>
          <span className="truncate text-sm font-medium text-white capitalize">{element.kind}</span>
          {element.kind === "stickman" && "poseId" in element && <span className="text-xs text-gray-400">{element.poseId.replace("pose.stickman.", "")}</span>}
          {element.kind === "prop" && "propId" in element && <span className="text-xs text-gray-400">{element.propId}</span>}
          {element.kind === "illustration" && "poseId" in element && <span className="text-xs text-gray-400">{element.poseId.replace("illustration.", "")}</span>}
          {element.kind === "illustrationProp" && "propId" in element && <span className="text-xs text-gray-400">{element.propId.replace("illustration.", "")}</span>}
        </div>
        <div className="text-xs text-gray-500">({element.transform.x}, {element.transform.y}) scale {element.transform.scaleX}</div>
      </div>
      <button type="button" className="p-1.5 rounded hover:bg-[#333] hover:text-red-400 transition" onClick={(e: React.MouseEvent) => { e.stopPropagation(); onDelete(); }}><Trash2 size={12} /></button>
    </div>
  );
}

interface ElementPropertiesProps {
  element: SceneElement;
  index: number;
  onUpdate: (updates: Partial<SceneElement>) => void;
}

function ElementProperties({ element, onUpdate }: ElementPropertiesProps) {
  return (
    <div className="border-t border-[#1a1a1a] bg-[#0a0a0a] p-3 space-y-3">
      <h3 className="text-xs font-bold text-[#E6D5A8]">Element Properties</h3>
      <div className="space-y-2 text-xs">
        <div>
          <label className="block text-gray-400 mb-1">Transform</label>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" value={element.transform.x} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, x: Number(e.target.value) } })} placeholder="X" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
            <input type="number" value={element.transform.y} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, y: Number(e.target.value) } })} placeholder="Y" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
            <input type="number" step="0.1" value={element.transform.scaleX} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, scaleX: Number(e.target.value) } })} placeholder="Scale X" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
            <input type="number" step="0.1" value={element.transform.scaleY} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, scaleY: Number(e.target.value) } })} placeholder="Scale Y" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
            <input type="number" value={element.transform.rotationDegrees} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, rotationDegrees: Number(e.target.value) } })} placeholder="Rotation" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
            <input type="number" step="0.1" min={0} max={1} value={element.transform.opacity} onChange={(e: React.ChangeEvent<HTMLInputElement>) => onUpdate({ transform: { ...element.transform, opacity: Number(e.target.value) } })} placeholder="Opacity" className="bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs" />
          </div>
        </div>
        {element.kind === "stickman" && "poseId" in element && (
          <div>
            <label className="block text-gray-400 mb-1">Pose</label>
            <select
              value={element.poseId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ poseId: e.target.value as PoseId })}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs"
            >
              {POSE_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("pose.stickman.", "")}</option>)}
            </select>
          </div>
        )}
        {element.kind === "illustration" && "poseId" in element && (
          <div>
            <label className="block text-gray-400 mb-1">Pose</label>
            <select
              value={element.poseId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ poseId: e.target.value as IllustrationPoseId })}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs"
            >
              {ILLUSTRATION_POSE_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("illustration.", "")}</option>)}
            </select>
          </div>
        )}
        {element.kind === "prop" && "propId" in element && (
          <div>
            <label className="block text-gray-400 mb-1">Prop</label>
            <select
              value={element.propId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ propId: e.target.value as PropId })}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs"
            >
              {PROP_OPTIONS.map((p: string) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        )}
        {element.kind === "illustrationProp" && "propId" in element && (
          <div>
            <label className="block text-gray-400 mb-1">Prop</label>
            <select
              value={element.propId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onUpdate({ propId: e.target.value as IllustrationPropId })}
              className="w-full bg-[#1a1a1a] border border-[#333] rounded px-2 py-1 text-white text-xs"
            >
              {ILLUSTRATION_PROP_OPTIONS.map((p: string) => <option key={p} value={p}>{p.replace("illustration.", "")}</option>)}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}