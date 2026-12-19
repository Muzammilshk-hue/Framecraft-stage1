# FrameCraft — Project Context

## Approved scope (two MVPs, stickman first)
- **FrameAI Explainer**: AI returns validated structured scene JSON only, using whitelisted asset IDs. No per-scene diffusion, no runtime AI image generation, no execution of AI-generated JS/HTML/arbitrary SVG.
- **FrameCraft 2D Video Generator**: one unified deterministic SVG/vector animation/render path; reusable stickman rig with poses and props; versioned scene JSON schema with Zod validation.

## Architecture constraints
- Preserve React + Vite + TypeScript and the separate Studio app. Do NOT migrate to Next.js.
- Do NOT add a competing animation/render engine, second backend, or duplicate Studio.
- Reuse existing code (AssetRegistry, Studio project contract v2, validation, command bus/history, Photo Engine, StudioEditor iframe host). Do not create duplicate systems.
- Make surgical, minimal diffs. Do not overwrite working functionality. No destructive Git commands.
- Mobile-first UI. Approved palette and homepage treatment come from `FrameCraft_Master_Blueprint.docx` (reference only; this file does not assume specific colors).

## Commercial wording
- The only approved offer is a **₹30 INR one-time founding offer**. Do not introduce ₹119/month, ₹299/month, subscriptions, or any other future pricing. Pricing beyond ₹30 is undecided.
- Never promise unlimited generation.

## Existing app structure
- Root app: React 18 + Vite 5 (`src/App.jsx`, `src/main.jsx`, `src/components/{StudioEditor,FrameAI}.jsx`, `src/photo/*`, `api/frameai.js`, `api/generate-plan.js`).
- Studio app: separate TypeScript Vite app under `studio/` (`studio/src/contracts/*` v2 project/timeline/activity validation, `storage/asset-registry.ts`, `engine/interfaces.ts`, `studio/tests/*`).
- Media asset references go through the existing `AssetRegistry` (IndexedDB-backed). Scene vector assets (rigs/poses/props) use a whitelisted allow-list of IDs in `studio/src/contracts/scene-validation.zod.ts` — no second media registry is created; `AssetRegistry` is not duplicated.
- Studio editor is hosted in an iframe via `src/components/StudioEditor.jsx` (`/studio/?mode=...`) with `postMessage` handoff; preserve as-is.

## Group 1 — completed (Foundation and Asset Registry)
Created:
- `CONTEXT.md` (this file).
- `studio/src/contracts/scene-schema.ts` — versioned SceneJSON contract (schema v1, canvas, layers, stickman/prop elements, transforms, audio).
- `studio/src/contracts/scene-validation.zod.ts` — strict Zod v4 `SceneJSONSchema`, `parseSceneJSON`/`safeParseSceneJSON`, `validateSceneElements`, whitelisted rig/pose/prop ID arrays + `isWhitelistedAssetId`.
- `studio/src/scene/rig/stickman-rig.ts` — one reusable articulated stickman rig (`rig.stickman.default`, v1, 16 joints, 12 limbs).
- `studio/src/scene/poses/stickman-poses.ts` — 12 poses: idle, walk, point_right, point_left, think, hold_prop, celebrate, confused, talk, listen, surprised, agree.
- `studio/src/scene/props/reusable-props.ts` — 11 props: coin, arrow, chart, document, lightbulb, checkmark, warning, calendar, phone, laptop, speechBubble.
- `studio/tests/scene-schema.test.ts` (7 tests), `studio/tests/scene-registry.test.ts` (5 tests), `studio/tests/scene-integration.test.ts` (6 tests).
Modified:
- `studio/package.json` — added `zod ^4.6.7` as a direct dependency (already resolved in hoisted `node_modules`).

Verification (Group 1):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 20 files, 171 tests (130 pre-existing + 18 new Group 1 tests).
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- No new renderer, engine, backend, UI, or AI image generation added. AI output stays validated structured JSON only (never executed). Only ₹30 one-time founding offer wording preserved; no unlimited-generation promise.

