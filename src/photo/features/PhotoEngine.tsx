import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from "react";
import "../styles/photo-engine.css";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
} from "lucide-react";
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  PHOTO_ASPECT_PRESETS,
  photoAspectPreset,
  type PhotoAspectId,
  type PhotoProject,
} from "../contracts/photo-project";
import {
  addPhotoText,
  movePhotoLayer,
  removePhotoLayer,
  removePhotoText,
  renamePhotoProject,
  setPhotoBackground,
  updatePhotoLayer,
  updatePhotoLayerAdjustments,
  updatePhotoLayerTransform,
  updatePhotoText,
} from "../core/photo-project";
import { photoFilterCss } from "../render/photo-renderer";
import { usePhotoWorkspace } from "../app/use-photo-workspace";

const SWATCHES = ["#0B3B2E", "#065F46", "#F6F1E7", "#11100D", "#C5A46D", "#7F1D1D"];
const TABS = [
  { id: "frame", label: "Frame", icon: LayoutGrid },
  { id: "adjust", label: "Adjust", icon: SlidersHorizontal },
  { id: "text", label: "Text", icon: Type },
] as const;

type PhotoTab = typeof TABS[number]["id"];
type PhotoSelection = { kind: "layer"; id: string } | { kind: "text"; id: string } | null;
type PhotoWorkspace = ReturnType<typeof usePhotoWorkspace>;

function nowIso(): string {
  return new Date().toISOString();
}

function usePhotoAssetUrls(project: PhotoProject | null): Record<string, string> {
  const assets = project?.assets;
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!assets) {
      setUrls({});
      return undefined;
    }
    const next: Record<string, string> = {};
    for (const asset of assets) next[asset.id] = URL.createObjectURL(asset.blob);
    setUrls(next);
    return () => {
      for (const url of Object.values(next)) URL.revokeObjectURL(url);
    };
  }, [assets]);
  return urls;
}

function saveLabel(state: PhotoWorkspace["saveState"]): string {
  if (state === "pending") return "Unsaved changes";
  if (state === "saving") return "Saving…";
  if (state === "saved") return "Saved locally";
  if (state === "error") return "Save failed";
  return "Local project";
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="photo-range">
      <span><strong>{label}</strong><output>{display}</output></span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(Number(event.currentTarget.value))}
      />
    </label>
  );
}

function ProjectThumbnail({ project }: { project: PhotoProject }) {
  const asset = project.assets[0];
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!asset) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(asset.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [asset]);
  return (
    <div className="photo-project-thumb" style={{ background: project.canvas.background }}>
      {url ? <img src={url} alt="" /> : <ImageIcon size={22} />}
    </div>
  );
}

