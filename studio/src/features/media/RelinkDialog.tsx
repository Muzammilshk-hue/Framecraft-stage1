import { useEffect, useRef, useState } from "react";
import type { MediaAsset } from "../../contracts/studio-project";
import type { ActionResult } from "../../core/project-session";

export type RelinkDialogProps = {
  asset: MediaAsset | null;
  onClose: () => void;
  onRelink: (file: File, force: boolean) => Promise<ActionResult>;
};

/** Mounted with key={asset id} so each relink starts with a clean state. */
export function RelinkDialog({ asset, onClose, onRelink }: RelinkDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (asset && !dialog.open) dialog.showModal();
    if (!asset && dialog.open) dialog.close();
  }, [asset]);

  const submit = async (file: File, force: boolean) => {
    setBusy(true);
    const outcome = await onRelink(file, force);
    setBusy(false);
    setResult(outcome);
    if (outcome.success) {
      onClose();
      return;
    }
    setPendingFile(outcome.needsConfirmation ? file : null);
  };

  return (
    <dialog ref={dialogRef} className="relink-dialog" aria-labelledby="relink-title" onClose={onClose}>
      {asset && (
        <div className="relink-body">
          <h2 id="relink-title">Relink {asset.name}</h2>
          <p>
            This project was migrated from an earlier version. Choose the original {asset.kind} file from this device to continue editing.
            The file is read locally and is never uploaded.
          </p>
          <p className="relink-expected">Expected: {asset.name} · {asset.sizeBytes.toLocaleString()} bytes</p>
          <label className="button button-gold relink-choose">
            Choose file
            <input
              className="visually-hidden"
              type="file"
              accept={asset.kind === "video" ? "video/*" : asset.kind === "audio" ? "audio/*" : "image/*"}
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void submit(file, false);
              }}
            />
          </label>
          {result && !result.success && <p className="notice-line notice-warning" role="alert">{result.message}</p>}
          {result && !result.success && result.reasons && result.reasons.length > 0 && (
            <p className="relink-reasons">Matched: {result.reasons.join(", ") || "nothing"}</p>
          )}
          <div className="relink-actions">
            {pendingFile && (
              <button type="button" className="button button-subtle" disabled={busy} onClick={() => void submit(pendingFile, true)}>
                Relink anyway
              </button>
            )}
            <button type="button" className="button button-subtle" onClick={() => dialogRef.current?.close()}>Cancel</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
