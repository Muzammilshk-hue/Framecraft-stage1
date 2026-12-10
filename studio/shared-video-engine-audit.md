# FrameCraft shared video engine — audit

Date: 2026-12-08

## Architecture rule

Family Mode and Professional Mode must run **one** video engine with the same
editing capabilities. Professional is additive: FrameAI may layer on top later,
but it must never gate standard editing.

### Current wiring

| Layer | File | Role |
| --- | --- | --- |
| Parent editor host | `src/components/StudioEditor.jsx` | Single iframe host used by both modes. Adds `?mode=family` or `?mode=professional`. |
| Family entry | `src/App.jsx` (`screen === "editor"`) | Opens the shared editor with `mode="family"`. |
| Professional entry | `src/App.jsx` (`screen === "professional-editor"`) | Opens the same shared editor with `mode="professional"`. |
| Mode contract | `studio/src/app/editor-mode.ts` | Parses mode. `aiFeaturesEnabled` exists only for future additive AI. |
| Engine | `studio/src/` | Media bin, timeline, editing commands, preview, export, storage. |

Both modes now reach the engine directly. Professional no longer requires an AI
briefing first; **Continue to editor** opens the shared engine, and “Plan with
FrameAI first (optional)” remains an opt-in path.

The engine itself contains no AI dependency. `?mode=` is metadata only and does
not change any standard editing capability.

## Standard engine status

### Working

- Media import for video, audio, and images; dedupe, relink, missing-source
  detection.
- Schema-v2 projects with v1 migration, IndexedDB persistence, autosave,
  recovery and persisted undo/redo history.
- Multitrack timeline (video, overlay, audio): add, move (including across
  tracks), trim start/end, split, merge, duplicate, delete, reorder clips;
  mute, lock, and reorder tracks; snapping, multi-select, zoom.
- Preview of the top visual clip at the playhead, including image clips.
- Export to H.264/AAC MP4 through WebCodecs + mediabunny, streamed to the file
  picker or OPFS, with progress, cancel, and post-write validation.
- Runtime capability and storage diagnostics.

### Constraints still open

These are verified in code, not guesses.

1. **Export is single-source and single-video-track.**
   `studio/src/core/export-adapter.ts` rejects overlay/audio tracks, more than
   one source asset, non-contiguous video clips, and speed changes. This is the
   largest gap between “multitrack editor” and “multitrack export”.
2. **Preview does not composite overlays or mix audio.**
   `studio/src/core/timeline-queries.ts` returns one visual frame (overlay wins);
   `studio/src/features/preview/Preview.tsx` plays only that source. Timeline
   audio tracks are not audible in preview.
3. **Effect, transition, title, transform, crop, opacity, speed, keyframe and
   audio-gain settings are modelled but not editable or rendered.**
   Contracts exist in `studio/src/contracts/studio-project.ts`; the inspector
   (`studio/src/features/inspector/Inspector.tsx`) only exposes track movement
   and clip reordering.
4. **Split/merge are intentionally narrow.**
   `studio/src/core/timeline-edits.ts` blocks split for non-1× speed or
   keyframed clips, and merge for clips with effects/transitions/keyframes or
   differing transform/audio/title settings.
5. **Export settings are not user-configurable.**
   `exportDefaults` exists, but export always caps the long edge at 1280 px and
   derives bitrate automatically (`studio/src/engine/export-video.ts`).

### Audit fixes applied

- Family Mode now uses the exact same `StudioEditor` as Professional; the
  placeholder “Editing workspace reserved” screen was removed.
- Professional Mode opens the shared editor directly; AI planning is optional.
- Fixed iframe reload resend logic so a reloaded Studio session receives the
  project again.
- Fixed the Family picker error string that showed a literal `{mode}`.
- Optimised edit validation: retained activity events are no longer re-parsed on
  every command. The command-bus stress test dropped from ~6.5 s (timeout) to
  ~0.9 s, and the full suite is green.

## Verification

```sh
npm --prefix studio run typecheck   # pass
npm --prefix studio test            # 102 passed
npm --prefix studio run build       # pass
npx vite build                      # pass
```

## Recommended next increments

1. **Multitrack export (P0):** sequential multi-source video, audio-track mixing,
   and overlay compositing. Until this lands, a normal multitrack project can be
   edited but not exported.
2. **Preview parity (P1):** composite overlay frames and play/mix timeline audio.
3. **Inspector controls (P1):** expose the already-modelled transform, crop,
   opacity, speed, audio gain/fades, title, effects and transitions.
4. **Export settings (P2):** wire `exportDefaults` (resolution, frame rate,
   quality, include-audio) into the export UI and encoder.
