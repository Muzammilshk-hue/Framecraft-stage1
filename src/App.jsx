import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Aperture,
  ArrowLeft,
  BarChart3,
  Bookmark,
  Check,
  ChevronRight,
  AlertCircle,
  Lightbulb,
  ListChecks,
  TrendingUp,
  CircleUserRound,
  Download,
  FileVideo,
  Grid2X2,
  Heart,
  Home,
  Image,
  Info,
  LockKeyhole,
  MoreHorizontal,
  Play,
  Plus,
  Save,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Upload,
  User,
  Wand2,
  X,
} from "lucide-react";
import {
  createEmptyProfessionalBriefing,
  createRecommendedProfessionalBriefing,
  isProfessionalBriefingComplete,
  PROFESSIONAL_QUESTIONS,
} from "./professionalBriefing.js";

const UPI_INTENT_URL = ""; // PLACEHOLDER for GPay/PhonePe UPI Intent integration in next phase
const POLL_OPTIONS = [
  "Automatic AI Captions & Template Store",
  "Improved Family Mode with Creator Ecosystem",
  "Custom LUT Color Grading & Multi-Track Audio",
  "Advanced AI Script & Voiceover Generator",
];
const navigationItems = [
  { label: "Home", icon: Home },
  { label: "Family", icon: Heart, target: "family-mode" },
  { label: "Pro", icon: Wand2, target: "professional-mode" },
  { label: "Shop", icon: ShoppingBag, target: "shop" },
  { label: "Profile", icon: User },
];
const COMPARISON_ROWS = [
  ["Workspace Editors", "Full Access", "Full Access"],
  ["FrameAI Assistant", "Standard Guidance", "Enhanced Gemini AI Engine"],
  [
    "Inventory Earning Slots",
    "0 Slots",
    "10 Lifetime Active Slots · 0 recurring fees",
  ],
  ["Price Guarantee", "Standard Future Pricing", "₹30 Rate Locked Forever"],
  ["Profile Recognition", "Standard Avatar", "Unique Circular Founder Badge"],
  [
    "Stage 2 FrameStore",
    "Standard Access",
    "Priority Creator & Template Publishing",
  ],
];

function FounderAvatar({ isFounder, assignedSpot }) {
  return (
    <div className="relative">
      <div className="flex size-11 items-center justify-center rounded-full border-2 border-[#047857] bg-white text-[#047857]">
        <CircleUserRound size={23} strokeWidth={1.7} />
      </div>
      {isFounder && (
        <span
          aria-label={assignedSpot ? `Assigned spot ${assignedSpot}` : "Early Founder badge"}
          className="absolute -bottom-1 -left-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-[#D4AF37] text-[9px] font-black text-[#4a3900] shadow-sm"
        >
          {assignedSpot ? assignedSpot : <Star size={10} fill="currentColor" />}
        </span>
      )}
    </div>
  );
}

function ClaimConfirmation({
  spotNumber,
  trial = false,
  onClose,
  onKnowMore,
  onConfirm,
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-5 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-confirmation-title"
    >
      <div className="relative w-full max-w-sm rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close confirmation"
          className="absolute right-3 top-3 rounded-full p-1 text-gray-400 hover:bg-gray-50 hover:text-gray-600"
        >
          <X size={17} strokeWidth={1.5} />
        </button>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[#047857]">
          You&apos;re one step away!
        </p>
        <h2
          id="claim-confirmation-title"
          className="mt-3 text-lg font-black text-gray-900"
        >
          Your next phase starts here.
        </h2>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          Join the first generation of FrameCraft creators and be part of what
          we&apos;re building.
        </p>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          Early founders keep their ₹30 price forever. Even as FrameCraft
          introduces better features and higher-priced future plans, your founder
          price will never increase.
        </p>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-gray-400">
          Next available spot — not reserved
        </p>
        <div className="mx-auto mt-2 flex size-20 items-center justify-center rounded-full border-2 border-[#D4AF37] bg-[#D4AF37]/10 text-2xl font-black text-[#8a6d0b]">
          #{spotNumber}
        </div>
        <button
          type="button"
          onClick={onKnowMore}
          className="mt-4 rounded-2xl border border-[#047857] px-5 py-3 text-sm font-bold text-[#047857] hover:bg-emerald-50"
        >
          Know More
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="mt-4 flex w-full items-center justify-center rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white shadow-lg hover:bg-[#2d5a43]"
        >
          {trial ? "START FREE TRIAL" : "Secure My Spot — ₹30"}
        </button>
      </div>
    </div>
  );
}
function SeatLimitInfoModal({ onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seat-limit-info-title"
    >
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="seat-limit-info-title" className="text-lg font-black text-gray-900">
            How the 5,000 Seat Limit Works:
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seat limit information"
            className="shrink-0 rounded-full p-2 text-gray-500 hover:bg-gray-100"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-6 text-gray-700">
          <li>
            <strong>Substituted Status:</strong> Once all 5,000 seats are filled,
            new subscribers will be classified as &apos;Substituted&apos; and will
            receive an outline around their profile photo.
          </li>
          <li>
            <strong>Seat Replacement:</strong> If an existing seat-holder does not
            pay within 40 days, a substituted user will take their permanent
            spot.
          </li>
          <li>
            <strong>Regular Billing:</strong> While waiting on the substituted
            list, you will continue to pay the regular subscription bill like
            other subscribers.
          </li>
        </ul>
      </div>
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="gold-action-tile flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-[#FDFBF7] px-2 py-3 text-xs font-bold text-[#047857] shadow-sm transition hover:border-[#047857]/30 hover:bg-emerald-50 active:scale-[.98]"
    >
      <Icon size={21} strokeWidth={1.8} />
      {label}
    </button>
  );
}
function Modal({ onClose, onClaim, onStartTrial, claimedSlots, totalSlots, trial = false }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] border border-gray-100 bg-white p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[.18em] text-[#047857]">
              Stage 1 · Early access
            </p>
            <h2
              id="welcome-title"
              className="text-2xl font-black text-gray-900"
            >
              Welcome, Creator!
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-5 text-sm leading-6 text-gray-600">
          Welcome to FrameCraft—a video editor built with powerful creator
          features. We are currently in Stage 1, and full ecosystem features are
          actively being developed. Further advanced features will unlock after
          reaching 5,000 subscribers.
        </p>
        <div className="mt-5 rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-4">
          <h3 className="font-bold text-gray-900">Early Founder Advantage</h3>
          <p className="mt-1 text-sm leading-6 text-gray-700">
            Joining right now gives you a massive advantage. If you buy the ₹30
            Introductory Subscription, your price is locked at ₹30 forever.
            Later developed stages will be significantly more expensive for new
            users (e.g., ₹169), but early founders will never pay more.
          </p>
        </div>
        <p className="mt-5 text-sm leading-6 text-gray-600">
          <strong className="text-gray-900">Badge & Spot Counter:</strong> As an
          Early Founder, you also earn a Unique Circular Founder Badge that you
          can set on your profile photo. Secure your seat now to become
          subscriber{" "}
          <strong className="text-[#047857]">
            #{claimedSlots.toLocaleString()} / {totalSlots.toLocaleString()}
          </strong>
          !
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-gray-200">
          <div className="grid grid-cols-[1.15fr_1fr_1fr] bg-gray-50 px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-gray-500">
            <span>Feature</span>
            <span>Freemium</span>
            <span className="text-[#047857]">₹30 subscription</span>
          </div>
          {COMPARISON_ROWS.map(([feature, free, paid]) => (
            <div
              key={feature}
              className="grid grid-cols-[1.15fr_1fr_1fr] gap-2 border-t border-gray-200 px-3 py-3 text-[11px] leading-4"
            >
              <span className="font-semibold text-gray-800">{feature}</span>
              <span className="text-gray-500">{free}</span>
              <span className="font-semibold text-[#047857]">{paid}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={trial ? onStartTrial : onClaim}
          className="mt-6 flex w-full items-center justify-center rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white shadow-lg hover:bg-[#2d5a43]"
        >
          {trial ? "START FREE TRIAL" : "CLAIM MY SPOT — JUST ₹30 →"}
        </button>
      </div>
    </div>
  );
}

function VideoPicker({ onSelected, onCancel, mode = "Family" }) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError(
        "Please choose a video file. Photos are not supported in {mode} Create.",
      );
      return;
    }
    onSelected(file);
  };
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
      <button
        type="button"
        onClick={onCancel}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-gray-500"
      >
        <ArrowLeft size={17} /> Back
      </button>
      <div className="flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#047857]">
        <Upload size={26} />
      </div>
      <h2 className="mt-5 text-2xl font-black">Create a {mode} video</h2>
      <p className="mt-2 text-sm leading-6 text-gray-500">
        Select one video from your device. Your file stays in this browser for
        the preview and is not uploaded.
      </p>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="video/*"
        onChange={choose}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white"
      >
        <FileVideo size={18} /> Choose video
      </button>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
        >
          {error}
        </p>
      )}
      <p className="mt-4 text-center text-xs text-gray-400">
        Supported by your browser: MP4, WebM, MOV and other video formats.
      </p>
    </section>
  );
}

