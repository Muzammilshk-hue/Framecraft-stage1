import React, { useState } from "react";
import { Sparkles, Send, Check, Wand2, RefreshCw, AlertCircle } from "lucide-react";

export default function FrameAI({ mode = "Family", currentSettings = {}, onApplySuggestions }) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [responseMessage, setResponseMessage] = useState("");
  const [suggestions, setSuggestions] = useState(null);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    setLoading(true);
    setError("");
    setResponseMessage("");
    setSuggestions(null);
    setApplied(false);

    try {
      const res = await fetch("/api/frameai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          mode,
          currentSettings,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to get response from FrameAI.");
      }

      setResponseMessage(data.message || "Here are your editing recommendations.");
      setSuggestions(data.suggestions || null);
    } catch (err) {
      setError(err.message || "An unexpected error occurred while consulting FrameAI.");
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (suggestions && onApplySuggestions) {
      onApplySuggestions(suggestions);
      setApplied(true);
    }
  };

  const quickPrompts = [
    "Make this look warm and family-friendly",
    "Give it a professional cinematic look",
    "Boost brightness and saturation for outdoor shots",
    "Suggest a clean minimalist preset",
  ];

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-[#047857]">
            <Sparkles size={18} strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-base font-black text-gray-900">FrameAI Assistant</h2>
            <p className="text-xs text-gray-500">Tailored for {mode} mode editing</p>
          </div>
        </div>
        <span className="rounded-full bg-[#047857]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#047857]">
          Gemini 2.5 Flash
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4">
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Ask FrameAI for ${mode.toLowerCase()} editing advice, filter ideas, or preset adjustments...`}
            rows={3}
            className="w-full rounded-2xl border border-gray-200 bg-[#FDFBF7] p-3.5 text-sm text-gray-950 placeholder-gray-400 outline-none transition focus:border-[#047857] focus:bg-white focus:ring-2 focus:ring-[#047857]/20"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.slice(0, 2).map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => setPrompt(qp)}
                className="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[11px] font-semibold text-gray-600 hover:border-[#047857]/40 hover:bg-emerald-50 hover:text-[#047857]"
              >
                {qp}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="flex items-center gap-2 rounded-2xl bg-[#047857] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow hover:bg-[#2d5a43] disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Thinking...
              </>
            ) : (
              <>
                <Send size={15} /> Ask FrameAI
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {(responseMessage || suggestions) && (
        <div className="mt-5 rounded-2xl border border-[#047857]/20 bg-emerald-50/40 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#047857]">
            <Wand2 size={15} /> FrameAI Recommendation
          </div>
          <p className="mt-2 text-sm leading-6 text-gray-700 whitespace-pre-line">{responseMessage}</p>

          {suggestions && (
            <div className="mt-4 border-t border-emerald-200/60 pt-4">
              <p className="text-xs font-bold text-gray-800">Suggested Adjustments & Preset:</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {suggestions.presetName && (
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-100 text-center">
                    <span className="block text-[10px] font-bold uppercase text-gray-400">Preset</span>
                    <span className="text-xs font-bold text-[#047857]">{suggestions.presetName}</span>
                  </div>
                )}
                {suggestions.brightness !== undefined && (
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-100 text-center">
                    <span className="block text-[10px] font-bold uppercase text-gray-400">Brightness</span>
                    <span className="text-xs font-bold text-gray-800">{suggestions.brightness}%</span>
                  </div>
                )}
                {suggestions.contrast !== undefined && (
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-100 text-center">
                    <span className="block text-[10px] font-bold uppercase text-gray-400">Contrast</span>
                    <span className="text-xs font-bold text-gray-800">{suggestions.contrast}%</span>
                  </div>
                )}
                {suggestions.saturation !== undefined && (
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-100 text-center">
                    <span className="block text-[10px] font-bold uppercase text-gray-400">Saturation</span>
                    <span className="text-xs font-bold text-gray-800">{suggestions.saturation}%</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-end">
                <button
                  type="button"
                  onClick={handleApply}
                  disabled={applied}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow transition ${
                    applied
                      ? "bg-emerald-600 text-white cursor-default"
                      : "bg-[#047857] text-white hover:bg-[#2d5a43]"
                  }`}
                >
                  {applied ? (
                    <>
                      <Check size={16} /> Look Applied Successfully
                    </>
                  ) : (
                    <>
                      <Wand2 size={16} /> Apply Suggested Look
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
