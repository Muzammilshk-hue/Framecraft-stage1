import { useState } from "react";
import type { Clip, TransformSettings } from "../../contracts/studio-project";
import {
  ChevronDown,
  Copy,
  Crop,
  Maximize2,
  Minimize2,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";

type PanelId = "speed" | "volume" | "opacity" | "transform";

type ContextualPanelsProps = {
  selection: { clip: Clip; trackId: string } | null;
  activePanel: PanelId | null;
  onSetSpeed: (clipId: string, speed: number) => void;
  onSetGain: (clipId: string, gain: number) => void;
  onSetTransform: (clipId: string, transform: Partial<TransformSettings>) => void;
  onClose: () => void;
};

const SPEED_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2] as const;

function RangeRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="panel-range">
      <div className="panel-range-label">
        <span>{label}</span>
        <span>{Math.round(value * 100)}{unit}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </div>
  );
}

export function ContextualPanels({
  selection,
  activePanel,
  onSetSpeed,
  onSetGain,
  onSetTransform,
  onClose,
}: ContextualPanelsProps) {
  const clip = selection?.clip;
  if (!clip || !activePanel) return null;

  const currentSpeed = clip.speed ?? 1;
  const currentGain = clip.audio?.gain ?? 1;
  const currentOpacity = clip.transform?.opacity ?? 1;
  const [localX, setLocalX] = useState(clip.transform?.x ?? 0);
  const [localY, setLocalY] = useState(clip.transform?.y ?? 0);
  const [localScale, setLocalScale] = useState(clip.transform?.scaleX ?? 1);
  const [localRotation, setLocalRotation] = useState(clip.transform?.rotationDegrees ?? 0);

  const panelTitle = (() => {
    switch (activePanel) {
      case "speed": return "Speed";
      case "volume": return "Volume";
      case "opacity": return "Opacity";
      case "transform": return "Transform";
    }
  })();

  const PanelIcon = (() => {
    switch (activePanel) {
      case "speed": return Zap;
      case "volume": return Volume2;
      case "opacity": return SlidersHorizontal;
      case "transform": return Maximize2;
    }
  })();

  return (
    <section className="contextual-panel" aria-label={panelTitle}>
      <button
        type="button"
        className="panel-close"
        onClick={onClose}
        aria-label="Close panel"
      >
        <ChevronDown size={18} />
      </button>
      <div className="panel-header">
        <PanelIcon size={20} />
        <h3 className="panel-title">{panelTitle}</h3>
      </div>

      {activePanel === "speed" && (
        <>
          <div className="panel-presets" role="group" aria-label="Speed presets">
            {SPEED_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset}
                className={`panel-preset-button${preset === currentSpeed ? " is-selected" : ""}`}
                onClick={() => void onSetSpeed(clip.id, preset)}
              >
                {preset === 1 ? "Normal" : preset < 1 ? `${Math.round(preset * 100)}%` : `${preset}x`}
              </button>
            ))}
          </div>
          <RangeRow
            label="Custom speed"
            value={currentSpeed}
            min={0.25}
            max={4}
            step={0.05}
            unit=""
            onChange={(value) => void onSetSpeed(clip.id, value)}
          />
          <p className="panel-note">
            Slow motion or fast motion. Changing speed retimes the clip and its audio.
          </p>
        </>
      )}

      {activePanel === "volume" && (
        <>
          <RangeRow
            label="Volume"
            value={currentGain}
            min={0}
            max={2}
            step={0.05}
            unit="%"
            onChange={(value) => void onSetGain(clip.id, value)}
          />
          <p className="panel-note">
            Adjust the clip&apos;s audio level. {currentGain === 0 ? "Muted." : currentGain < 1 ? "Quieter." : currentGain > 1 ? "Louder." : "Original level."}
          </p>
          {currentGain === 0 && (
            <button type="button" className="panel-button panel-button-gold" onClick={() => void onSetGain(clip.id, 1)}>
              <Volume2 size={16} /> Unmute
            </button>
          )}
        </>
      )}

      {activePanel === "opacity" && (
        <>
          <RangeRow
            label="Opacity"
            value={currentOpacity}
            min={0}
            max={1}
            step={0.01}
            unit="%"
            onChange={(value) => void onSetTransform(clip.id, { opacity: value })}
          />
          <p className="panel-note">
            Make the clip transparent. Useful for overlays and picture-in-picture.
          </p>
        </>
      )}

      {activePanel === "transform" && (
        <>
          <div className="panel-section">
            <p className="panel-section-title">Position</p>
            <RangeRow
              label="Horizontal"
              value={localX}
              min={-100}
              max={100}
              step={1}
              unit="%"
              onChange={(value) => {
                setLocalX(value);
                void onSetTransform(clip.id, { x: value });
              }}
            />
            <RangeRow
              label="Vertical"
              value={localY}
              min={-100}
              max={100}
              step={1}
              unit="%"
              onChange={(value) => {
                setLocalY(value);
                void onSetTransform(clip.id, { y: value });
              }}
            />
          </div>
          <div className="panel-section">
            <p className="panel-section-title">Scale</p>
            <RangeRow
              label="Zoom"
              value={localScale}
              min={0.25}
              max={3}
              step={0.01}
              unit="%"
              onChange={(value) => {
                setLocalScale(value);
                void onSetTransform(clip.id, { scaleX: value, scaleY: value });
              }}
            />
          </div>
          <div className="panel-section">
            <p className="panel-section-title">Rotate</p>
            <RangeRow
              label="Degrees"
              value={localRotation}
              min={-180}
              max={180}
              step={1}
              unit="°"
              onChange={(value) => {
                setLocalRotation(value);
                void onSetTransform(clip.id, { rotationDegrees: value });
              }}
            />
          </div>
        </>
      )}
    </section>
  );
}

