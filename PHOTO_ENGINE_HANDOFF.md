# FrameCraft Handoff — 2026-12-08

## Completed tonight

### Shared Video Engine
- Family and Professional still open the same `/studio/` video engine through `src/components/StudioEditor.jsx`.
- Mobile editor host is now full-screen when an editor is open; the marketing header and bottom navigation are hidden on editor screens.
- Studio header gains a mobile `Library` toggle. Projects and media open as a full-height overlay, then close automatically after opening a project.
- Mobile timeline, preview, controls and touch targets received focused responsive CSS.
- Studio palette now uses FrameCraft green `#065F46` and metallic gold `#C5A46D` tokens, including the Studio theme color.
- Existing export/render/audio behavior was not rewritten.

### Photo Engine
New independent stills module under `src/photo/`:
- `contracts/photo-project.ts` — project schema, aspect presets, assets, image layers, transform/adjustment settings, text layers.
- `core/photo-project.ts` — create project, change aspect/background, add/remove/order image layers, framing, color adjustments, text layers, validation.
- `core/photo-media.ts` — local image import and dimension probing.
- `storage/photo-store.ts` — separate IndexedDB database (`framecraft-photo`) for photo projects and source image blobs.
- `render/photo-renderer.ts` — shared preview/export filter math and canvas PNG renderer.
- `app/use-photo-workspace.ts` — open/create/save/delete, debounced local autosave, image import, PNG export orchestration.
- `features/PhotoEngine.tsx` — mobile-first gallery and editor UI.
- `styles/photo-engine.css` — green/gold FrameCraft treatment, responsive stage, tool tabs, layer strip and export controls.

Photo workflow available in the UI:
- Create a project in 4:5, 1:1, 9:16, 16:9 or 3:4.
- Import one or more local images.
- Reorder/remove image layers.
- Frame layers with zoom, position, rotation and opacity.
- Adjust brightness, contrast, saturation and warmth.
- Add/edit/place/style/delete text layers.
- Change canvas background and aspect ratio.
- Save locally in IndexedDB and reopen saved projects.
- Export the composed project as PNG.

### Root integration
- `src/App.jsx` now hosts the Photo Engine from the Photo tab:
  - Create → new photo project.
  - Saved → local photo gallery.
- Editor screens render full-bleed instead of nested inside the marketing page.
- Video and photo editors share the same green/gold FrameCraft visual language.
- AI remains outside both editors and is still optional/Professional-only.

### Verification
- `npm --prefix studio run typecheck` — passed.
- `npm --prefix studio test` — 130 tests passed, including 6 new Photo Engine tests.
- `npm run build` — passed for the main app and the Studio app.

## Still remaining

### Must verify in a real browser
- Video: iframe handoff, media import, preview, trim/split, multitrack overlays/audio, transition midpoint, cancellation, exported MP4 duration/sync.
- Photo: actual image import, stage drag/control behavior, IndexedDB reopen, PNG download and exported composition.
- Mobile touch behavior on a physical small screen (Library overlay, timeline scrolling, photo controls).
- Chrome Console/Network evidence for any runtime-only failure.

### Photo Engine next phase
- Crop/straighten and freeform layer positioning directly on the stage.
- More text controls (font choices, background plate, line height, shadow presets).
- Templates/presets and photo filters/LUT-style looks.
- Multi-page/carousel projects.
- Project cover thumbnails and search/sort.
- JPEG/WebP export options and size presets.
- Optional AI actions later, only when launched from Professional Mode and never required for core photo editing.

### Video Engine next phase
- Finish browser-level P0 export verification with real media.
- Continue remaining planned engine work after the P0 export path is confirmed.
- Add further mobile polish only after real-device observations; no unverified behavior is claimed complete.

## Notes
- No existing project files were reset, cleaned, stashed or committed.
- Export/render logic was preserved; only mobile navigation and presentation were changed.
- Temporary proxy diagnostics were not revisited.