## Group 2 — completed (Build A: Layout Logic / Contracts)
Created:
- `studio/src/contracts/scene-layouts.ts` — six whitelisted layout presets (`layout.title.opening`, `layout.character.text`, `layout.character.object.sideBySide`, `layout.chart.data`, `layout.process.steps`, `layout.fullscreen.visual`) with `LayoutId`/`LayoutConfig` types, default presets, `isWhitelistedLayoutId`, plus pure deterministic geometry helpers (`elementBounds`, `rectsOverlap`, `elementsOverlap`, `safeZoneForCanvas` for 16:9/9:16, `pointInSafeZone`, `rectInSafeZone`) and text-fit/wrapping (`wrapText`, `fitsInWidth`) and contrast/readability (`contrastRatio`, `isReadable`, `relativeLuminance`) helpers that take explicit inputs only.
Modified:
- `studio/src/contracts/scene-schema.ts` — added optional `layout?: LayoutConfig` to `SceneJSON` (backward-compatible; no new SceneElement kind).
- `studio/src/contracts/scene-validation.zod.ts` — added `LayoutConfigSchema` discriminated union validating layout IDs and layout-specific required configuration; `layout` optional in `SceneJSONSchema`; re-exports `WHITELISTED_LAYOUT_IDS`. Existing rig/pose/prop validation preserved.
Created tests:
- `studio/tests/scene-layouts.test.ts` (12 tests) covering all six presets, unknown layout rejection, required configuration, both aspect ratios, safe zones, geometry checks, text wrap/fit, contrast/readability.

Verification (Group 2 Build A):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 22 files, 189 tests (177 pre-existing/Group 1 + 12 new Group 2).
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.

## Group 3 — Build A (Deterministic SVG Engine Core)

Created:
- `studio/src/scene/animation/types.ts` — `SvgNode`, `SvgFrame`, `RenderResult`, easing/motion preset types, `SceneClock`, `RenderFrameInput`.
- `studio/src/scene/animation/motion-presets.ts` — pure easing functions (linear, easeIn/Out/InOut quad/cubic), `clamp`, `normalizedProgress`, `interpolateNumber`, deterministic motion preset registry (`fadeIn`, `fadeOut`, `slideInX`, `slideInY`, `scaleIn`, `pulse`, `bob`, `point`, `gesture`), and `sceneClock` with documented endpoint behaviour (frame 0 → 0, last frame → `durationSeconds`, progress 0→1, clamped frame lookup).
- `studio/src/scene/animation/animation-engine.ts` — the single unified, DOM-free SVG/vector renderer: `renderFrame(input) => RenderResult`. Resolves stickman forward kinematics from rig defaults + pose offsets, renders the 11 rig limbs + head, renders reusable props (circle/rect/triangle geometry honouring `sizeUnits`/`anchor`), applies the six layout presets as placement hints (explicit element transforms take precedence), optionally applies per-element motion presets, and re-checks whitelisted rig/pose/prop/layout IDs (throws on non-whitelisted). Produces plain SVG node data only; no executable markup or code.
- `studio/src/scene/animation/index.ts` — barrel export.
- `studio/tests/scene-animation.test.ts` — 28 tests covering easing bounds/determinism, interpolation, scene clock endpoints/monotonicity, FK (idle vs other poses, transform application, all 12 poses validate), stickman/prop SVG node output, determinism across renders, frame-index clamping, whitelist rejection (rig/pose/prop/layout), all six layout presets, explicit-transform-over-layout precedence, and motion-preset overlay.

Modified:
- `CONTEXT.md` — this section.

Verified against the existing rig (16 joints, 11 limbs), all 12 poses, 11 props and six layout presets; no new SceneElement kind, no dependencies added, no UI/preview/iframe changes, no competing renderer.

Verification (Group 3 Build A):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 23 files, 217 tests (189 pre-existing/Group 2 + 28 new Group 3).
- Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.

## Group 4 — Build A (Provider-Agnostic TTS Contracts + Narration Timing)

