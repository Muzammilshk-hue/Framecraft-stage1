import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Save } from "lucide-react";

const MODE_LABELS = {
  family: "Family Mode",
  professional: "Professional Mode",
};

/**
 * Single host for the shared FrameCraft Studio video engine.
 *
 * Both Family and Professional modes open this exact editor and therefore get
 * the same timeline, media, editing and export capabilities. Mode only changes
 * presentation and opts the session into additive AI features later; it must
 * never gate standard editing tools.
 */
export default function StudioEditor({ project, mode = "family", onBack, onSave }) {
  const resolvedMode = mode === "professional" ? "professional" : "family";
  const modeLabel = MODE_LABELS[resolvedMode];
  const [studioReady, setStudioReady] = useState(false);
  const [studioStatus, setStudioStatus] = useState("Loading editor…");
  const [reloadToken, setReloadToken] = useState(0);
  const [hasSaved, setHasSaved] = useState(false);
  const studioFrameRef = useRef(null);
  const sentProjectRef = useRef(null);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== studioFrameRef.current?.contentWindow) return;

      if (event.data?.type === "FRAMECRAFT_STUDIO_READY") {
        setStudioReady(true);
        setStudioStatus("Studio loaded; sending project…");
      }

      if (
        event.data?.type === "FRAMECRAFT_IMPORT_RESULT" &&
        event.data.projectId === project?.id
      ) {
        setStudioStatus(
          event.data.success
            ? `Connected · ${event.data.message}`
            : `Import failed · ${event.data.message}`,
        );
      }

      if (
        event.data?.type === "FRAMECRAFT_EXPORT_RESULT" &&
        event.data.projectId === project?.id
      ) {
        setStudioStatus(
          event.data.success
            ? `Export complete · ${event.data.fileName}`
            : `Export failed · ${event.data.message}`,
        );
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [project?.id]);

  useEffect(() => {
    setHasSaved(false);
  }, [project?.id]);

  useEffect(() => {
    if (!studioReady || !project?.file || !project?.id) return;
    if (sentProjectRef.current === project.id) return;

    const frameWindow = studioFrameRef.current?.contentWindow;
    if (!frameWindow) return;

    setStudioStatus("Importing media…");
    frameWindow.postMessage(
      {
        type: "FRAMECRAFT_IMPORT_FILE",
        projectId: project.id,
        projectName: project.name || "FrameCraft project",
        file: project.file,
      },
      window.location.origin,
    );

    sentProjectRef.current = project.id;
  }, [studioReady, project, reloadToken]);

  const save = () => {
    onSave?.(project);
    setHasSaved(true);
  };

  return (
    <section className="w-full px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C5A46D]/35 bg-[#043F30]/70 px-3 py-2.5 text-white shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-bold text-[#E6D5A8]"
        >
          <ArrowLeft size={17} /> Home
        </button>
        <div className="flex min-w-0 items-center gap-3 text-right">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#E6D5A8]">{modeLabel} · Studio</p>
            <p className="max-w-[220px] truncate text-xs text-emerald-100/60">{project.name}</p>
          </div>
          {onSave && (
            <button
              type="button"
              onClick={save}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#C5A46D]/60 bg-[#065F46] px-3 py-2 text-xs font-bold text-[#FFF4D6] hover:bg-[#0B7155]"
            >
              <Save size={15} /> {hasSaved ? "Saved" : "Save"}
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#C5A46D]/35 bg-[#043F30] shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-[#C5A46D]/20 px-3 py-2">
          <span className="text-xs font-semibold text-emerald-100/80">FrameCraft Studio · shared video engine</span>
          <span className="text-right text-xs text-emerald-100/55">{studioStatus}</span>
        </div>

        <iframe
          ref={studioFrameRef}
          src={`/studio/?mode=${resolvedMode}`}
          onLoad={() => {
            // A reload or remount creates a fresh Studio session; resend the project instead of assuming it survived.
            sentProjectRef.current = null;
            setStudioReady(false);
            setReloadToken((token) => token + 1);
            studioFrameRef.current?.contentWindow?.postMessage(
              { type: "FRAMECRAFT_PARENT_HELLO" },
              window.location.origin,
            );
          }}
          title={`FrameCraft Studio ${modeLabel} video editor`}
          className="block h-[calc(100dvh-124px)] min-h-[560px] w-full border-0 bg-[#03271E]"
        />
      </div>
    </section>
  );
}