function PhotoGallery({
  workspace,
  onBack,
  onOpen,
}: {
  workspace: PhotoWorkspace;
  onBack: () => void;
  onOpen: () => void;
}) {
  const [aspectId, setAspectId] = useState<PhotoAspectId>("4:5");
  const [creating, setCreating] = useState(false);

  const create = async () => {
    setCreating(true);
    const project = await workspace.createProject("Untitled photo", aspectId);
    setCreating(false);
    if (project) onOpen();
  };

  return (
    <section className="photo-shell photo-gallery-shell">
      <header className="photo-topbar">
        <button type="button" className="photo-icon-button" onClick={onBack} aria-label="Back to FrameCraft">
          <ArrowLeft size={19} />
        </button>
        <div className="photo-brand">
          <span className="photo-brand-mark">F</span>
          <div><strong>FRAMECRAFT</strong><small>PHOTO ENGINE</small></div>
        </div>
        <span className="photo-engine-pill"><Sparkles size={12} /> Local</span>
      </header>

      <main className="photo-gallery">
        <section className="photo-gallery-hero">
          <p className="photo-eyebrow">Photo projects · separate local engine</p>
          <h1>Shape a still.<br /><em>Make it yours.</em></h1>
          <p>Import a photo, compose the frame, add a title and export a clean PNG. Images stay on this device.</p>
          <div className="photo-aspect-grid" role="group" aria-label="New project aspect ratio">
            {PHOTO_ASPECT_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset.id}
                className={aspectId === preset.id ? "is-selected" : ""}
                onClick={() => setAspectId(preset.id)}
              >
                <span>{preset.id}</span>
                <small>{preset.label}</small>
              </button>
            ))}
          </div>
          <button type="button" className="photo-button-gold" disabled={creating} onClick={() => void create()}>
            <Plus size={17} /> {creating ? "Creating…" : "New photo project"}
          </button>
        </section>

        <section className="photo-saved-section">
          <div className="photo-section-heading">
            <div><p className="photo-eyebrow">On this device</p><h2>Your photo projects</h2></div>
            <span>{workspace.projects.length}</span>
          </div>
          {workspace.isLoading ? (
            <p className="photo-empty-note">Opening local photo projects…</p>
          ) : workspace.projects.length === 0 ? (
            <div className="photo-empty-card">
              <Bookmark size={24} />
              <strong>No photo projects yet</strong>
              <p>Your first composition will appear here with its aspect ratio and latest edit.</p>
            </div>
          ) : (
            <div className="photo-project-grid">
              {workspace.projects.map((project) => (
                <article key={project.projectId} className="photo-project-card">
                  <button
                    type="button"
                    className="photo-project-open"
                    onClick={() => void workspace.openProject(project.projectId).then((opened) => opened && onOpen())}
                  >
                    <ProjectThumbnail project={project} />
                    <span>
                      <strong>{project.title}</strong>
                      <small>{photoAspectPreset(project.canvas.aspectId).label} · {project.layers.length} layer{project.layers.length === 1 ? "" : "s"}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="photo-icon-button danger"
                    aria-label={`Delete ${project.title}`}
                    onClick={() => {
                      if (window.confirm(`Delete “${project.title}” from this device?`)) void workspace.deleteProject(project.projectId);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
        {workspace.notice && <p className="photo-notice" role="status">{workspace.notice}</p>}
      </main>
    </section>
  );
}

function PhotoEditor({ workspace, onGallery }: { workspace: PhotoWorkspace; onGallery: () => void }) {
  const project = workspace.project;
  const assetUrls = usePhotoAssetUrls(project);
  const [tab, setTab] = useState<PhotoTab>("frame");
  const [selection, setSelection] = useState<PhotoSelection>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const projectId = project?.projectId;

  useEffect(() => {
    if (!projectId) return;
    const layers = workspace.project?.layers ?? [];
    const top = layers[layers.length - 1];
    setSelection(top ? { kind: "layer", id: top.id } : null);
    setTab("frame");
  }, [projectId]);

  if (!project) return null;

  const selectedLayer = selection?.kind === "layer"
    ? project.layers.find((layer) => layer.id === selection.id) ?? project.layers[project.layers.length - 1] ?? null
    : project.layers[project.layers.length - 1] ?? null;
  const selectedText = selection?.kind === "text"
    ? project.texts.find((text) => text.id === selection.id) ?? null
    : null;
  const selectedAsset = selectedLayer ? project.assets.find((asset) => asset.id === selectedLayer.assetId) ?? null : null;

  const importImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    const result = await workspace.importPhotos(files);
    if (result.lastLayerId) setSelection({ kind: "layer", id: result.lastLayerId });
  };

  const addText = () => {
    let textId = "";
    workspace.updateProject((current) => {
      const result = addPhotoText(current, "Your story", nowIso());
      textId = result.textId;
      return result.project;
    });
    if (textId) {
      setSelection({ kind: "text", id: textId });
      setTab("text");
    }
  };

  const exportPng = async () => {
    setIsExporting(true);
    try {
      const blob = await workspace.exportPng();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${project.title.replace(/[^\w-]+/g, "-").toLowerCase() || "framecraft-photo"}.png`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      workspace.setNotice("PNG exported from the current composition.");
    } catch (error) {
      workspace.setNotice(error instanceof Error ? error.message : "The PNG could not be exported.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleStagePointerDown = (event: React.PointerEvent) => {
    if (!selection) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ x: event.clientX, y: event.clientY });
    setDragOffset({
      x: selection.kind === "layer"
        ? selectedLayer?.transform.x ?? 0
        : selectedText?.x ?? 0.5,
      y: selection.kind === "layer"
        ? selectedLayer?.transform.y ?? 0
        : selectedText?.y ?? 0.5,
    });
    setIsDragging(true);
    setTab("frame");
  };

  const handleStagePointerMove = (event: React.PointerEvent) => {
    if (!isDragging || !dragStart || !dragOffset || !selection) return;
    event.stopPropagation();
    const dx = event.clientX - dragStart.x;
    const dy = event.clientY - dragStart.y;

    if (selection.kind === "layer" && selectedLayer) {
      const canvasWidth = project.canvas.width;
      const canvasHeight = project.canvas.height;
      const newX = clampPhotoNumber(dragOffset.x + (dx / (canvasWidth / 2)) * 100, -100, 100, dragOffset.x);
      const newY = clampPhotoNumber(dragOffset.y + (dy / (canvasHeight / 2)) * 100, -100, 100, dragOffset.y);
      workspace.updateProject((current) => updatePhotoLayerTransform(current, selectedLayer.id, { x: newX, y: newY }, nowIso()));
    } else if (selection.kind === "text" && selectedText) {
      const newX = clampPhotoNumber(dragOffset.x + dx / 100, 0, 1, dragOffset.x);
      const newY = clampPhotoNumber(dragOffset.y + dy / 100, 0, 1, dragOffset.y);
      workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { x: newX, y: newY }, nowIso()));
    }
  };

  const handleStagePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    setDragStart(null);
    setDragOffset(null);
  };

  const handleStagePointerLeave = () => {
    if (!isDragging) return;
    setIsDragging(false);
    setDragStart(null);
    setDragOffset(null);
  };

  const handleLayerPointerDown = (event: React.PointerEvent, layerId: string) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ x: event.clientX, y: event.clientY });
    const layer = project.layers.find((l) => l.id === layerId);
    setDragOffset({ x: layer.transform.x, y: layer.transform.y });
    setIsDragging(true);
    setSelection({ kind: "layer", id: layerId });
    setTab("frame");
  };

  const handleTextPointerDown = (event: React.PointerEvent, textId: string) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragStart({ x: event.clientX, y: event.clientY });
    const text = project.texts.find((t) => t.id === textId);
    setDragOffset({ x: text.x, y: text.y });
    setIsDragging(true);
    setSelection({ kind: "text", id: textId });
    setTab("text");
  };

  const clampPhotoNumber = (value: number, min: number, max: number, fallback: number): number => {
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  };

  return (
    <section className="photo-shell photo-editor-shell">
      <header className="photo-topbar photo-editor-topbar">
        <button type="button" className="photo-icon-button" onClick={() => void workspace.saveNow().then(onGallery)} aria-label="Back to photo projects">
          <ChevronLeft size={20} />
        </button>
        <div className="photo-title-block">
          <input
            value={project.title}
            aria-label="Photo project title"
            maxLength={80}
            onChange={(event) => workspace.updateProject((current) => renamePhotoProject(current, event.currentTarget.value, nowIso()))}
          />
          <span><i className={`photo-save-dot ${workspace.saveState}`} /> {saveLabel(workspace.saveState)}</span>
        </div>
        <div className="photo-topbar-actions">
          <button type="button" className="photo-icon-button" onClick={() => void workspace.saveNow()} aria-label="Save photo project"><Save size={17} /></button>
          <button type="button" className="photo-icon-button" onClick={() => inputRef.current?.click()} aria-label="Add photo"><Plus size={18} /></button>
          <button type="button" className="photo-button-gold compact" disabled={isExporting} onClick={() => void exportPng()}>
            <Download size={15} /> {isExporting ? "Building…" : "PNG"}
          </button>
        </div>
      </header>

      <input ref={inputRef} hidden type="file" accept="image/*" multiple onChange={(event) => void importImages(event)} />

      <main className="photo-workspace">
        <section className="photo-canvas-area">
          <div className="photo-canvas-toolbar">
            <span><Layers size={14} /> {project.canvas.width} × {project.canvas.height}</span>
            <span>{photoAspectPreset(project.canvas.aspectId).label}</span>
          </div>
          <div
            className="photo-stage"
            style={{
              aspectRatio: `${project.canvas.width} / ${project.canvas.height}`,
              background: project.canvas.background,
              "--photo-ratio": String(project.canvas.width / project.canvas.height),
            } as CSSProperties}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerLeave={handleStagePointerLeave}
          >
            {project.layers.map((layer) => {
              const url = assetUrls[layer.assetId];
              if (!url) return null;
              return (
                <img
                  key={layer.id}
                  src={url}
                  alt=""
                  draggable={false}
                  className={`photo-stage-image${selectedLayer?.id === layer.id ? " is-selected" : ""} ${isDragging && selection?.kind === "layer" && selection.id === layer.id ? " is-dragging" : ""}`}
                  style={{
                    opacity: layer.opacity,
                    filter: photoFilterCss(layer.adjustments),
                    transform: `translate(${layer.transform.x / 2}%, ${layer.transform.y / 2}%) scale(${layer.transform.scale}) rotate(${layer.transform.rotation}deg)`,
                  }}
                  onPointerDown={(event) => handleLayerPointerDown(event, layer.id)}
                />
              );
            })}
            {project.texts.map((text) => (
              <button
                type="button"
                key={text.id}
                className={`photo-stage-text${selectedText?.id === text.id ? " is-selected" : ""} ${isDragging && selection?.kind === "text" && selection.id === text.id ? " is-dragging" : ""}`}
                style={{
                  left: `${text.x * 100}%`,
                  top: `${text.y * 100}%`,
                  color: text.color,
                  opacity: text.opacity,
                  fontFamily: `${text.fontFamily}, sans-serif`,
                  fontWeight: text.fontWeight,
                  fontSize: `${text.size * 100}cqh`,
                  textAlign: text.align,
                  transform: text.align === "left"
                    ? "translate(0, -50%)"
                    : text.align === "right"
                      ? "translate(-100%, -50%)"
                      : "translate(-50%, -50%)",
                }}
                onPointerDown={(event) => handleTextPointerDown(event, text.id)}
              >
                {text.text}
              </button>
            ))}
            {project.layers.length === 0 && (
              <button type="button" className="photo-stage-empty" onClick={() => inputRef.current?.click()}>
                <ImageIcon size={28} />
                <strong>Add your first photo</strong>
                <span>JPG, PNG, WebP and images your browser can decode.</span>
              </button>
            )}
          </div>

          <div className="photo-layer-strip" aria-label="Photo layers">
            <button type="button" className="photo-layer-add" onClick={() => inputRef.current?.click()}>
              <Plus size={18} /><span>Add</span>
            </button>
            {[...project.layers].reverse().map((layer) => {
              const asset = project.assets.find((candidate) => candidate.id === layer.assetId);
              const url = assetUrls[layer.assetId];
              return (
                <button
                  type="button"
                  key={layer.id}
                  className={`photo-layer-thumb${selectedLayer?.id === layer.id ? " is-selected" : ""}`}
                  onClick={() => { setSelection({ kind: "layer", id: layer.id }); setTab("frame"); }}
                  aria-label={asset?.name ?? "Photo layer"}
                >
                  {url ? <img src={url} alt="" /> : <ImageIcon size={18} />}
                  <span>{asset?.name ?? "Photo"}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="photo-control-panel">
          <div className="photo-tabs" role="tablist" aria-label="Photo tools">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                role="tab"
                aria-selected={tab === id}
                key={id}
                className={tab === id ? "is-selected" : ""}
                onClick={() => setTab(id)}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          <div className="photo-tab-body">
            {tab === "frame" && (
              <div className="photo-control-grid">
                <div className="photo-control-group">
                  <p className="photo-control-label">Canvas</p>
                  <div className="photo-chip-row">
                    {PHOTO_ASPECT_PRESETS.map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        className={project.canvas.aspectId === preset.id ? "is-selected" : ""}
                        onClick={() => workspace.changeAspect(preset.id)}
                      >
                        {preset.id}
                      </button>
                    ))}
                  </div>
                  <div className="photo-swatch-row">
                    {SWATCHES.map((color) => (
                      <button
                        type="button"
                        key={color}
                        aria-label={`Background ${color}`}
                        aria-pressed={project.canvas.background === color}
                        style={{ background: color }}
                        onClick={() => workspace.updateProject((current) => setPhotoBackground(current, color, nowIso()))}
                      />
                    ))}
                    <label className="photo-color-input" title="Custom background">
                      <input
                        type="color"
                        value={project.canvas.background}
                        onChange={(event) => workspace.updateProject((current) => setPhotoBackground(current, event.currentTarget.value, nowIso()))}
                      />
                      <Plus size={13} />
                    </label>
                  </div>
                </div>

                {selectedLayer && selectedAsset ? (
                  <div className="photo-control-group">
                    <div className="photo-control-title">
                      <p className="photo-control-label">Layer · {selectedAsset.name}</p>
                      <div className="photo-mini-actions">
                        <button type="button" onClick={() => workspace.updateProject((current) => movePhotoLayer(current, selectedLayer.id, 1, nowIso()))} aria-label="Move layer forward">↑</button>
                        <button type="button" onClick={() => workspace.updateProject((current) => movePhotoLayer(current, selectedLayer.id, -1, nowIso()))} aria-label="Move layer backward">↓</button>
                        <button
                          type="button"
                          className="danger"
                          aria-label="Remove layer"
                          onClick={() => {
                            workspace.updateProject((current) => removePhotoLayer(current, selectedLayer.id, nowIso()));
                            setSelection(null);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <RangeControl label="Zoom" value={selectedLayer.transform.scale} min={0.3} max={2.5} step={0.01} display={`${Math.round(selectedLayer.transform.scale * 100)}%`} onChange={(scale) => workspace.updateProject((current) => updatePhotoLayerTransform(current, selectedLayer.id, { scale }, nowIso()))} />
                    <RangeControl label="Horizontal" value={selectedLayer.transform.x} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.transform.x)}`} onChange={(x) => workspace.updateProject((current) => updatePhotoLayerTransform(current, selectedLayer.id, { x }, nowIso()))} />
                    <RangeControl label="Vertical" value={selectedLayer.transform.y} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.transform.y)}`} onChange={(y) => workspace.updateProject((current) => updatePhotoLayerTransform(current, selectedLayer.id, { y }, nowIso()))} />
                    <RangeControl label="Rotate" value={selectedLayer.transform.rotation} min={-180} max={180} step={1} display={`${Math.round(selectedLayer.transform.rotation)}°`} onChange={(rotation) => workspace.updateProject((current) => updatePhotoLayerTransform(current, selectedLayer.id, { rotation }, nowIso()))} />
                    <RangeControl label="Opacity" value={selectedLayer.opacity} min={0.05} max={1} step={0.01} display={`${Math.round(selectedLayer.opacity * 100)}%`} onChange={(opacity) => workspace.updateProject((current) => updatePhotoLayer(current, selectedLayer.id, { opacity }, nowIso()))} />
                  </div>
                ) : (
                  <p className="photo-control-hint">Add a photo to unlock layer framing controls.</p>
                )}
              </div>
            )}

            {tab === "adjust" && (
              <div className="photo-control-grid">
                {selectedLayer ? (
                  <div className="photo-control-group">
                    <div className="photo-control-title">
                      <p className="photo-control-label">Color grade</p>
                      <button type="button" className="photo-text-action" onClick={() => workspace.updateProject((current) => updatePhotoLayerAdjustments(current, selectedLayer.id, DEFAULT_PHOTO_ADJUSTMENTS, nowIso()))}>
                        <RotateCcw size={13} /> Reset
                      </button>
                    </div>
                    <RangeControl label="Brightness" value={selectedLayer.adjustments.brightness} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.adjustments.brightness)}`} onChange={(brightness) => workspace.updateProject((current) => updatePhotoLayerAdjustments(current, selectedLayer.id, { brightness }, nowIso()))} />
                    <RangeControl label="Contrast" value={selectedLayer.adjustments.contrast} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.adjustments.contrast)}`} onChange={(contrast) => workspace.updateProject((current) => updatePhotoLayerAdjustments(current, selectedLayer.id, { contrast }, nowIso()))} />
                    <RangeControl label="Saturation" value={selectedLayer.adjustments.saturation} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.adjustments.saturation)}`} onChange={(saturation) => workspace.updateProject((current) => updatePhotoLayerAdjustments(current, selectedLayer.id, { saturation }, nowIso()))} />
                    <RangeControl label="Warmth" value={selectedLayer.adjustments.warmth} min={-100} max={100} step={1} display={`${Math.round(selectedLayer.adjustments.warmth)}`} onChange={(warmth) => workspace.updateProject((current) => updatePhotoLayerAdjustments(current, selectedLayer.id, { warmth }, nowIso()))} />
                  </div>
                ) : <p className="photo-control-hint">Select a photo layer to adjust its color.</p>}
              </div>
            )}

            {tab === "text" && (
              <div className="photo-control-grid">
                <div className="photo-control-group">
                  <div className="photo-control-title">
                    <p className="photo-control-label">Text layers</p>
                    <button type="button" className="photo-text-action" onClick={addText}><Plus size={13} /> Add text</button>
                  </div>
                  {project.texts.length === 0 ? <p className="photo-control-hint">Add a title or caption above the photo.</p> : (
                    <div className="photo-text-list">
                      {project.texts.map((text) => (
                        <button type="button" key={text.id} className={selectedText?.id === text.id ? "is-selected" : ""} onClick={() => setSelection({ kind: "text", id: text.id })}>
                          <Type size={13} /> <span>{text.text || "Untitled text"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {selectedText && (
                  <div className="photo-control-group">
                    <div className="photo-control-title">
                      <p className="photo-control-label">Selected text</p>
                      <button
                        type="button"
                        className="photo-text-action danger"
                        onClick={() => {
                          workspace.updateProject((current) => removePhotoText(current, selectedText.id, nowIso()));
                          setSelection(null);
                        }}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                    <label className="photo-text-input">
                      <span>Content</span>
                      <input value={selectedText.text} maxLength={120} onChange={(event) => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { text: event.currentTarget.value }, nowIso()))} />
                    </label>
                    <RangeControl label="Size" value={selectedText.size} min={0.02} max={0.18} step={0.005} display={`${Math.round(selectedText.size * 100)}%`} onChange={(size) => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { size }, nowIso()))} />
                    <RangeControl label="Horizontal" value={selectedText.x} min={0} max={1} step={0.01} display={`${Math.round(selectedText.x * 100)}%`} onChange={(x) => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { x }, nowIso()))} />
                    <RangeControl label="Vertical" value={selectedText.y} min={0} max={1} step={0.01} display={`${Math.round(selectedText.y * 100)}%`} onChange={(y) => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { y }, nowIso()))} />
                    <div className="photo-text-style-row">
                      <div className="photo-chip-row">
                        {(["left", "center", "right"] as const).map((align) => (
                          <button type="button" key={align} className={selectedText.align === align ? "is-selected" : ""} onClick={() => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { align }, nowIso()))}>
                            {align}
                          </button>
                        ))}
                      </div>
                      <input type="color" value={selectedText.color} aria-label="Text color" onChange={(event) => workspace.updateProject((current) => updatePhotoText(current, selectedText.id, { color: event.currentTarget.value }, nowIso()))} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {workspace.notice && <p className="photo-notice" role="status">{workspace.notice}</p>}
          <div className="photo-editor-footer">
            <button type="button" className="photo-button-ghost" onClick={() => void workspace.saveNow()}><Check size={15} /> Save project</button>
            <button type="button" className="photo-button-gold" disabled={isExporting} onClick={() => void exportPng()}><Download size={15} /> Export PNG</button>
          </div>
        </section>
      </main>
    </section>
  );
}

export function PhotoEngine({ initialView = "gallery", onBack }: { initialView?: "gallery" | "create"; onBack: () => void }) {
  const workspace = usePhotoWorkspace();
  const [view, setView] = useState<"gallery" | "editor">(initialView === "create" ? "editor" : "gallery");
  const launched = useRef(false);

  useEffect(() => {
    if (initialView !== "create" || launched.current) return;
    launched.current = true;
    void workspace.createProject("Untitled photo", "4:5");
  }, [initialView, workspace]);

  if (view === "editor" && workspace.project) {
    return <PhotoEditor workspace={workspace} onGallery={() => { setView("gallery"); workspace.closeProject(); }} />;
  }

  return <PhotoGallery workspace={workspace} onBack={onBack} onOpen={() => setView("editor")} />;
}