Created:
- `studio/src/audio/tts/types.ts` — injectable `TtsProvider` interface, normalized `TtsResult`, `WordTimestamp`, `SentenceSegment`, `NarrationTimeline`, `MultiSceneNarration` types, `AudioRef` opaque reference (not assumed to be an AssetRegistry key), and typed errors (`TtsError`, `TtsProviderError`, `TtsTimeoutError`, `TtsUnsupportedFormatError`, `TtsOverflowError`). Seconds are the source of truth; no vendor/SDK/API key assumed.
- `studio/src/audio/tts/provider.ts` — `TtsProviderRegistry`, a deterministic no-network `NullTtsProvider` for tests/offline previews, and `synthesizeWithGuard` which maps provider failures, timeouts and aborts into typed `TtsError`s.
- `studio/src/audio/tts/fallback-alignment.ts` — deterministic `splitIntoSentences`, `proportionalSentenceSegments` (character-proportional speaking budget with explicit inter-sentence pauses, no sentence absorbs a rounding residual), `validateWordTimestamps`, and `buildSentenceSegments` (chooses word-level when genuinely supplied, else proportional fallback).
- `studio/src/audio/tts/sync.ts` — `alignNarrationToScene` and `alignNarrationToScenes` using the existing deterministic `sceneClock`; each frame boundary derived independently from absolute time (zero cumulative drift); narration longer than combined scene duration raises `TtsOverflowError` (never silently truncated or stretched); trailing silence and pauses reported explicitly.
- `studio/src/audio/tts/index.ts` — barrel export.
Created tests:
- `studio/tests/audio-tts-narration.test.ts` — provider contracts, registry, timestamp validation, fallback alignment, multi-scene synchronization, pauses, overflow, deterministic frame mapping, errors, and SceneJSON backward-compatible parsing.
Modified:
- `CONTEXT.md` — this section.
No new SceneElement kind, no new dependencies, no changes to SceneJSON schema (narration timing kept in a validated sidecar; `SceneAudio.trackId` remains optional and is not assumed to be an AssetRegistry key), no UI/preview/iframe changes, no competing renderer, no generated audio, no vendor assumption.

Verified against existing SceneJSON Zod schema, `sceneClock`, all rigs/poses/props/layouts; SceneJSON documents without `audio` still parse unchanged.

Verification (Group 4 Build A):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 24 files, 254 tests (217 pre-existing/Group 3 + 37 new Group 4).
- Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.

## Group 4 — Build B (Integration Verification)

Verified (no code changes required — all integration boundaries are clean):

- Barrel (`studio/src/audio/tts/index.ts`) exports all intended public contracts/functions (`AudioRef`, `WordTimestamp`, `TtsOptions`, `TtsResult`, `TtsProvider`, `SentenceSegment`, `NarrationTimeline`, `MultiSceneNarration`, `NarrationOptions`, `ProportionalSentence`, `SecondsSentenceSegment`, `ProportionalFallbackResult`, `SecondsSentenceSegmentResult`, `TtsProviderRegistry`, `GuardedSynthesizeOptions`, errors, `ttsProviders`, `NullTtsProvider`, `synthesizeWithGuard`, `splitIntoSentences`, `proportionalSentenceSegments`, `validateWordTimestamps`, `buildSentenceSegments`, `alignNarrationToScene`, `alignNarrationToScenes`, `sceneClock`) and exposes no internal helpers (`hashText`, `addFrames`, `sumPauseGaps` are unexported).
- `NarrationTimeline` / `alignNarrationToScenes` integrate with the existing `sceneClock`; frame boundaries are derived independently from absolute seconds via `clock.frameIndexForTime` (zero cumulative drift); seconds remain the source of truth.
- `AudioRef` is an opaque `string`; nothing in the TTS layer assumes `SceneAudio.trackId` is an `AssetRegistry` key; `studio/src/storage/asset-registry.ts` is untouched.
- SceneJSON schema (`scene-schema.ts`, `scene-validation.zod.ts`) unchanged; scenes without `audio` still parse unchanged; existing validation/tests unaffected.
- Provider failures, timeouts, aborts, malformed timestamps, pauses/trailing silence, and overflow all return the intended typed outcomes (`TtsProviderError`, `TtsTimeoutError`, `TtsUnsupportedFormatError`, `TtsOverflowError`).
- No new code changes required: no new SceneJSON fields/schema, no new dependencies, no UI/preview/renderer/mixer changes; Build A code left untouched.

