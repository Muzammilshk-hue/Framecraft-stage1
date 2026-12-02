import { useRef } from "react";
import type { MediaAsset } from "../../contracts/studio-project";
import { formatTimecode } from "../timeline/timeline-model";

export type MediaBinProps = {
  assets: readonly MediaAsset[];
  missingAssetIds: readonly string[];
  onImport: (files: File[]) => void;
  onAddToTimeline: (assetId: string) => void;
  onRemove: (assetId: string) => void;
  onRelink: (assetId: string) => void;
};

export function MediaBin({ assets, missingAssetIds, onImport, onAddToTimeline, onRemove, onRelink }: MediaBinProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="media-bin" aria-labelledby="media-bin-title">
      <div className="panel-heading">
        <h2 id="media-bin-title">Media bin</h2>
        <button type="button" className="button button-subtle" onClick={() => inputRef.current?.click()}>Import</button>
      </div>
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        multiple
        accept="video/*,audio/*,image/*"
        aria-label="Import media files from this device"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length > 0) onImport(files);
        }}
      />
      {assets.length === 0 ? (
        <p className="panel-empty">Imported video, audio, and image files appear here. Originals stay on this device.</p>
      ) : (
        <ul className="media-list">
          {assets.map((asset) => {
            const missing = missingAssetIds.includes(asset.id);
            return (
              <li key={asset.id} className={`media-item${missing ? " is-missing" : ""}`}>
                <div className="media-meta">
                  <strong title={asset.name}>{asset.name}</strong>
                  <small>
                    {asset.kind}
                    {asset.durationTicks !== undefined ? ` · ${formatTimecode(asset.durationTicks)}` : ""}
                    {missing ? " · Original not linked" : ""}
                  </small>
                </div>
                <div className="media-actions">
                  <button type="button" className="text-button" onClick={() => onAddToTimeline(asset.id)}>Add</button>
                  {missing && <button type="button" className="text-button" onClick={() => onRelink(asset.id)}>Relink</button>}
                  <button type="button" className="text-button" aria-label={`Remove ${asset.name} from media bin`} onClick={() => onRemove(asset.id)}>Remove</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
