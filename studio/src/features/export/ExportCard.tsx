import type { ExportProgress } from "../../engine/export-video";

export type SavedExportSummary = {
  fileName: string;
  sizeLabel: string;
  durationLabel: string;
  elapsedSeconds: number;
  savedWithPicker: boolean;
  downloadUrl: string;
};

export type ExportCardProps = {
  blockedReason: string | null;
  isExporting: boolean;
  progress: ExportProgress | null;
  saved: SavedExportSummary | null;
  onCancel: () => void;
  onDownload: () => void;
};

export function ExportCard({ blockedReason, isExporting, progress, saved, onCancel, onDownload }: ExportCardProps) {
  const percent = progress ? Math.round((progress.completedSeconds / Math.max(progress.totalSeconds, 0.01)) * 100) : 0;
  return (
    <div className="export-card">
      <div className="export-card-top">
        <span className="export-glyph" aria-hidden="true">↗</span>
        <div>
          <p className="eyebrow">Output</p>
          <strong>MP4 · H.264</strong>
        </div>
      </div>
      {blockedReason && !isExporting && <p className="export-blocker">{blockedReason}</p>}
      {isExporting && progress ? (
        <div className="progress-wrap">
          <div className="progress-label"><span>Rendering timeline</span><strong>{percent}%</strong></div>
          <progress max={progress.totalSeconds} value={progress.completedSeconds} />
          <button type="button" className="text-button cancel-export" onClick={onCancel}>Cancel export</button>
        </div>
      ) : saved ? (
        <div className="export-success">
          <p>Validated · {saved.durationLabel} · {saved.sizeLabel}</p>
          <button type="button" className="button button-gold export-download" onClick={onDownload}>
            {saved.savedWithPicker ? "Download another copy" : "Download edited video"}
          </button>
          <small>{saved.elapsedSeconds.toFixed(1)}s encode · {saved.fileName}</small>
        </div>
      ) : (
        <p className="export-hint">Export writes in bounded chunks and validates the finished MP4 before offering it.</p>
      )}
    </div>
  );
}