type QuickActionProps = {
  label: string;
  icon: React.ElementType;
  onClick: () => void;
  disabled?: boolean;
  variant?: "subtle" | "gold";
};

function QuickAction({ label, icon: Icon, onClick, disabled, variant = "subtle" }: QuickActionProps) {
  return (
    <button
      type="button"
      className={`quick-action quick-action-${variant}${disabled ? " is-disabled" : ""}`}
      onClick={onClick}
      disabled={disabled}
      aria-disabled={disabled}
    >
      <Icon size={17} />
      <span>{label}</span>
    </button>
  );
}

type BottomToolbarProps = {
  selection: { clip: Clip; trackId: string } | null;
  activePanel: PanelId | null;
  setActivePanel: (id: PanelId | null) => void;
  isPlaying: boolean;
  togglePlayback: () => void;
  onSplit: () => void;
  onTrim: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onExport: () => void;
  exportReady: boolean;
  isExporting: boolean;
};

export function BottomEditingToolbar({
  selection,
  activePanel,
  setActivePanel,
  isPlaying,
  togglePlayback,
  onSplit,
  onTrim,
  onDuplicate,
  onDelete,
  onExport,
  exportReady,
  isExporting,
}: BottomToolbarProps) {
  const clip = selection?.clip;
  const hasSelection = !!selection;
  const currentSpeed = clip?.speed ?? 1;
  const currentGain = clip?.audio?.gain ?? 1;
  const currentOpacity = clip?.transform?.opacity ?? 1;

  return (
    <footer className="bottom-toolbar" role="toolbar" aria-label="Editing tools">
      <div className="toolbar-playback">
        <button
          type="button"
          className={`toolbar-button toolbar-button-play${isPlaying ? " is-active" : ""}`}
          onClick={togglePlayback}
          aria-pressed={isPlaying}
        >
          {isPlaying ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          <span>{isPlaying ? "Pause" : "Play"}</span>
        </button>
        <span className="toolbar-divider" aria-hidden="true" />
      </div>

      <div className="toolbar-actions">
        <QuickAction label="Split" icon={Scissors} onClick={onSplit} disabled={!hasSelection} />
        <QuickAction label="Trim" icon={Crop} onClick={onTrim} disabled={!hasSelection} />
        <QuickAction
          label="Speed"
          icon={Zap}
          onClick={() => setActivePanel(activePanel === "speed" ? null : "speed")}
          disabled={!hasSelection}
          variant={activePanel === "speed" ? "gold" : "subtle"}
        />
        <QuickAction
          label="Volume"
          icon={currentGain === 0 ? VolumeX : Volume2}
          onClick={() => setActivePanel(activePanel === "volume" ? null : "volume")}
          disabled={!hasSelection}
          variant={activePanel === "volume" ? "gold" : "subtle"}
        />
        <QuickAction
          label="Opacity"
          icon={SlidersHorizontal}
          onClick={() => setActivePanel(activePanel === "opacity" ? null : "opacity")}
          disabled={!hasSelection}
          variant={activePanel === "opacity" ? "gold" : "subtle"}
        />
        <QuickAction
          label="Transform"
          icon={RotateCcw}
          onClick={() => setActivePanel(activePanel === "transform" ? null : "transform")}
          disabled={!hasSelection}
          variant={activePanel === "transform" ? "gold" : "subtle"}
        />
        <QuickAction label="Duplicate" icon={Copy} onClick={onDuplicate} disabled={!hasSelection} />
        <QuickAction label="Delete" icon={Trash2} onClick={onDelete} disabled={!hasSelection} />
        <QuickAction
          label="Export"
          icon={Maximize2}
          onClick={onExport}
          disabled={!exportReady || isExporting}
          variant="gold"
        />
      </div>

      {hasSelection && (
        <div className="toolbar-status">
          <span className="chip chip-speed">{Math.round(currentSpeed * 100)}%</span>
          <span className="chip chip-volume">{Math.round(currentGain * 100)}%</span>
          <span className="chip chip-opacity">{Math.round(currentOpacity * 100)}%</span>
        </div>
      )}
    </footer>
  );
}
