import { useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";

const MODE_LABEL = "Generator 2D";

/**
 * Single host for the FrameCraft Studio Generator 2D workspace.
 *
 * Opens the studio iframe in generator-2d mode which provides the complete
 * storyboard workspace with animated preview, FrameAI integration, and MP4 export.
 */
export default function Generator2D({ onBack }) {
  const [studioReady, setStudioReady] = useState(false);
  const [studioStatus, setStudioStatus] = useState("Loading Generator 2D workspace…");
  const [reloadToken, setReloadToken] = useState(0);
  const studioFrameRef = useRef(null);
  const sentInitialScenesRef = useRef([]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== studioFrameRef.current?.contentWindow) return;

      if (event.data?.type === "FRAMECRAFT_STUDIO_READY") {
        setStudioReady(true);
        setStudioStatus("Workspace loaded; ready to generate scenes");
      }

      if (event.data?.type === "FRAMECRAFT_GENERATOR2D_SCENES_UPDATED") {
        setStudioStatus(`Connected · ${event.data.scenes?.length ?? 0} scenes in storyboard`);
      }

      if (event.data?.type === "FRAMECRAFT_GENERATOR2D_EXPORT_RESULT") {
        setStudioStatus(
          event.data.success
            ? `Export complete · ${event.data.fileName}`
            : `Export failed · ${event.data.message}`,
        );
      }

      if (event.data?.type === "FRAMECRAFT_GENERATOR2D_CLOSE") {
        onBack();
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onBack]);

  useEffect(() => {
    if (!studioReady) return;

    const frameWindow = studioFrameRef.current?.contentWindow;
    if (!frameWindow) return;

    setStudioStatus("Sending initial scenes…");
    frameWindow.postMessage(
      {
        type: "FRAMECRAFT_GENERATOR2D_INITIAL_SCENES",
        scenes: [],
      },
      window.location.origin,
    );
  }, [studioReady, reloadToken]);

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
            <p className="text-xs font-bold text-[#E6D5A8]">{MODE_LABEL} · Studio</p>
            <p className="max-w-[220px] truncate text-xs text-emerald-100/60">Illustrated Explainer Workspace</p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#C5A46D]/35 bg-[#043F30] shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-[#C5A46D]/20 px-3 py-2">
          <span className="text-xs font-semibold text-emerald-100/80">FrameCraft 2D Generator · shared workspace</span>
          <span className="text-right text-xs text-emerald-100/55">{studioStatus}</span>
        </div>

        <iframe
          ref={studioFrameRef}
          src="/studio/?mode=generator-2d"
          onLoad={() => {
            setStudioReady(false);
            setReloadToken((token) => token + 1);
            studioFrameRef.current?.contentWindow?.postMessage(
              { type: "FRAMECRAFT_PARENT_HELLO" },
              window.location.origin,
            );
          }}
          title="FrameCraft Generator 2D workspace"
          className="block h-[calc(100dvh-124px)] min-h-[560px] w-full border-0 bg-[#03271E]"
        />
      </div>
    </section>
  );
}