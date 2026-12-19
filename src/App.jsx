import { useState, useRef, useEffect, useMemo } from "react";
import FrameAI from "./components/FrameAI";
import StudioEditor from "./components/StudioEditor";
import Generator2D from "./components/Generator2D";
import { PhotoEngine } from "./photo/features/PhotoEngine";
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
  FileVideo,
  Grid2X2,
  Heart,
  Home,
  Image,
  Info,
  LockKeyhole,
  Play,
  Plus,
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
  isProfessionalBriefingComplete,
  PROFESSIONAL_BRIEFING_FIELDS,
  PROFESSIONAL_QUESTIONS,
} from "./professionalBriefing.js";

const UPI_INTENT_URL = "";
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
  ["FrameAI Assistant", "Standard Guidance", "FrameAi X.2.7 Engine"],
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
      <div className="flex size-11 items-center justify-center rounded-full border-2 border-[#3A3F8C] bg-white text-[#1725FF]">
        <CircleUserRound size={23} strokeWidth={1.7} />
      </div>
      {isFounder && (
        <span
          aria-label={assignedSpot ? `Assigned spot ${assignedSpot}` : "Early Founder badge"}
          className="absolute -bottom-1 -left-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-[#1725FF] text-[9px] font-black text-white shadow-sm"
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
      <div className="relative w-full max-w-sm rounded-2xl border border-[#3A3F8C] bg-[#1A1B4B] p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close confirmation"
          className="absolute right-3 top-3 rounded-full p-1 text-gray-400 hover:bg-white/10 hover:text-white"
        >
          <X size={17} strokeWidth={1.5} />
        </button>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[#1725FF]">
          You&apos;re one step away!
        </p>
        <h2
          id="claim-confirmation-title"
          className="mt-3 text-lg font-black text-white"
        >
          Your next phase starts here.
        </h2>
        <p className="mt-3 text-sm leading-6 text-gray-300">
          Join the first generation of FrameCraft creators and be part of what
          we&apos;re building.
        </p>
        <p className="mt-3 text-sm leading-6 text-gray-300">
          Early founders keep their ₹30 price forever. Even as FrameCraft
          introduces better features and higher-priced future plans, your founder
          price will never increase.
        </p>
        <p className="mt-4 text-[10px] font-bold uppercase tracking-wider text-gray-500">
          Next available spot — not reserved
        </p>
        <div className="mx-auto mt-2 flex size-20 items-center justify-center rounded-full border-2 border-[#1725FF] bg-[#1725FF]/10 text-2xl font-black text-[#1725FF]">
          #{spotNumber}
        </div>
        <button
          type="button"
          onClick={onKnowMore}
          className="mt-4 rounded-2xl border border-[#1725FF] px-5 py-3 text-sm font-bold text-[#1725FF] hover:bg-[#1725FF]/10"
        >
          Know More
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="mt-4 flex w-full items-center justify-center rounded-2xl bg-[#1725FF] py-3.5 text-sm font-bold text-white shadow-lg hover:bg-[#2532FF]"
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
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#1A1B4B] p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="seat-limit-info-title" className="text-lg font-black text-white">
            How the 5,000 Seat Limit Works:
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seat limit information"
            className="shrink-0 rounded-full p-2 text-gray-500 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>
        <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-6 text-gray-300">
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
      className="surface-panel flex min-h-20 flex-col items-center justify-center gap-2 rounded-2xl p-2 text-xs font-bold text-white shadow-sm transition hover:border-[#1725FF] hover:bg-[#1A1B4B]/80 active:scale-[.98]"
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
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-[2rem] border border-[#3A3F8C] bg-[#1A1B4B] p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[.18em] text-[#1725FF]">
              Stage 1 · Early access
            </p>
            <h2
              id="welcome-title"
              className="text-2xl font-black text-white"
            >
              Welcome, Creator!
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-full p-2 text-gray-500 hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-5 text-sm leading-6 text-gray-300">
          Welcome to FrameCraft—a video editor built with powerful creator
          features. We are currently in Stage 1, and full ecosystem features are
          actively being developed. Further advanced features will unlock after
          reaching 5,000 subscribers.
        </p>
        <div className="mt-5 rounded-2xl border border-[#1725FF]/40 bg-[#1725FF]/10 p-4">
          <h3 className="font-bold text-white">Early Founder Advantage</h3>
          <p className="mt-1 text-sm leading-6 text-gray-300">
            Joining right now gives you a massive advantage. If you buy the ₹30
            Introductory Subscription, your price is locked at ₹30 forever.
            Later developed stages will be significantly more expensive for new
            users (e.g., ₹169), but early founders will never pay more.
          </p>
        </div>
        <p className="mt-5 text-sm leading-6 text-gray-300">
          <strong className="text-white">Badge & Spot Counter:</strong> As an
          Early Founder, you also earn a Unique Circular Founder Badge that you
          can set on your profile photo. Secure your seat now to become
          subscriber{" "}
          <strong className="text-[#1725FF]">
            #{claimedSlots.toLocaleString()} / {totalSlots.toLocaleString()}
          </strong>
          !
        </p>
        <div className="mt-5 overflow-hidden rounded-2xl border border-[#3A3F8C]">
          <div className="grid grid-cols-[1.15fr_1fr_1fr] bg-[#0A0A2C] px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-gray-500">
            <span>Feature</span>
            <span>Freemium</span>
            <span className="text-[#1725FF]">₹30 subscription</span>
          </div>
          {COMPARISON_ROWS.map(([feature, free, paid]) => (
            <div
              key={feature}
              className="grid grid-cols-[1.15fr_1fr_1fr] gap-2 border-t border-[#3A3F8C] px-3 py-3 text-[11px] leading-4"
            >
              <span className="font-semibold text-white">{feature}</span>
              <span className="text-gray-500">{free}</span>
              <span className="font-semibold text-[#1725FF]">{paid}</span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={trial ? onStartTrial : onClaim}
          className="mt-6 flex w-full items-center justify-center rounded-2xl bg-[#1725FF] py-3.5 text-sm font-bold text-white shadow-lg hover:bg-[#2532FF]"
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
        `Please choose a video file. Photos are not supported in ${mode} Create.`,
      );
      return;
    }
    onSelected(file);
  };
  return (
    <section className="mx-auto max-w-2xl surface-panel p-5 shadow-xl sm:p-7">
      <button
        type="button"
        onClick={onCancel}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-gray-500"
      >
        <ArrowLeft size={17} /> Back
      </button>
      <div className="flex size-14 items-center justify-center rounded-2xl bg-[#1725FF]/10 text-[#1725FF]">
        <Upload size={26} />
      </div>
      <h2 className="mt-5 text-2xl font-black text-white">Create a {mode} video</h2>
      <p className="mt-2 text-sm leading-6 text-gray-400">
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
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl accent-button py-3.5 text-sm font-bold"
      >
        <FileVideo size={18} /> Choose video
      </button>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#961212]/20 p-3 text-xs font-semibold text-red-400"
        >
          {error}
        </p>
      )}
      <p className="mt-4 text-center text-xs text-gray-500">
        Supported by your browser: MP4, WebM, MOV and other video formats.
      </p>
    </section>
  );
}

function VideoConfirmation({ file, onContinue, onCancel, mode = "Family", onPlanWithAi }) {
  const source = URL.createObjectURL(file);
  useEffect(() => () => URL.revokeObjectURL(source), [source]);
  return (
    <section className="mx-auto max-w-2xl surface-panel p-5 shadow-xl sm:p-7">
      <button
        type="button"
        onClick={onCancel}
        className="mb-6 flex items-center gap-2 text-sm font-bold text-gray-500"
      >
        <ArrowLeft size={17} /> Choose another
      </button>
      <div className="overflow-hidden rounded-2xl bg-[#0A0A2C]">
        <video
          src={source}
          controls
          playsInline
          className="aspect-video w-full"
        />
      </div>
      <div className="mt-5 flex items-start gap-3">
        <div className="mt-1 rounded-lg bg-[#22C55E]/10 p-2 text-[#22C55E]">
          <Check size={16} />
        </div>
        <div className="min-w-0">
          <h2 className="font-black text-white">Ready to edit</h2>
          <p className="mt-1 truncate text-sm text-gray-400">{file.name}</p>
          <p className="mt-1 text-xs text-gray-500">
            {(file.size / 1024 / 1024).toFixed(1)} MB · {mode} Mode project
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onContinue(file)}
        className="mt-6 w-full rounded-2xl accent-button py-3.5 text-sm font-bold"
      >
        Continue to editor
      </button>
      {onPlanWithAi && (
        <button
          type="button"
          onClick={() => onPlanWithAi(file)}
          className="mt-3 w-full rounded-2xl outline-button py-3 text-sm font-bold hover:bg-[#1725FF]/10"
        >
          Plan with FrameAI first (optional)
        </button>
      )}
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
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">
            Family Mode
          </p>
          <h2 className="mt-1 text-2xl font-black text-white">Saved projects</h2>
        </div>
        <span className="text-xs font-semibold text-gray-400">
          {projects.length} project{projects.length === 1 ? "" : "s"}
        </span>
      </div>
      {projects.length === 0 ? (
        <div className="mt-5 surface-panel p-10 text-center">
          <Bookmark className="mx-auto text-gray-500" size={30} />
          <h3 className="mt-3 font-bold text-white">No Family projects yet</h3>
          <p className="mt-1 text-sm text-gray-500">
            Create a video to see saved editable projects here.
          </p>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-3">
          {projects.map((project) => (
            <article
              key={project.id}
              className="surface-panel flex items-center gap-3 p-3 shadow-lg"
            >
              <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0A0A2C] text-white">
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
                <h3 className="truncate text-sm font-bold text-white">{project.name}</h3>
                <p className="mt-1 text-xs text-gray-400">
                  Family Mode · {project.status}
                </p>
                <p className="mt-1 text-[10px] text-gray-500">
                  Saved {project.savedAt.toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpen(project)}
                className="rounded-xl bg-[#1725FF]/10 px-3 py-2 text-xs font-bold text-[#1725FF] hover:bg-[#1725FF]/20"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => onRemove(project.id)}
                aria-label={`Remove ${project.name}`}
                className="rounded-xl p-2 text-gray-400 hover:bg-red-500/10 hover:text-red-400"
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
  onPhotoCreate,
  onPhotoSaved,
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
  onOpen2DAnimation,
}) {
  const progress = Math.min(100, Math.round((claimedSlots / totalSlots) * 100));
  const [frameAiToast, setFrameAiToast] = useState("");
  const showFrameAiToast = () => {
    setFrameAiToast("Preserved for later");
    window.setTimeout(() => setFrameAiToast(""), 2000);
  };
  return (
    <>
      <section className="surface-panel p-5 shadow-xl sm:p-6">
        <div className="flex items-center justify-between">
          <span className="bg-[#1725FF]/10 text-[#1725FF] rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest">
            <span>Stage 1 Founding Offer</span>
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#1725FF]">
              ₹30 forever
            </span>
            <button
              type="button"
              onClick={onSeatLimitInfo}
              aria-label="Learn about the 5,000 seat limit"
              className="flex size-6 items-center justify-center rounded-full text-gray-500 transition hover:bg-white/10 hover:text-[#1725FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1725FF]"
            >
              <Info size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-3xl font-black tracking-tight sm:text-4xl text-white">
              Build before launch.
            </p>
            <p className="mt-1 max-w-md text-sm text-gray-400">
              Join the first {totalSlots.toLocaleString()} creators shaping
              FrameCraft.
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-black text-[#1725FF]">
              {claimedSlots.toLocaleString()}{" "}
              <span className="text-xs font-medium text-gray-500">
                / {totalSlots.toLocaleString()}
              </span>
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              subscribers claimed
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#3A3F8C]">
          <div
            className="h-full rounded-full bg-[#1725FF]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onClaim}
            className="accent-button order-1 w-full rounded-2xl py-3.5 text-sm font-bold uppercase tracking-wide shadow-lg"
          >
            CLAIM MY SPOT — JUST ₹30 →
          </button>
          {trialCountdown ? (
            <div
              role="timer"
              aria-label={`Free trial time remaining ${trialCountdown}`}
              className="order-2 rounded-2xl border border-[#3A3F8C] bg-[#0A0A2C] py-3 text-center text-sm font-bold tabular-nums text-gray-300"
            >
              {trialCountdown}
            </div>
          ) : (
            <button
              type="button"
              onClick={onStartTrial}
              className="order-2 rounded-2xl outline-button py-3 text-sm font-bold"
            >
              Start Free Trial — 4 Days
            </button>
          )}
        </div>
      </section>
      <section className="mt-6">
        <div className="flex gap-1 rounded-full bg-[#3A3F8C] p-1">
          {[
            ["video", "Video"],
            ["photo", "Photo"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={mediaType === id}
              onClick={() => setMediaType(id)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-sm font-bold ${mediaType === id ? "accent-button shadow" : "text-gray-500 hover:text-white"}`}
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
            <div id="family-mode" className="surface-panel p-5 shadow-xl scroll-mt-4">
              <h2 className="font-black text-white">Family Mode</h2>
              <p className="mt-1 text-xs text-gray-500">
                Simple and fast. Make a video in a few taps.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <ActionButton icon={Plus} label="Create" onClick={onCreate} />
                <ActionButton icon={Bookmark} label="Saved" onClick={onSaved} />
              </div>
            </div>
            <div id="professional-mode" className="surface-panel p-5 shadow-xl scroll-mt-4">
              <h2 className="font-black text-white">Professional Mode</h2>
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
            <section className="surface-panel p-5 shadow-xl scroll-mt-4">
              <h2 className="font-black text-white">FrameAI Studio</h2>
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                {["Clipping", "2-D Animation", "AI Video Maker"].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => label === "2-D Animation" && onOpen2DAnimation()}
                    className="surface-panel flex min-h-20 items-center justify-center rounded-2xl p-2 text-center text-xs font-bold text-white shadow-sm transition hover:border-[#1725FF] hover:bg-[#1A1B4B]/80 active:scale-[.98]"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={showFrameAiToast}
                className="surface-panel mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl p-3 text-sm font-bold text-white shadow-sm transition hover:border-[#1725FF] hover:bg-[#1A1B4B]/80 active:scale-[.98]"
              >
                Analytics
              </button>
              {frameAiToast && (
                <p role="status" className="mt-2 text-center text-xs font-semibold text-[#1725FF]">
                  {frameAiToast}
                </p>
              )}
            </section>
          </>
        ) : (
          <div className="surface-panel p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-black text-white">Photo Engine</h2>
                <p className="mt-1 text-xs text-gray-500">
                  A separate local stills workspace with framing, color and text.
                </p>
              </div>
              <span className="status-chip status-chip-accent">Local</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <ActionButton icon={Plus} label="Create" onClick={onPhotoCreate} />
              <ActionButton icon={Bookmark} label="Saved" onClick={onPhotoSaved} />
            </div>
          </div>
        )}
      </section>
      <section className="mt-6 surface-panel p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-white">Community Poll</h2>
          <span className="status-chip status-chip-accent">Free for everyone</span>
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
              className={`flex items-center gap-3 rounded-2xl border px-3 py-3 text-left text-xs ${
                pollVote === option
                  ? "border-[#1725FF] bg-[#1725FF]/10 font-bold"
                  : "border-[#3A3F8C] text-gray-400"
              }`}
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                  pollVote === option
                    ? "border-[#1725FF] bg-[#1725FF] text-white"
                    : "border-gray-600"
                }`}
              >
                {pollVote === option && <Check size={12} />}
              </span>
              {option}
            </button>
          ))}
        </div>
      </section>
      <section id="shop" className="surface-panel-elevated relative mt-6 overflow-hidden p-6 text-white shadow-2xl">
        <div className="pointer-events-none select-none blur-[2px] opacity-50">
          <div className="flex gap-3">
            <div className="h-20 flex-1 rounded-2xl bg-[#1725FF]/60" />
            <div className="h-20 flex-1 rounded-2xl bg-[#7C3AED]/60" />
            <div className="h-20 flex-1 rounded-2xl bg-white/20" />
          </div>
          <div className="mt-4 h-3 w-2/3 rounded bg-white/20" />
          <div className="mt-2 h-3 w-1/2 rounded bg-white/10" />
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 text-center">
          <LockKeyhole size={22} className="text-[#1725FF] mb-2" />
          <h2 className="text-xl font-black">
            Shop <span className="text-[#1725FF]">(Coming Soon)</span>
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

  const hasBriefingText = PROFESSIONAL_BRIEFING_FIELDS.some(
    (key) => (answers[key] ?? "").trim().length > 0,
  );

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
      <div className="surface-panel p-5 shadow-xl sm:p-7">
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">Professional Mode · 1 of 2</p>
        <h2 className="mt-2 text-2xl font-black text-white">Let&apos;s shape your edit</h2>
        <p className="mt-2 text-sm leading-6 text-gray-400">Complete every detail for AI guidance, or continue without the guide.</p>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#3A3F8C]"><div className="h-full w-1/2 rounded-full bg-[#1725FF]" /></div>
        <div className="mt-6 flex flex-col gap-4">
          {PROFESSIONAL_QUESTIONS.map(({ key, title, hint }) => (
            <label key={key} className="rounded-2xl border border-[#3A3F8C] bg-[#0A0A2C] p-4">
              <span className="text-sm font-bold text-white">{title}</span>
              <span className="mt-1 block text-xs leading-5 text-gray-500">{hint}</span>
              <input
                required
                aria-required="true"
                disabled={isGeneratingPlan}
                maxLength={1000}
                value={answers[key] ?? ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [key]: event.target.value }))}
                placeholder="Recommend for me"
                className="mt-3 w-full styled-input outline-none focus:border-[#1725FF]"
              />
            </label>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#1725FF]/10 p-4 text-xs leading-5 text-[#1725FF]"><AlertCircle size={18} className="shrink-0" /> FrameAI uses these answers to create your plan. Your video stays in this browser and is not analyzed.</div>
        {generationError && <p role="alert" className="mt-4 rounded-xl bg-[#961212]/20 p-3 text-sm leading-5 text-red-400">{generationError}</p>}
        {isGeneratingPlan && <p role="status" className="mt-4 text-sm text-gray-500">FrameAI is preparing your edit plan…</p>}
        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setClearConfirmationOpen(true)}
            disabled={isGeneratingPlan || !hasBriefingText}
            className="self-start outline-button px-4 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={reviewEditPlan}
            disabled={isGeneratingPlan}
            aria-busy={isGeneratingPlan}
            className="flex w-full items-center justify-center gap-2 rounded-2xl accent-button py-3.5 text-sm font-bold disabled:cursor-wait disabled:opacity-70"
          >
            Review edit plan <ChevronRight size={17} />
          </button>
        </div>
      </div>

      {clearConfirmationOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="clear-briefing-title" className="w-full max-w-sm surface-panel-elevated p-5">
            <h3 id="clear-briefing-title" className="text-lg font-black text-white">Are you sure you want to delete all text?</h3>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setClearConfirmationOpen(false)} className="outline-button px-4 py-2.5 text-sm font-semibold">Cancel</button>
              <button type="button" onClick={clearForm} className="danger-button px-4 py-2.5 text-sm font-bold">Confirm</button>
            </div>
          </section>
        </div>
      )}

      {missingDetailsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="missing-details-title" className="relative w-full max-w-md overflow-hidden surface-panel-elevated p-5 sm:p-6">
            <svg aria-hidden="true" viewBox="0 0 48 48" className="pointer-events-none absolute right-4 top-4 size-12 text-[#1725FF]/35" fill="none">
              <circle cx="24" cy="24" r="19" stroke="currentColor" strokeWidth="2" />
              <circle cx="17.5" cy="19" r="1.5" fill="currentColor" />
              <circle cx="30.5" cy="19" r="1.5" fill="currentColor" />
              <path d="M16 33c2.2-4.1 5-6.1 8-6.1s5.8 2 8 6.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <h3 id="missing-details-title" className="pr-14 text-lg font-black text-white">A few details are still needed</h3>
            <p className="mt-3 text-sm leading-6 text-red-400">Our Frame AI will not be able to actively or passively guide users without the above details to feed our AI, so it can&apos;t help guide you.</p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setMissingDetailsOpen(false)} className="self-start outline-button px-3 py-2.5 text-xs font-bold">Go Back</button>
              <button type="button" onClick={continueWithoutAI} className="accent-button px-3 py-2.5 text-xs font-bold">Continue to editor anyway without AI guide</button>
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
      <div className="surface-panel p-5 shadow-xl sm:p-7">
        <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">Review before editing</p><h2 className="mt-2 text-2xl font-black text-white">Your edit direction</h2></div><Lightbulb className="text-[#1725FF]" /></div>
        <div className="mt-4 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-4 text-xs leading-5 text-amber-900">FrameAI generated this plan from your project details. The source video itself was not uploaded or analyzed.</div>
        <div className="mt-5 surface-panel p-4 sm:p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Gemini edit plan</p>
          <div className="mt-3 whitespace-pre-wrap text-sm leading-7 text-gray-300">{project.editPlan}</div>
        </div>
        <button type="button" onClick={onApprove} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl accent-button py-3.5 text-sm font-bold">Approve plan and open editor <ChevronRight size={17} /></button>
      </div>
    </section>
  );
}

function ProfessionalSaved({ projects, onOpen, onRemove, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="flex items-end justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">Professional Mode</p><h2 className="mt-1 text-2xl font-black text-white">Saved projects</h2></div><span className="text-xs font-semibold text-gray-400">{projects.length} project{projects.length === 1 ? "" : "s"}</span></div>{projects.length === 0 ? <div className="mt-5 surface-panel p-10 text-center"><Bookmark className="mx-auto text-gray-500" size={30} /><h3 className="mt-3 font-bold text-white">No Professional projects yet</h3><p className="mt-1 text-sm text-gray-500">A genuinely completed project can be saved here after the editor is connected.</p></div> : <div className="mt-5 flex flex-col gap-3">{projects.map((project) => <article key={project.id} className="surface-panel flex items-center gap-3 p-3 shadow-lg"><div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#0A0A2C] text-white"><video src={URL.createObjectURL(project.file)} muted className="size-full object-cover" /></div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold text-white">{project.name}</h3><p className="mt-1 text-xs text-gray-400">Professional Mode · {project.status}</p><p className="mt-1 text-[10px] text-gray-500">Last modified {project.modified}</p></div><button type="button" onClick={() => onOpen(project)} className="rounded-xl bg-[#1725FF]/10 px-3 py-2 text-xs font-bold text-[#1725FF] hover:bg-[#1725FF]/20">Open</button><button type="button" onClick={() => onRemove(project.id)} aria-label={`Remove ${project.name}`} className="rounded-xl p-2 text-gray-400 hover:bg-red-500/10 hover:text-red-400"><Trash2 size={17} /></button></article>)}</div>}</section>;
}

function ProfessionalInventory({ projects, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="surface-panel p-5 shadow-xl sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">Professional Mode</p><h2 className="mt-2 text-2xl font-black text-white">Inventory</h2><p className="mt-2 text-sm leading-6 text-gray-500">Only genuinely analysed FrameCraft projects can become eligible submissions. No rewards are awarded in this preview.</p>{projects.length === 0 ? <div className="mt-6 surface-panel p-8 text-center"><ListChecks className="mx-auto text-gray-500" size={30} /><h3 className="mt-3 font-bold text-white">No eligible submissions</h3><p className="mt-1 text-sm text-gray-500">Complete an edit, link an export and finish analysis to populate Inventory.</p></div> : <div className="mt-5 flex flex-col gap-3">{projects.map((project) => <div key={project.id} className="surface-panel p-4"><div className="flex items-center justify-between gap-3"><p className="font-bold text-white">{project.name}</p><span className="status-chip status-chip-muted">Pending validation</span></div></div>)}</div>}</div></section>;
}

function ProfessionalAnalytics({ records, onBack }) {
  return <section className="mx-auto max-w-3xl"><button type="button" onClick={onBack} className="mb-5 flex items-center gap-2 text-sm font-bold text-gray-500"><ArrowLeft size={17} /> Back to workspace</button><div className="surface-panel p-5 shadow-xl sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1725FF]">Professional Mode</p><h2 className="mt-2 text-2xl font-black text-white">Analytics</h2>{records.length === 0 ? <div className="mt-6 surface-panel p-8 text-center"><TrendingUp className="mx-auto text-gray-500" size={30} /><h3 className="mt-3 font-bold text-white">Analytics will grow with your edits</h3><p className="mt-1 text-sm leading-6 text-gray-500">Complete and analyse Professional projects to see rating, plan-execution, independence and guide-usage trends. No fabricated history is shown.</p></div> : <div className="mt-5 grid gap-3 sm:grid-cols-2">{[["Completed edits", records.length], ["Analysed edits", records.filter((record) => record.analysis).length], ["Guide usage", records.reduce((total, record) => total + (record.guideStepsCompleted || 0), 0)], ["Plan execution", "Pending"]].map(([label, value]) => <div key={label} className="surface-panel p-4"><p className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</p><p className="mt-2 text-2xl font-black text-white">{value}</p></div>)}</div>}</div></section>;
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
  const createProfessionalProject = (file) => {
    professionalProjectCounter.current += 1;
    return {
      id: `professional-${Date.now()}-${professionalProjectCounter.current}`,
      name: file.name,
      file,
      status: "Editable draft",
      modified: new Date().toLocaleString(),
      source: { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified },
      history: [{ type: "import", at: new Date().toISOString(), mode: "professional" }],
      planVersion: 0,
    };
  };
  const continueToProfessionalEditor = (file) => {
    setCurrentProfessionalProject(createProfessionalProject(file));
    setProfessionalAnswers(createEmptyProfessionalBriefing());
    setRecommendationSelected(false);
    setScreen("professional-editor");
  };
  const continueToProfessionalBriefing = (file) => {
    setCurrentProfessionalProject({ ...createProfessionalProject(file), status: "Briefing ready" });
    setProfessionalAnswers(createEmptyProfessionalBriefing());
    setRecommendationSelected(false);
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
    notify("Family project saved");
  };
  const saveProfessionalProject = (project) => {
    const savedProject = {
      ...project,
      savedAt: new Date(),
      modified: new Date().toLocaleString(),
    };
    setProfessionalProjects((projects) => [
      savedProject,
      ...projects.filter((item) => item.id !== project.id),
    ]);
    setCurrentProfessionalProject(savedProject);
    notify("Professional project saved");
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

  return (
    <div className="min-h-screen app-background flex flex-col">
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-[#3A3F8C] bg-[#1A1B4B]/90 backdrop-blur-lg px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-[#1725FF]/20 text-[#1725FF]">
            <Aperture size={18} />
          </div>
          <span className="text-xl font-black text-white tracking-tight">FrameCraft</span>
        </div>
        <nav className="hidden md:flex items-center gap-1" role="tablist" aria-label="Main navigation">
          {navigationItems.map((item) => (
            <button
              key={item.label}
              type="button"
              role="tab"
              aria-selected={activeTab === item.label}
              onClick={() => setActiveTab(item.label)}
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold transition ${
                activeTab === item.label
                  ? "accent-button"
                  : "text-gray-400 hover:text-white hover:bg-white/5"
              }`}
            >
              <item.icon size={16} /> {item.label}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <FounderAvatar isFounder={hasPaidSubscription} assignedSpot={assignedSpot} />
          <button
            type="button"
            onClick={claim}
            className="hidden sm:flex items-center gap-2 rounded-2xl accent-button px-4 py-2 text-sm font-bold"
          >
            <LockKeyhole size={14} /> ₹30 Forever
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
        {screen === "home" && (
          <HomeScreen
            onCreate={startFamilyCreate}
            onSaved={() => setScreen("family-saved")}
            onKnowMore={() => setIsKnowMoreOpen(true)}
            onPhotoCreate={() => setScreen("photo-create")}
            onPhotoSaved={() => setScreen("photo-saved")}
            onSeatLimitInfo={() => setIsSeatLimitInfoOpen(true)}
            onStartTrial={() => setIsTrialConfirmationOpen(true)}
            trialCountdown={trialCountdown}
            mediaType={mediaType}
            setMediaType={setMediaType}
            pollVote={pollVote}
            setPollVote={setPollVote}
            claimedSlots={claimedSlots}
            totalSlots={totalSlots}
            onClaim={claim}
            professionalActions={{
              Create: startProfessionalCreate,
              Saved: () => setScreen("professional-saved"),
              Inventory: () => setScreen("professional-inventory"),
              Analytics: () => setScreen("professional-analytics"),
            }}
            onOpen2DAnimation={() => setScreen("generator-2d")}
          />
        )}

        {screen === "family-picker" && (
          <VideoPicker
            onSelected={continueToEditor}
            onCancel={() => setScreen("home")}
            mode="Family"
          />
        )}

        {screen === "professional-picker" && (
          <VideoPicker
            onSelected={continueToProfessionalEditor}
            onCancel={() => setScreen("home")}
            mode="Professional"
            onPlanWithAi={continueToProfessionalBriefing}
          />
        )}

        {screen === "professional-briefing" && (
          <ProfessionalBriefing
            project={currentProfessionalProject}
            answers={professionalAnswers}
            setAnswers={setProfessionalAnswers}
            recommendationSelected={recommendationSelected}
            setRecommendationSelected={setRecommendationSelected}
            onBack={() => setScreen("professional-picker")}
            onGeneratePlan={setCurrentProfessionalProject}
            onSkipAI={continueToProfessionalEditor}
          />
        )}

        {screen === "professional-plan" && (
          <ProfessionalPlan
            project={currentProfessionalProject}
            onBack={() => setScreen("professional-briefing")}
            onApprove={approveProfessionalPlan}
          />
        )}

        {screen === "professional-editor" && (
          <StudioEditor
            project={currentProfessionalProject}
            mode="professional"
            onBack={() => setScreen("professional-picker")}
            onSave={saveProfessionalProject}
          />
        )}

        {screen === "editor" && (
          <StudioEditor
            project={currentProject}
            mode="family"
            onBack={() => setScreen("home")}
            onSave={saveProject}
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

        {screen === "professional-saved" && (
          <ProfessionalSaved
            projects={professionalProjects}
            onOpen={(project) => {
              setCurrentProfessionalProject(project);
              setScreen("professional-editor");
            }}
            onRemove={removeProfessionalProject}
            onBack={() => setScreen("home")}
          />
        )}

        {screen === "professional-inventory" && (
          <ProfessionalInventory
            projects={professionalProjects.filter((p) => p.approvedPlan)}
            onBack={() => setScreen("home")}
          />
        )}

        {screen === "professional-analytics" && (
          <ProfessionalAnalytics
            records={professionalRecords}
            onBack={() => setScreen("home")}
          />
        )}

        {screen === "photo-create" && (
          <PhotoEngine
            mode="create"
            onBack={() => setScreen("home")}
            onSave={(project) => {
              const savedProject = { ...project, savedAt: new Date() };
              setFamilyProjects((projects) => [savedProject, ...projects.filter((p) => p.id !== project.id)]);
              setScreen("photo-saved");
            }}
          />
        )}

        {screen === "photo-saved" && (
          <PhotoEngine
            mode="saved"
            projects={familyProjects.filter((p) => p.isPhoto)}
            onBack={() => setScreen("home")}
            onOpen={(project) => {
              setCurrentProject(project);
              setScreen("photo-create");
            }}
            onRemove={(id) => setFamilyProjects((projects) => projects.filter((p) => p.id !== id))}
          />
        )}

        {screen === "generator-2d" && (
          <Generator2D
            onBack={() => setScreen("home")}
            onSave={(project) => {
              setCurrentProfessionalProject(project);
              setScreen("professional-editor");
            }}
          />
        )}

        {isKnowMoreOpen && (
          <Modal
            onClose={() => setIsKnowMoreOpen(false)}
            onClaim={confirmClaim}
            onStartTrial={confirmTrial}
            claimedSlots={claimedSlots}
            totalSlots={totalSlots}
          />
        )}

        {isTrialConfirmationOpen && (
          <Modal
            onClose={() => setIsTrialConfirmationOpen(false)}
            onClaim={confirmClaim}
            onStartTrial={confirmTrial}
            claimedSlots={claimedSlots}
            totalSlots={totalSlots}
            trial
          />
        )}

        {isSeatLimitInfoOpen && (
          <SeatLimitInfoModal onClose={() => setIsSeatLimitInfoOpen(false)} />
        )}

        {toast && (
          <div
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-[#1A1B4B] px-4 py-3 text-sm font-semibold text-white shadow-2xl border border-[#3A3F8C]"
            role="status"
            aria-live="polite"
          >
            {toast}
          </div>
        )}
      </main>
    </div>
  );
}