function VideoConfirmation({ file, onContinue, onCancel, mode = "Family" }) {
  const source = URL.createObjectURL(file);
  useEffect(() => () => URL.revokeObjectURL(source), [source]);
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
      <button
        type="button"
        onClick={onCancel}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-gray-500"
      >
        <ArrowLeft size={17} /> Choose another
      </button>
      <div className="overflow-hidden rounded-2xl bg-gray-950">
        <video
          src={source}
          controls
          playsInline
          className="aspect-video w-full"
        />
      </div>
      <div className="mt-5 flex items-start gap-3">
        <div className="mt-1 rounded-lg bg-emerald-50 p-2 text-[#047857]">
          <Check size={16} />
        </div>
        <div className="min-w-0">
          <h2 className="font-black">Ready to edit</h2>
          <p className="mt-1 truncate text-sm text-gray-500">{file.name}</p>
          <p className="mt-1 text-xs text-gray-400">
            {(file.size / 1024 / 1024).toFixed(1)} MB · {mode} Mode project
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onContinue(file)}
        className="mt-6 w-full rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white"
      >
        Continue to editor
      </button>
    </section>
  );
}

function EditorWorkspace({ project, onBack, onSave, onExport }) {
  const [saved, setSaved] = useState(false);
  const source = URL.createObjectURL(project.file);
  useEffect(() => () => URL.revokeObjectURL(source), [source]);
  const save = () => {
    onSave(project);
    setSaved(true);
  };
  return (
    <section className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-bold text-gray-500"
        >
          <ArrowLeft size={17} /> Home
        </button>
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-400">
          {saved ? (
            <>
              <Check size={14} className="text-[#047857]" /> Saved locally
            </>
          ) : (
            "Unsaved project"
          )}
        </div>
      </div>
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">
              Family Mode editor
            </p>
            <h2 className="mt-1 truncate text-xl font-black">{project.name}</h2>
          </div>
          <button
            type="button"
            aria-label="More project actions"
            className="rounded-full p-2 text-gray-400 hover:bg-gray-100"
          >
            <MoreHorizontal size={19} />
          </button>
        </div>
        <div className="mt-5 overflow-hidden rounded-2xl bg-gray-950">
          <video
            src={source}
            controls
            playsInline
            className="aspect-video w-full"
          />
        </div>
        <div className="mt-5 rounded-2xl border border-dashed border-[#047857]/30 bg-emerald-50/40 p-5 text-center">
          <Sparkles className="mx-auto text-[#047857]" size={22} />
          <h3 className="mt-2 font-bold">Editing workspace reserved</h3>
          <p className="mt-1 text-xs leading-5 text-gray-500">
            Playback is ready. Trimming, effects, transitions and rendering will
            connect here when the video engine is added.
          </p>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-gray-50 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-gray-400">
              Timeline
            </p>
            <p className="mt-1 text-xs font-semibold text-gray-600">Reserved</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-gray-400">
              Tools
            </p>
            <p className="mt-1 text-xs font-semibold text-gray-600">
              Ready to connect
            </p>
          </div>
          <div className="rounded-xl bg-gray-50 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-gray-400">
              FrameAI
            </p>
            <p className="mt-1 text-xs font-semibold text-gray-600">
              Interface reserved
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={save}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[#047857] py-3 text-sm font-bold text-[#047857]"
          >
            <Save size={17} /> Save project
          </button>
          <button
            type="button"
            onClick={onExport}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gray-100 py-3 text-sm font-bold text-gray-500"
          >
            <Download size={17} /> Export unavailable
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] text-gray-400">
          Export is intentionally disabled until genuine editing and rendering
          are available.
        </p>
      </div>
    </section>
  );
}