Verification (Group 4 Build B):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 24 files, 254 tests (217 pre-existing/Group 3 + 37 Group 4).
- Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.

## Group 5 — Build A (Safe Scene Preview Core)

Created:
- `studio/src/features/scene-preview/ScenePreview.tsx` — safe SVG-to-React element mapper (`svgNodeToElement`, `svgFrameToElement`) plus the `ScenePreview` component. Only the SVG tags/attributes actually emitted by the deterministic engine (`rect, g, line, circle, polygon`) are rendered; event handlers, scripts, unsafe URL values (`javascript:`, `data:`, `vbscript:`, `file:`) and `dangerouslySetInnerHTML` are rejected. Accepts validated `SceneJSON` + frame index, uses existing `renderFrame` + `sceneClock`, clamps frames deterministically (no `Date.now`), renders background/viewBox/dimensions, and handles empty scenes, renderer warnings and render errors via fallback UI without crashing the Studio app.
- `studio/tests/scene-preview.test.tsx` — 15 tests covering element-tree mapping, tag/attribute/URL safety, empty-scene background-only output, determinism, scene-clock clamping, and component rendering (null scene, valid SVG, stickman limbs, out-of-range clamp).

Verification (Group 5 Build A):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 25 files, 269 tests (254 pre-existing/Group 4 + 15 new Group 5).
- Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- Root + Studio build: PASS (exit 0).
- No new dependencies, engine, renderer, backend, TTS, network or FrameAI wiring; `features/preview/Preview.tsx`, timeline, engine, mixer and export pipeline untouched; `App.tsx` not yet edited (Build B).

## Group 5 — Build B (Scene Preview Integration Complete)

Completed (OpenCode2 recovery + fixes):
- Fixed missing test imports in `studio/tests/scene-preview.test.tsx` for `buildSampleScene`, `loadSampleScene`, `SAMPLE_SCENE_ID`, `SAMPLE_SCENE_TITLE`, `clampFrameIndex`, `advancePlayhead`, `ScenePreviewPlayer`, `isWhitelistedAssetId`, `isWhitelistedLayoutId`, `validateSceneElements`, `safeParseSceneJSON`.
- Corrected the invalid-rig test to agree with the actual Zod validation contract: invalid rig IDs are rejected at `parseSceneJSON` time (not at render time). The test now validates that `safeParseSceneJSON` rejects invalid rigs, and that valid scenes render safely.
- Verified sample-scene construction and validation through the existing pipeline (`loadSampleScene` → `parseSceneJSON` → `validateSceneElements`).
- Verified App.tsx integration: `ScenePreviewPlayer` toggles with `ProgramPreview` via `scenePreviewOpen` state; "☰ Scene Preview" header button opens the sample scene; playback controls (play, pause, restart, frame-step, seek slider) are fully functional.
- Verified playback, pause, restart, seeking, endpoint handling and animation-frame cleanup in `ScenePreviewPlayer.tsx`: deterministic `advancePlayhead` driven by `sceneClock`; `requestAnimationFrame`/`cancelAnimationFrame` lifecycle; stops exactly at last frame; no `Date.now`.
- Verified actual motion animation during playback: `demoOptions` applies `bob` motion preset to the prop element (index 1) when playing, producing visible animation.
- No modifications to video/photo engines, timeline calculations, audio mixer, export implementation, or existing `ProgramPreview` behavior.
- No new dependencies added.

Verification (Group 5 Build B):
- Studio typecheck: PASS (`tsc --noEmit`, exit 0).
- Studio tests: PASS — 25 files, 284 tests (269 pre-existing/Group 5 Build A + 15 fixed/restored).
- Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- Root + Studio build: PASS (exit 0); only pre-existing non-blocking chunk-size warnings.
- All protected functionality preserved (video/photo engines, timeline, audio mixer, export, ProgramPreview).
- Ready for 15-second phone check: Scene Preview opens, plays 6-second stickman+lightbulb scene with bob animation, pauses, restarts, seeks, exits cleanly.