function SavedFamily({ projects, onOpen, onRemove, onBack }) {
  return (
    <section className="mx-auto max-w-3xl">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"
      >
        <ArrowLeft size={17} /> Back to workspace
      </button>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">
            Family Mode
          </p>
          <h2 className="mt-1 text-2xl font-black">Saved projects</h2>
        </div>
        <span className="text-xs font-semibold text-gray-400">
          {projects.length} project{projects.length === 1 ? "" : "s"}
        </span>
      </div>
      {projects.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
          <Bookmark className="mx-auto text-gray-300" size={30} />
          <h3 className="mt-3 font-bold">No Family projects yet</h3>
          <p className="mt-1 text-sm text-gray-500">
            Create a video to see saved editable projects here.
          </p>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-3">
          {projects.map((project) => (
            <article
              key={project.id}
              className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm"
            >
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-950 text-white">
                {project.file ? (
                  <video
                    src={URL.createObjectURL(project.file)}
                    muted
                    className="size-full object-cover"
                  />
                ) : (
                  <Play size={20} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-bold">{project.name}</h3>
                <p className="mt-1 text-xs text-gray-400">
                  Family Mode · {project.status}
                </p>
                <p className="mt-1 text-[10px] text-gray-400">
                  Saved {project.savedAt.toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen(project)}
                className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-[#047857]"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => onRemove(project.id)}
                aria-label={`Remove ${project.name}`}
                className="rounded-xl p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function HomeScreen({
  onCreate,
  onSaved,
  onKnowMore,
  onSeatLimitInfo,
  onStartTrial,
  trialCountdown,
  mediaType,
  setMediaType,
  pollVote,
  setPollVote,
  claimedSlots,
  totalSlots,
  onClaim,
  professionalActions,
}) {
  const progress = Math.min(100, Math.round((claimedSlots / totalSlots) * 100));
  const [frameAiToast, setFrameAiToast] = useState("");
  const showFrameAiToast = () => {
    setFrameAiToast("Preserved for later");
    window.setTimeout(() => setFrameAiToast(""), 2000);
  };
  return (
    <>
      <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between">
          <span className="gold-metallic-surface gold-shine gold-shine-badge rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest">
            <span className="gold-shine-content">Stage 1 Founding Offer</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="gold-metallic-text text-xs font-semibold">
              ₹30 forever
            </span>
            <button
              type="button"
              onClick={onSeatLimitInfo}
              aria-label="Learn about the 5,000 seat limit"
              className="flex size-6 items-center justify-center rounded-full text-gray-500 transition hover:bg-emerald-50 hover:text-[#047857] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#047857]"
            >
              <Info size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-3xl font-black tracking-tight sm:text-4xl">
              Build before launch.
            </p>
            <p className="mt-1 max-w-md text-sm text-gray-500">
              Join the first {totalSlots.toLocaleString()} creators shaping
              FrameCraft.
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-black text-[#047857]">
              {claimedSlots.toLocaleString()}{" "}
              <span className="text-xs font-medium text-gray-400">
                / {totalSlots.toLocaleString()}
              </span>
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
              subscribers claimed
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100">
          <div
            className="h-full rounded-full bg-[#047857]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onClaim}
            className="gold-primary-button gold-shine gold-shine-button order-1 w-full rounded-2xl py-3.5 text-sm font-bold uppercase tracking-wide shadow-md"
          >
            <span className="gold-shine-content">CLAIM MY SPOT — JUST ₹30 →</span>
          </button>
          {trialCountdown ? (
            <div
              role="timer"
              aria-label={`Free trial time remaining ${trialCountdown}`}
              className="order-2 rounded-2xl border border-gray-200 bg-gray-50 py-3 text-center text-sm font-bold tabular-nums text-gray-700"
            >
              {trialCountdown}
            </div>
          ) : (
            <button
              type="button"
              onClick={onStartTrial}
              className="order-2 rounded-2xl border border-[#047857] py-3 text-sm font-bold text-[#047857] hover:bg-emerald-50"
            >
              Start Free Trial — 4 Days
            </button>
          )}
        </div>
      </section>
      <section className="mt-6">
        <div className="flex gap-1 rounded-full bg-gray-100 p-1">
          {[
            ["video", "Video"],
            ["photo", "Photo"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={mediaType === id}
              onClick={() => setMediaType(id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold ${mediaType === id ? "bg-[#047857] text-white shadow gold-selected-tab" : "text-gray-500"}`}
            >
              {id === "video" ? <Sparkles size={16} /> : <Image size={16} />}
              {label}
            </button>
          ))}
        </div>
      </section>
      <section className="mt-6 flex flex-col gap-4">
        {mediaType === "video" ? (
          <>
            <div id="family-mode" className="scroll-mt-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h2 className="font-black">Family Mode</h2>
              <p className="mt-1 text-xs text-gray-500">
                Simple and fast. Make a video in a few taps.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <ActionButton icon={Plus} label="Create" onClick={onCreate} />
                <ActionButton icon={Bookmark} label="Saved" onClick={onSaved} />
              </div>
            </div>
            <div id="professional-mode" className="scroll-mt-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h2 className="font-black">Professional Mode</h2>
              <p className="mt-1 text-xs text-gray-500">
                Advanced tools for serious editing.
              </p>
              <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
                {[
                  [Plus, "Create"],
                  [Bookmark, "Saved"],
                  [Grid2X2, "Inventory"],
                  [BarChart3, "Analytics"],
                ].map(([Icon, label]) => (
                  <ActionButton
                    key={label}
                    icon={Icon}
                    label={label}
                    onClick={professionalActions[label]}
                  />
                ))}
              </div>
            </div>
            <section className="scroll-mt-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <h2 className="font-black">FrameAI Studio</h2>
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                {["Clipping", "2-D Animation", "AI Video Maker"].map((label) => (
                  <div
                    key={label}
                    className="gold-action-tile flex min-h-20 items-center justify-center rounded-2xl border border-gray-100 bg-[#FDFBF7] px-2 py-3 text-center text-xs font-bold text-[#047857] shadow-sm"
                  >
                    {label}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={showFrameAiToast}
                className="gold-action-tile mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border border-gray-100 bg-[#FDFBF7] px-3 py-3 text-sm font-bold text-[#047857] shadow-sm transition hover:border-[#047857]/30 hover:bg-emerald-50 active:scale-[.98]"
              >
                Analytics
              </button>
              {frameAiToast && (
                <p role="status" className="mt-2 text-center text-xs font-semibold text-[#047857]">
                  {frameAiToast}
                </p>
              )}
            </section>
          </>
        ) : (
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <h2 className="font-black">Photo Mode</h2>
            <p className="mt-1 text-xs text-gray-500">
              Create and manage your photo projects.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <ActionButton icon={Plus} label="Create" onClick={onKnowMore} />
              <ActionButton
                icon={Bookmark}
                label="Saved"
                onClick={onKnowMore}
              />
            </div>
          </div>
        )}
      </section>
      <section className="mt-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-black">Community Poll</h2>
          <span className="rounded-full bg-[#047857]/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#047857]">
            Free for everyone
          </span>
        </div>
        <p className="mt-1 text-xs text-gray-500">
          What should we build next? Pick one.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {POLL_OPTIONS.map((option) => (
            <button
              type="button"
              role="radio"
              aria-checked={pollVote === option}
              key={option}
              onClick={() =>
                setPollVote((currentVote) =>
                  currentVote === option ? null : option,
                )
              }
              className={`flex items-center gap-3 rounded-2xl border px-3 py-3 text-left text-xs ${pollVote === option ? "border-[#047857] bg-emerald-50 font-bold" : "border-gray-100 text-gray-600"}`}
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${pollVote === option ? "border-[#047857] bg-[#047857] text-white" : "border-gray-300"}`}
              >
                {pollVote === option && <Check size={12} />}
              </span>
              {option}
            </button>
          ))}
        </div>
      </section>
      <section id="shop" className="gold-shop-card scroll-mt-4 relative mt-6 overflow-hidden rounded-2xl border border-gray-100 bg-gray-900 p-6 text-white shadow-sm">
        <div className="pointer-events-none select-none blur-[2px] opacity-50">
          <div className="flex gap-3">
            <div className="h-20 flex-1 rounded-2xl bg-[#047857]/60" />
            <div className="h-20 flex-1 rounded-2xl bg-[#D4AF37]/60" />
            <div className="h-20 flex-1 rounded-2xl bg-white/20" />
          </div>
          <div className="mt-4 h-3 w-2/3 rounded bg-white/20" />
          <div className="mt-2 h-3 w-1/2 rounded bg-white/10" />
        </div>
        <div className="gold-shop-content absolute inset-0 flex flex-col items-center justify-center bg-black/30 text-center">
          <LockKeyhole size={22} className="gold-metallic-icon mb-2" />
          <h2 className="text-xl font-black">
            Shop <span className="gold-metallic-text gold-metallic-text-on-dark">(Coming Soon)</span>
          </h2>
          <p className="mt-1 text-xs text-white/70">
            Stage 2 creator templates & assets
          </p>
        </div>
      </section>
    </>
  );
}

function ProfessionalBriefing({
  project,
  answers,
  setAnswers,
  recommendationSelected,
  setRecommendationSelected,
  onBack,
  onGeneratePlan,
  onSkipAI,
}) {
  const [clearConfirmationOpen, setClearConfirmationOpen] = useState(false);
  const [missingDetailsOpen, setMissingDetailsOpen] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [generationError, setGenerationError] = useState("");

  const reviewEditPlan = async () => {
    if (!isProfessionalBriefingComplete(answers)) {
      setMissingDetailsOpen(true);
      return;
    }

    setGenerationError("");
    setIsGeneratingPlan(true);

    try {
      const response = await fetch("/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName: project.name, briefing: answers }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || typeof result?.plan !== "string") {
        throw new Error(
          result?.error || "FrameAI could not generate an edit plan right now. Please try again.",
        );
      }

      const generatedAt = new Date().toISOString();
      onGeneratePlan({
        ...project,
        briefing: { ...answers },
        recommendationUsed: recommendationSelected,
        guidanceStatus: "available",
        editPlan: result.plan,
        planModel: result.model,
        planGeneratedAt: generatedAt,
        history: [
          ...(project.history || []),
          { type: "plan-generated", at: generatedAt, model: result.model },
        ],
      });
    } catch (error) {
      setGenerationError(
        error instanceof Error
          ? error.message
          : "FrameAI could not generate an edit plan right now. Please try again.",
      );
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const toggleRecommendation = () => {
    if (recommendationSelected) {
      setClearConfirmationOpen(true);
      return;
    }

    setAnswers(createRecommendedProfessionalBriefing());
    setRecommendationSelected(true);
    setGenerationError("");
  };

  const clearForm = () => {
    setAnswers(createEmptyProfessionalBriefing());
    setRecommendationSelected(false);
    setGenerationError("");
    setClearConfirmationOpen(false);
  };

  const continueWithoutAI = () => {
    const skippedAt = new Date().toISOString();
    onSkipAI({
      ...project,
      briefing: { ...answers },
      recommendationUsed: recommendationSelected,
      guidanceStatus: "skipped-incomplete",
      guidanceSkipReason: "missing-or-incomplete-details",
      guidanceSkippedAt: skippedAt,
      history: [
        ...(project.history || []),
        {
          type: "guidance-skipped",
          at: skippedAt,
          reason: "missing-or-incomplete-details",
          mode: "professional",
        },
      ],
    });
  };

  return (
    <section className="mx-auto max-w-2xl">
      <button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back</button>
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode · 1 of 2</p>
        <h2 className="mt-2 text-2xl font-black">Let&apos;s shape your edit</h2>
        <p className="mt-2 text-sm leading-6 text-gray-500">Complete every detail for AI guidance, or continue without the guide.</p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full w-1/2 rounded-full bg-[#047857]" /></div>
        <div className="mt-6 flex flex-col gap-4">
          {PROFESSIONAL_QUESTIONS.map(({ key, title, hint }) => (
            <label key={key} className="rounded-2xl border border-gray-100 bg-[#FDFBF7] p-4">
              <span className="text-sm font-bold">{title}</span>
              <span className="mt-1 block text-xs leading-5 text-gray-500">{hint}</span>
              <input
                required
                aria-required="true"
                disabled={isGeneratingPlan}
                maxLength={1000}
                value={answers[key] ?? ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [key]: event.target.value }))}
                placeholder="Recommend for me"
                className="mt-3 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#047857]"
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-xs leading-5 text-[#047857]"><AlertCircle size={18} className="shrink-0" /> FrameAI uses these answers to create your plan. Your video stays in this browser and is not analyzed.</div>
        {generationError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm leading-5 text-red-700">{generationError}</p>}
        {isGeneratingPlan && <p role="status" className="mt-4 text-sm text-gray-500">FrameAI is preparing your edit plan…</p>}
        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={toggleRecommendation}
            disabled={isGeneratingPlan}
            className="self-start rounded-2xl border border-[#047857] px-4 py-3 text-sm font-bold text-[#047857]"
          >
            {recommendationSelected ? "Clear" : "Recommend for Me"}
          </button>
          <button
            type="button"
            onClick={reviewEditPlan}
            disabled={isGeneratingPlan}
            aria-busy={isGeneratingPlan}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-70"
          >
            Review edit plan <ChevronRight size={17} />
          </button>
        </div>
      </div>

      {clearConfirmationOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="clear-briefing-title" className="w-full max-w-sm rounded-2xl border border-gray-100 bg-white p-5 shadow-2xl">
            <h3 id="clear-briefing-title" className="text-lg font-black">Clear project details?</h3>
            <p className="mt-2 text-sm leading-6 text-gray-600">This will erase every answer in the form. Do you want to continue?</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setClearConfirmationOpen(false)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600">Cancel</button>
              <button type="button" onClick={clearForm} className="rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white">Clear form</button>
            </div>
          </section>
        </div>
      )}

      {missingDetailsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="missing-details-title" className="relative w-full max-w-md overflow-hidden rounded-2xl border border-gray-100 bg-white p-5 shadow-2xl sm:p-6">
            <svg aria-hidden="true" viewBox="0 0 48 48" className="pointer-events-none absolute right-4 top-4 size-12 text-[#D4AF37]/35" fill="none">
              <circle cx="24" cy="24" r="19" stroke="currentColor" strokeWidth="2" />
              <circle cx="17.5" cy="19" r="1.5" fill="currentColor" />
              <circle cx="30.5" cy="19" r="1.5" fill="currentColor" />
              <path d="M16 33c2.2-4.1 5-6.1 8-6.1s5.8 2 8 6.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <h3 id="missing-details-title" className="pr-14 text-lg font-black">A few details are still needed</h3>
            <p className="mt-3 text-sm leading-6 text-red-700">Our Frame AI will not be able to actively or passively guide users without the above details to feed our AI, so it can&apos;t help guide you.</p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setMissingDetailsOpen(false)} className="self-start rounded-xl border border-gray-200 px-3 py-2.5 text-xs font-bold text-gray-600">Go Back</button>
              <button type="button" onClick={continueWithoutAI} className="rounded-xl bg-[#047857] px-3 py-2.5 text-xs font-bold text-white">Continue to editor anyway without AI guide</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

function ProfessionalPlan({ project, onBack, onApprove }) {
  return (
    <section className="mx-auto max-w-3xl">
      <button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Edit briefing</button>
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Review before editing</p><h2 className="mt-2 text-2xl font-black">Your edit direction</h2></div><Lightbulb className="text-[#D4AF37]" /></div>
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">FrameAI generated this plan from your project details. The source video itself was not uploaded or analyzed.</div>
        <div className="mt-5 rounded-2xl border border-gray-100 bg-[#FDFBF7] p-4 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-400">Gemini edit plan</p>
          <div className="mt-3 whitespace-pre-wrap text-sm leading-7 text-gray-700">{project.editPlan}</div>
        </div>
        <button type="button" onClick={onApprove} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#047857] py-3.5 text-sm font-bold text-white">Approve plan and open editor <ChevronRight size={17} /></button>
      </div>
    </section>
  );
}

function ProfessionalEditor({ project, guideOpen, setGuideOpen, guideStep, setGuideStep, onBack, onComplete }) {
  const [editorOpened, setEditorOpened] = useState(false);
  const [guidanceInfoOpen, setGuidanceInfoOpen] = useState(false);
  const guidanceUnavailable = project.guidanceStatus === "skipped-incomplete";
  const source = useMemo(() => URL.createObjectURL(project.file), [project.file]);
  useEffect(() => () => URL.revokeObjectURL(source), [source]);
  const steps = ["Choose the strongest opening moment", "Shape the main sequence", "Review the final payoff"];
  const guideButton = !guidanceUnavailable && (
    <button type="button" onClick={() => setGuideOpen((open) => !open)} className="flex items-center gap-2 rounded-xl border border-[#047857] px-3 py-2 text-xs font-bold text-[#047857]"><Lightbulb size={15} /> Step-by-Step Guide</button>
  );
  const guidePanel = guideOpen && !guidanceUnavailable && (
    <aside className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex items-start gap-3"><Lightbulb className="mt-0.5 shrink-0 text-[#047857]" size={18} /><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-[#047857]">Guide step {guideStep + 1} of {steps.length}</p><h3 className="mt-1 font-bold">{steps[guideStep]}</h3><p className="mt-1 text-xs leading-5 text-gray-600">The actual editor control is not connected yet. Experiment freely, then mark this guidance step complete when the engine can report the action.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setGuideStep((step) => Math.min(step + 1, steps.length - 1))} className="rounded-xl bg-[#047857] px-3 py-2 text-xs font-bold text-white">Mark guidance complete</button><button type="button" onClick={() => setGuideOpen(false)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600">Skip / edit manually</button></div></div></div></aside>
  );

  if (!editorOpened) {
    return (
      <section className="mx-auto max-w-4xl">
        <div className="mb-4 flex items-center justify-between gap-3"><button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Home</button><span className="text-xs font-semibold text-amber-600">Professional draft · not rendered</span></div>
        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            {guidanceUnavailable ? (
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => setGuidanceInfoOpen((open) => !open)} aria-expanded={guidanceInfoOpen} className="flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-left text-gray-500">
                  <Lightbulb className="shrink-0 text-gray-400" size={22} />
                  <span><span className="block text-sm font-bold">AI guidance unavailable</span><span className="mt-1 block text-xs leading-5">Required project details were not supplied.</span></span>
                </button>
                {guidanceInfoOpen && <p role="status" className="mt-2 rounded-xl bg-gray-50 p-3 text-xs leading-5 text-gray-600"><Info size={14} className="mr-1 inline-block align-[-2px]" />Project details were not filled in, so AI guidance is unavailable for this project.</p>}
              </div>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                <Lightbulb className="shrink-0 text-[#D4AF37]" size={22} />
                <div><h2 className="text-sm font-black text-gray-900">Workspace Reserved</h2><p className="mt-1 text-xs leading-5 text-gray-600">Your project is ready to open.</p></div>
              </div>
            )}
            {guideButton}
          </div>
          {guidePanel}
          <button type="button" onClick={() => setEditorOpened(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#047857] px-3 py-2 text-xs font-bold text-white">Open Editor <ChevronRight size={15} /></button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl">
      <div className="mb-4 flex items-center justify-between gap-3"><button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Home</button><span className="text-xs font-semibold text-amber-600">Professional draft · not rendered</span></div>
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode editor</p><h2 className="mt-1 truncate text-xl font-black">{project.name}</h2></div>{guideButton}</div>
        <div className="mt-5 overflow-hidden rounded-2xl bg-gray-950"><video src={source} controls playsInline className="aspect-video w-full" /></div>
        <div className="mt-5 rounded-2xl border border-dashed border-[#047857]/30 bg-emerald-50/40 p-5 text-center"><Sparkles className="mx-auto text-[#047857]" size={22} /><h3 className="mt-2 font-bold">Editing workspace reserved</h3><p className="mt-1 text-xs leading-5 text-gray-500">Real trimming, effects, transitions and rendering will connect here when the video engine is added.</p></div>
        <details className="mt-4 rounded-xl border border-gray-100 px-3 py-2 text-xs text-gray-500">
          <summary className="cursor-pointer font-semibold">Workspace details</summary>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 leading-5">
            <p><span className="font-semibold text-gray-700">Timeline:</span> Reserved</p>
            <p><span className="font-semibold text-gray-700">Tools:</span> Ready to connect</p>
            <p className="break-all"><span className="font-semibold text-gray-700">Project ID:</span> {project.id}</p>
          </div>
        </details>
        {guidePanel}
        <button type="button" onClick={onComplete} disabled className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gray-100 py-3 text-sm font-bold text-gray-400" title="Available after a real edit is completed"><Check size={17} /> Complete edit unavailable until editor is connected</button>
      </div>
    </section>
  );
}

function ProfessionalSaved({ projects, onOpen, onRemove, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode</p><h2 className="mt-1 text-2xl font-black">Saved projects</h2></div><span className="text-xs font-semibold text-gray-400">{projects.length} project{projects.length === 1 ? "" : "s"}</span></div>{projects.length === 0 ? <div className="mt-5 rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center"><Bookmark className="mx-auto text-gray-300" size={30} /><h3 className="mt-3 font-bold">No Professional projects yet</h3><p className="mt-1 text-sm text-gray-500">A genuinely completed project can be saved here after the editor is connected.</p></div> : <div className="mt-5 flex flex-col gap-3">{projects.map((project) => <article key={project.id} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm"><div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-950 text-white"><video src={URL.createObjectURL(project.file)} muted className="size-full object-cover" /></div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold">{project.name}</h3><p className="mt-1 text-xs text-gray-400">Professional Mode · {project.status}</p><p className="mt-1 text-[10px] text-gray-400">Last modified {project.modified}</p></div><button type="button" onClick={() => onOpen(project)} className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-[#047857]">Open</button><button type="button" onClick={() => onRemove(project.id)} aria-label={`Remove ${project.name}`} className="rounded-xl p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button></article>)}</div>}</section>;
}

function ProfessionalInventory({ projects, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode</p><h2 className="mt-2 text-2xl font-black">Inventory</h2><p className="mt-2 text-sm leading-6 text-gray-500">Only genuinely analysed FrameCraft projects can become eligible submissions. No rewards are awarded in this preview.</p>{projects.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-gray-200 p-8 text-center"><ListChecks className="mx-auto text-gray-300" size={30} /><h3 className="mt-3 font-bold">No eligible submissions</h3><p className="mt-1 text-sm text-gray-500">Complete an edit, link an export and finish analysis to populate Inventory.</p></div> : <div className="mt-5 flex flex-col gap-3">{projects.map((project) => <div key={project.id} className="rounded-2xl border border-gray-100 p-4"><div className="flex items-center justify-between gap-3"><p className="font-bold">{project.name}</p><span className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-bold text-gray-500">Pending validation</span></div></div>)}</div>}</div></section>;
}

function ProfessionalAnalytics({ records, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode</p><h2 className="mt-2 text-2xl font-black">Analytics</h2>{records.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-gray-200 p-8 text-center"><TrendingUp className="mx-auto text-gray-300" size={30} /><h3 className="mt-3 font-bold">Analytics will grow with your edits</h3><p className="mt-1 text-sm leading-6 text-gray-500">Complete and analyse Professional projects to see rating, plan-execution, independence and guide-usage trends. No fabricated history is shown.</p></div> : <div className="mt-5 grid gap-3 sm:grid-cols-2">{[["Completed edits", records.length], ["Analysed edits", records.filter((record) => record.analysis).length], ["Guide usage", records.reduce((total, record) => total + (record.guideStepsCompleted || 0), 0)], ["Plan execution", "Pending"]].map(([label, value]) => <div key={label} className="rounded-2xl bg-gray-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-gray-400">{label}</p><p className="mt-2 text-2xl font-black">{value}</p></div>)}</div>}</div></section>;
}

export default function App() {
  const hasPaidSubscription = false;
  const [claimedSlots] = useState(0);
  const [assignedSpot] = useState(null);
  const [isClaimConfirmationOpen, setIsClaimConfirmationOpen] = useState(false);
  const [isTrialConfirmationOpen, setIsTrialConfirmationOpen] = useState(false);
  const [trialEndsAt, setTrialEndsAt] = useState(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [totalSlots] = useState(5000);
  const [mediaType, setMediaType] = useState("video");
  const [pollVote, setPollVote] = useState(null);
  const [screen, setScreen] = useState("home");
  const [activeTab, setActiveTab] = useState("Home");
  const [selectedFile, setSelectedFile] = useState(null);
  const [currentProject, setCurrentProject] = useState(null);
  const [familyProjects, setFamilyProjects] = useState([]);
  const [professionalProjects, setProfessionalProjects] = useState([]);
  const [professionalRecords, setProfessionalRecords] = useState([]);
  const [currentProfessionalProject, setCurrentProfessionalProject] = useState(null);
  const [professionalAnswers, setProfessionalAnswers] = useState(createEmptyProfessionalBriefing);
  const [recommendationSelected, setRecommendationSelected] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideStep, setGuideStep] = useState(0);
  const professionalProjectCounter = useRef(0);
  const [isKnowMoreOpen, setIsKnowMoreOpen] = useState(false);
  const [isSeatLimitInfoOpen, setIsSeatLimitInfoOpen] = useState(false);
  const [toast, setToast] = useState("");
  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };
  const startFamilyCreate = () => {
    setSelectedFile(null);
    setScreen("family-picker");
  };
  const startProfessionalCreate = () => {
    setSelectedFile(null);
    setScreen("professional-picker");
  };
  const continueToProfessionalBriefing = (file) => {
    professionalProjectCounter.current += 1;
    const project = {
      id: `professional-${Date.now()}-${professionalProjectCounter.current}`,
      name: file.name,
      file,
      status: "Briefing ready",
      modified: new Date().toLocaleString(),
      source: { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified },
      history: [{ type: "import", at: new Date().toISOString(), mode: "professional" }],
      planVersion: 0,
    };
    setCurrentProfessionalProject(project);
    setProfessionalAnswers(createEmptyProfessionalBriefing());
    setRecommendationSelected(false);
    setGuideOpen(false);
    setGuideStep(0);
    setScreen("professional-briefing");
  };
  const approveProfessionalPlan = (project) => {
    const approvedAt = new Date().toISOString();
    const version = (project.planVersion || 0) + 1;
    const approvedProject = {
      ...project,
      status: "Approved plan",
      planVersion: version,
      approvedPlan: {
        version,
        source: "gemini",
        model: project.planModel,
        content: project.editPlan,
        approvedAt,
      },
      history: [
        ...(project.history || []),
        { type: "plan-approved", at: approvedAt, mode: "professional" },
      ],
    };
    setCurrentProfessionalProject(approvedProject);
    setScreen("professional-editor");
  };
  const continueToEditor = (file) => {
    const project = {
      id: `${file.name}-${file.lastModified}`,
      name: file.name,
      file,
      status: "Editable draft",
      modified: new Date().toLocaleDateString(),
    };
    setCurrentProject(project);
    setScreen("editor");
  };
  const saveProject = (project) => {
    const savedProject = {
      ...project,
      savedAt: new Date(),
    };
    setFamilyProjects((projects) => [
      savedProject,
      ...projects.filter((item) => item.id !== project.id),
    ]);
    setCurrentProject(savedProject);
    setScreen("family-saved");
    notify("Family project saved");
  };
  const openProject = (project) => {
    setCurrentProject(project);
    setScreen("editor");
  };
  const removeProject = (id) => {
    if (
      window.confirm(
        "Remove this Family project? This only removes it from this session.",
      )
    )
      setFamilyProjects((projects) =>
        projects.filter((project) => project.id !== id),
      );
  };
  const removeProfessionalProject = (id) => {
    if (window.confirm("Remove this Professional project? This only removes it from this session.")) setProfessionalProjects((projects) => projects.filter((project) => project.id !== id));
  };
  useEffect(() => {
    if (trialEndsAt === null) return undefined;
    const intervalId = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [trialEndsAt]);

  useEffect(() => {
    if (screen !== "home") return;
    const targetId = navigationItems.find((item) => item.label === activeTab)?.target;
    if (targetId) {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (activeTab === "Home") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [activeTab, screen, mediaType]);

  const trialSecondsRemaining = trialEndsAt
    ? Math.max(0, Math.floor((trialEndsAt - currentTime) / 1000))
    : null;
  const trialCountdown =
    trialSecondsRemaining === null
      ? null
      : [
          Math.floor(trialSecondsRemaining / 86400),
          Math.floor((trialSecondsRemaining % 86400) / 3600),
          Math.floor((trialSecondsRemaining % 3600) / 60),
          trialSecondsRemaining % 60,
        ]
          .map((part) => String(part).padStart(2, "0"))
          .join(":");

  const claim = () => setIsClaimConfirmationOpen(true);
  const confirmClaim = () =>
    notify("Payment verification is unavailable in this preview. No spot has been reserved.");
  const confirmTrial = () => {
    const startedAt = Date.now();
    setTrialEndsAt(startedAt + 4 * 24 * 60 * 60 * 1000);
    setCurrentTime(startedAt);
    setIsTrialConfirmationOpen(false);
  };
  const isFounder = hasPaidSubscription && !(trialSecondsRemaining > 0);
  return (
    <div className="min-h-screen app-background pb-24 font-sans text-gray-900">
      <main className="mx-auto max-w-4xl px-4 py-5 sm:px-6">
        <header className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-[#047857] text-white shadow-sm">
              <Aperture size={23} />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#047857]">
                Creator workspace
              </p>
              <h1 className="text-lg font-black tracking-tight">
                FrameCraft Stage-1
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Open profile"
              onClick={() => notify("Profile area is ready for the next phase")}
            >
              <FounderAvatar isFounder={isFounder} assignedSpot={assignedSpot} />
            </button>
          </div>
        </header>
        {screen === "home" && (
          <HomeScreen
            {...{
              onCreate: startFamilyCreate,
              onSaved: () => setScreen("family-saved"),
              onKnowMore: () => setIsKnowMoreOpen(true),
              onSeatLimitInfo: () => setIsSeatLimitInfoOpen(true),
              onStartTrial: () => setIsTrialConfirmationOpen(true),
              trialCountdown,
              mediaType,
              setMediaType,
              pollVote,
              setPollVote,
              claimedSlots,
              totalSlots,
              onClaim: claim,
              professionalActions: {
                Create: startProfessionalCreate,
                Saved: () => setScreen("professional-saved"),
                Inventory: () => setScreen("professional-inventory"),
                Analytics: () => setScreen("professional-analytics"),
              },
            }}
          />
        )}
        {screen === "family-picker" && (
          <VideoPicker
            onSelected={setSelectedFile}
            onCancel={() => setScreen("home")}
          />
        )}
        {screen === "professional-picker" && (
          <VideoPicker
            mode="Professional"
            onSelected={setSelectedFile}
            onCancel={() => setScreen("home")}
          />
        )}
        {(screen === "family-picker" || screen === "professional-picker") && selectedFile && (
          <div className="fixed inset-0 z-40 overflow-y-auto app-background px-4 py-6">
            <VideoConfirmation
              file={selectedFile}
              mode={screen === "professional-picker" ? "Professional" : "Family"}
              onContinue={screen === "professional-picker" ? continueToProfessionalBriefing : continueToEditor}
              onCancel={() => setSelectedFile(null)}
            />
          </div>
        )}
        {screen === "professional-briefing" && currentProfessionalProject && (
          <ProfessionalBriefing
            project={currentProfessionalProject}
            answers={professionalAnswers}
            setAnswers={setProfessionalAnswers}
            recommendationSelected={recommendationSelected}
            setRecommendationSelected={setRecommendationSelected}
            onBack={() => setScreen("professional-picker")}
            onGeneratePlan={(project) => { setCurrentProfessionalProject(project); setScreen("professional-plan"); }}
            onSkipAI={(project) => { setCurrentProfessionalProject(project); setScreen("professional-editor"); }}
          />
        )}
        {screen === "professional-plan" && currentProfessionalProject && (
          <ProfessionalPlan
            project={currentProfessionalProject}
            onBack={() => setScreen("professional-briefing")}
            onApprove={() => approveProfessionalPlan(currentProfessionalProject)}
          />
        )}
        {screen === "professional-editor" && currentProfessionalProject && (
          <ProfessionalEditor
            project={currentProfessionalProject}
            guideOpen={guideOpen}
            setGuideOpen={setGuideOpen}
            guideStep={guideStep}
            setGuideStep={setGuideStep}
            onBack={() => setScreen("home")}
            onComplete={() => setScreen("professional-completion")}
          />
        )}
        {screen === "professional-saved" && (
          <ProfessionalSaved projects={professionalProjects} onOpen={(project) => { setCurrentProfessionalProject(project); setScreen("professional-editor"); }} onRemove={removeProfessionalProject} onBack={() => setScreen("home")} />
        )}
        {screen === "professional-inventory" && <ProfessionalInventory projects={professionalRecords.filter((project) => project.inventoryEligible)} onBack={() => setScreen("home")} />}
        {screen === "professional-analytics" && <ProfessionalAnalytics records={professionalRecords} onBack={() => setScreen("home")} />}
        {screen === "professional-completion" && (
          <section className="mx-auto max-w-2xl rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#047857]">Professional Mode</p><h2 className="mt-2 text-2xl font-black">Finish your edit</h2><p className="mt-2 text-sm leading-6 text-gray-500">Completion-dependent actions stay unavailable until the real editor can establish a completed render.</p><div className="mt-5 grid gap-3 sm:grid-cols-2"><button type="button" disabled className="rounded-2xl bg-gray-100 py-3 text-sm font-bold text-gray-400">Analyse My Edit</button><button type="button" disabled className="rounded-2xl border border-gray-200 py-3 text-sm font-bold text-gray-400">Skip Analysis</button></div><button type="button" onClick={() => setScreen("professional-editor")} className="mt-4 w-full rounded-2xl border border-[#047857] py-3 text-sm font-bold text-[#047857]">Return to editor</button></section>
        )}
        {screen === "editor" && currentProject && (
          <EditorWorkspace
            project={currentProject}
            onBack={() => setScreen("home")}
            onSave={saveProject}
            onExport={() =>
              notify("Export will be enabled with the video engine")
            }
          />
        )}
        {screen === "family-saved" && (
          <SavedFamily
            projects={familyProjects}
            onOpen={openProject}
            onRemove={removeProject}
            onBack={() => setScreen("home")}
          />
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-100 bg-white/95 px-3 py-2 shadow-[0_-8px_25px_rgba(28,25,23,.08)] backdrop-blur">
        <div className="mx-auto grid max-w-4xl grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setScreen("home")}
            aria-current={screen === "home" ? "page" : undefined}
            className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 transition hover:bg-gray-50 hover:text-[#047857] ${screen === "home" ? "text-[#047857]" : "text-gray-500"}`}
          >
            <Home size={17} />
            <span className="text-[10px] font-bold uppercase">Home</span>
          </button>
          <button
            type="button"
            onClick={() => setIsKnowMoreOpen(true)}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-gray-500 transition hover:bg-gray-50 hover:text-[#047857]"
          >
            <Info size={17} />
            <span className="text-[10px] font-bold uppercase">Resources</span>
          </button>
          <button
            type="button"
            onClick={() => notify("AI workspace is ready for the next phase")}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-gray-500 transition hover:bg-gray-50 hover:text-[#047857]"
          >
            <Sparkles size={17} />
            <span className="text-[10px] font-bold uppercase">AI</span>
          </button>
          <button
            type="button"
            onClick={() => notify("Settings area is ready for the next phase")}
            className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-gray-500 transition hover:bg-gray-50 hover:text-[#047857]"
          >
            <Settings size={17} />
            <span className="text-[10px] font-bold uppercase">Settings</span>
          </button>
        </div>
      </nav>
      {isClaimConfirmationOpen && (
        <ClaimConfirmation
          spotNumber={Math.min(claimedSlots + 1, totalSlots)}
          onClose={() => setIsClaimConfirmationOpen(false)}
          onKnowMore={() => {
            setIsClaimConfirmationOpen(false);
            setIsKnowMoreOpen(true);
          }}
          onConfirm={confirmClaim}
        />
      )}
      {isTrialConfirmationOpen && (
        <Modal
          trial
          onClose={() => setIsTrialConfirmationOpen(false)}
          onStartTrial={confirmTrial}
          claimedSlots={claimedSlots}
          totalSlots={totalSlots}
        />
      )}
      {isSeatLimitInfoOpen && (
        <SeatLimitInfoModal onClose={() => setIsSeatLimitInfoOpen(false)} />
      )}
      {isKnowMoreOpen && (
        <Modal
          onClose={() => setIsKnowMoreOpen(false)}
          onClaim={() => {
            setIsKnowMoreOpen(false);
            claim();
          }}
          claimedSlots={claimedSlots}
          totalSlots={totalSlots}
        />
      )}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-gray-900 px-4 py-2 text-xs font-semibold text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
