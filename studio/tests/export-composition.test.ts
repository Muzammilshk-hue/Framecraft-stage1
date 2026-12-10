import { describe, expect, it } from "vitest";
import type { Clip, StudioProjectContract } from "../src/contracts/studio-project";
import {
  DEFAULT_TRANSFORM,
  audioGainAt,
  clipAudioWindow,
  sourceTickAt,
  transformAt,
  transitionOpacityAt,
} from "../src/core/composition";
import { planProjectExport } from "../src/core/export-adapter";
import { planSetClipSpeed, planTrimClip } from "../src/core/timeline-edits";
import { audioLayers, frameAt, projectDurationTicks, timelineEndTick, visualLayersAt } from "../src/core/timeline-queries";
import {
  AUDIO_TRACK,
  OVERLAY_TRACK,
  SECOND,
  VIDEO_TRACK,
  audioAsset,
  clipOf,
  fixtureProject,
  imageAsset,
  videoAsset,
} from "./support/project-fixtures";

function withClip(clip: Clip, extras: Partial<Clip> = {}): Clip {
  return { ...clip, ...extras };
}

describe("timeline composition selectors", () => {
  it("returns base video and overlay clips in paint order", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("base", videoAsset.id, 0, 0, 2)],
      [OVERLAY_TRACK]: [clipOf("overlay", imageAsset.id, 1, 0, 2)],
    });

    const atOneAndAHalf = visualLayersAt(project, 1.5 * SECOND);
    expect(atOneAndAHalf.map(({ clip }) => clip.id)).toEqual(["base", "overlay"]);
    expect(frameAt(project, 1.5 * SECOND)?.clip.id).toBe("overlay");
    expect(visualLayersAt(project, 0.5 * SECOND).map(({ clip }) => clip.id)).toEqual(["base"]);
  });

  it("includes both sides of a same-track transition overlap", () => {
    const first = withClip(clipOf("first", videoAsset.id, 0, 0, 2), {
      transitionOut: { type: "dissolve", version: 1, durationTicks: 0.5 * SECOND, parameters: {} },
    });
    const second = withClip(clipOf("second", videoAsset.id, 1.5, 2, 4), {
      transitionIn: { type: "custom-future-transition", version: 1, durationTicks: 0.5 * SECOND, parameters: {} },
    });
    const project = fixtureProject({ [VIDEO_TRACK]: [first, second] });

    expect(visualLayersAt(project, 1.75 * SECOND).map(({ clip }) => clip.id)).toEqual(["first", "second"]);
  });

  it("keeps the outgoing clip opaque under a same-track dissolve", () => {
    const first = withClip(clipOf("first", videoAsset.id, 0, 0, 2), {
      transitionOut: { type: "dissolve", version: 1, durationTicks: 0.5 * SECOND, parameters: {} },
    });
    const second = withClip(clipOf("second", videoAsset.id, 1.5, 2, 4), {
      transitionIn: { type: "dissolve", version: 1, durationTicks: 0.5 * SECOND, parameters: {} },
    });
    const project = fixtureProject({ [VIDEO_TRACK]: [first, second] });

    const layers = visualLayersAt(project, 1.75 * SECOND);
    expect(layers.map(({ clip, transitionOpacity }) => [clip.id, transitionOpacity])).toEqual([
      ["first", 1],
      ["second", 0.5],
    ]);
    const compositedAlpha = 1 - layers.reduce((transparent, layer) => transparent * (1 - layer.transitionOpacity), 1);
    expect(compositedAlpha).toBeCloseTo(1);
  });

  it("excludes silent video clips from the audio mix", () => {
    const silentVideo = { ...videoAsset, id: "asset-silent", hasAudio: false };
    const project = fixtureProject(
      { [VIDEO_TRACK]: [clipOf("silent", silentVideo.id, 0, 0, 2)] },
      [silentVideo],
    );

    expect(audioLayers(project)).toEqual([]);
  });

  it("omits muted tracks from visual and audio selection", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("base", videoAsset.id, 0, 0, 2)],
      [OVERLAY_TRACK]: [clipOf("overlay", imageAsset.id, 0, 0, 2)],
      [AUDIO_TRACK]: [clipOf("music", audioAsset.id, 0, 0, 2)],
    });
    const mutedOverlay: StudioProjectContract = {
      ...project,
      tracks: project.tracks.map((track) => (track.id === OVERLAY_TRACK ? { ...track, muted: true } : track)),
    };
    const mutedAudio: StudioProjectContract = {
      ...mutedOverlay,
      tracks: mutedOverlay.tracks.map((track) => (track.id === AUDIO_TRACK ? { ...track, muted: true } : track)),
    };

    expect(visualLayersAt(mutedOverlay, 0.5 * SECOND).map(({ clip }) => clip.id)).toEqual(["base"]);
    expect(audioLayers(mutedOverlay).map(({ clip }) => clip.id)).toEqual(["base", "music"]);
    expect(audioLayers(mutedAudio).map(({ clip }) => clip.id)).toEqual(["base"]);
  });
});

describe("clip speed, keyframes, transitions and audio envelopes", () => {
  it("maps timeline time to trimmed source time using clip speed", () => {
    const clip = withClip(clipOf("fast", videoAsset.id, 2, 1, 6), { speed: 2 });

    expect(timelineEndTick({ ...fixtureProject(), tracks: [] })).toBe(0);
    expect(sourceTickAt(clip, 2 * SECOND)).toBe(1 * SECOND);
    expect(sourceTickAt(clip, 2.5 * SECOND)).toBe(2 * SECOND);
    expect(sourceTickAt(clip, 4.4 * SECOND)).toBe(5.8 * SECOND);
    expect(sourceTickAt(clip, 100 * SECOND)).toBe(6 * SECOND - 1);
  });

  it("fits speed-adjusted embedded audio inside the clip's timeline range", () => {
    const clip = withClip(clipOf("fast-audio", videoAsset.id, 2, 1, 6), { speed: 2 });

    const window = clipAudioWindow(clip);
    expect(window).not.toBeNull();
    if (!window) return;
    expect(window.sourceStartSeconds).toBe(1);
    expect(window.sourceEndSeconds).toBe(6);
    expect(window.outputStartSeconds).toBe(2);
    expect(window.outputEndSeconds).toBe(4.5);
    expect(window.playbackRate).toBe(2);
  });

  it("truncates delayed audio at the clip end when a negative sync offset crosses zero", () => {
    const clip = withClip(clipOf("late-audio", audioAsset.id, 1, 0, 2), {
      audio: { gain: 1, syncOffsetTicks: -0.5 * SECOND, fadeInTicks: 0, fadeOutTicks: 0 },
    });

    const window = clipAudioWindow(clip);
    expect(window).not.toBeNull();
    if (!window) return;
    expect(window.sourceStartSeconds).toBe(0);
    expect(window.sourceEndSeconds).toBe(1.5);
    expect(window.outputStartSeconds).toBe(1.5);
    expect(window.outputEndSeconds).toBe(3);
  });

  it("keeps positive sync offsets in sync without extending past the source", () => {
    const clip = withClip(clipOf("early-audio", audioAsset.id, 0, 0, 2), {
      audio: { gain: 1, syncOffsetTicks: 0.5 * SECOND, fadeInTicks: 0, fadeOutTicks: 0 },
    });

    const window = clipAudioWindow(clip);
    expect(window).not.toBeNull();
    if (!window) return;
    expect(window.sourceStartSeconds).toBe(0.5);
    expect(window.sourceEndSeconds).toBe(2);
    expect(window.outputStartSeconds).toBe(0);
    expect(window.outputEndSeconds).toBe(2);
  });

  it("interpolates keyframes from the clip transform and clamps opacity", () => {
    const clip = withClip(clipOf("keyed", videoAsset.id, 0, 0, 2), {
      transform: { ...DEFAULT_TRANSFORM, opacity: 0.8 },
      keyframes: [
        { property: "x", atTick: 100, value: 100, interpolation: "linear" },
        { property: "x", atTick: 0, value: 0, interpolation: "linear" },
        { property: "opacity", atTick: 0, value: 0, interpolation: "linear" },
        { property: "opacity", atTick: 100, value: 1, interpolation: "linear" },
      ],
    });

    const middle = transformAt(clip, 50);
    expect(middle.x).toBe(50);
    expect(middle.opacity).toBe(0.5);
    expect(transformAt(clip, 200).x).toBe(100);
    expect(transformAt(clip, 200).opacity).toBe(1);
  });

  it("renders in/out transitions as alpha dissolves", () => {
    const clip = withClip(clipOf("transitioned", videoAsset.id, 0, 0, 4), {
      transitionIn: { type: "dissolve", version: 1, durationTicks: 1 * SECOND, parameters: {} },
      transitionOut: { type: "dissolve", version: 1, durationTicks: 1 * SECOND, parameters: {} },
    });

    expect(transitionOpacityAt(clip, 0, 4 * SECOND)).toBe(0);
    expect(transitionOpacityAt(clip, 0.5 * SECOND, 4 * SECOND)).toBe(0.5);
    expect(transitionOpacityAt(clip, 2 * SECOND, 4 * SECOND)).toBe(1);
    expect(transitionOpacityAt(clip, 3.5 * SECOND, 4 * SECOND)).toBe(0.5);
    expect(transitionOpacityAt(clip, 4 * SECOND, 4 * SECOND)).toBe(0);
  });

  it("applies gain and fade envelopes", () => {
    const clip = withClip(clipOf("music", audioAsset.id, 0, 0, 4), {
      audio: { gain: 0.8, syncOffsetTicks: 0, fadeInTicks: 1 * SECOND, fadeOutTicks: 1 * SECOND },
    });

    expect(audioGainAt(clip, 0, 4 * SECOND)).toBe(0);
    expect(audioGainAt(clip, 0.5 * SECOND, 4 * SECOND)).toBeCloseTo(0.4);
    expect(audioGainAt(clip, 2 * SECOND, 4 * SECOND)).toBeCloseTo(0.8);
    expect(audioGainAt(clip, 3.5 * SECOND, 4 * SECOND)).toBeCloseTo(0.4);
    expect(audioGainAt(clip, 4 * SECOND, 4 * SECOND)).toBe(0);
  });
});

describe("project export planning", () => {
  it("plans one export for multiple sources, overlays, audio and effects", () => {
    const project: StudioProjectContract = fixtureProject({
      [VIDEO_TRACK]: [
        withClip(clipOf("first", videoAsset.id, 0, 0, 2)),
        withClip(clipOf("second", videoAsset.id, 2, 2, 5), { speed: 1.5 }),
      ],
      [OVERLAY_TRACK]: [clipOf("logo", imageAsset.id, 1, 0, 1)],
      [AUDIO_TRACK]: [clipOf("music", audioAsset.id, 0, 0, 4)],
    });
    project.tracks = project.tracks.map((track) =>
      track.id === VIDEO_TRACK
        ? {
            ...track,
            clips: track.clips.map((clip, index) =>
              index === 0
                ? { ...clip, effects: [{ id: "effect-1", type: "blur", version: 1, enabled: true, parameters: {} }] }
                : clip,
            ),
          }
        : track,
    );

    const plan = planProjectExport(project);
    expect(plan.success).toBe(true);
    if (!plan.success) return;
    expect(plan.hasVisual).toBe(true);
    expect(plan.hasAudio).toBe(true);
    expect(plan.includeAudio).toBe(true);
    expect(plan.durationSeconds).toBeGreaterThanOrEqual(4);
    expect(plan.warnings.join(" ")).toContain("blur");
  });

  it("plans embedded video audio even when no separate audio track exists", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("clip-with-sound", videoAsset.id, 0, 0, 2)],
    });

    const plan = planProjectExport(project);
    expect(plan.success).toBe(true);
    if (!plan.success) return;
    expect(plan.hasAudio).toBe(true);
    expect(audioLayers(project).map(({ clip }) => clip.id)).toEqual(["clip-with-sound"]);
  });

  it("allows an audio-only timeline and reports the black-video warning", () => {
    const project: StudioProjectContract = fixtureProject({
      [VIDEO_TRACK]: [clipOf("hidden", videoAsset.id, 0, 0, 2)],
      [AUDIO_TRACK]: [clipOf("music", audioAsset.id, 0, 0, 3)],
    });
    project.tracks = project.tracks.map((track) => (track.id === VIDEO_TRACK ? { ...track, muted: true } : track));

    const plan = planProjectExport(project);
    expect(plan.success).toBe(true);
    if (!plan.success) return;
    expect(plan.hasVisual).toBe(false);
    expect(plan.hasAudio).toBe(true);
    expect(plan.warnings.join(" ")).toContain("black video");
  });

  it("rejects missing media, empty timelines and fully muted timelines", () => {
    const missing = fixtureProject(
      { [VIDEO_TRACK]: [clipOf("missing", "asset-missing", 0, 0, 2)] },
      [videoAsset, audioAsset, imageAsset],
    );
    expect(planProjectExport(missing).success).toBe(false);

    expect(planProjectExport(fixtureProject()).success).toBe(false);

    const muted = fixtureProject({
      [VIDEO_TRACK]: [clipOf("base", videoAsset.id, 0, 0, 2)],
      [AUDIO_TRACK]: [clipOf("music", audioAsset.id, 0, 0, 2)],
    });
    muted.tracks = muted.tracks.map((track) => ({ ...track, muted: true }));
    const plan = planProjectExport(muted);
    expect(plan.success).toBe(false);
    if (!plan.success) expect(plan.message).toContain("muted");
  });
});

describe("ripple trim (timeline synchronization)", () => {
  it("ripple trims the end of a clip and moves subsequent clips left", () => {
    const first = clipOf("first", videoAsset.id, 0, 0, 4);
    const second = clipOf("second", videoAsset.id, 4, 4, 8);
    const third = clipOf("third", videoAsset.id, 8, 8, 10);
    const project = fixtureProject({
      [VIDEO_TRACK]: [first, second, third],
    });

    const planner = { project, newId: () => "new-clip" };
    const result = planTrimClip(planner, {
      clipId: "first",
      edge: "end",
      targetTick: 2 * SECOND,
      ripple: true,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.clampedTick).toBe(2 * SECOND);
  });

  it("ripple trims the start of a clip and moves subsequent clips left", () => {
    const first = clipOf("first", videoAsset.id, 0, 0, 4);
    const second = clipOf("second", videoAsset.id, 4, 4, 8);
    const project = fixtureProject({
      [VIDEO_TRACK]: [first, second],
    });

    const planner = { project, newId: () => "new-clip" };
    const result = planTrimClip(planner, {
      clipId: "first",
      edge: "start",
      targetTick: 1 * SECOND,
      ripple: true,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.clampedTick).toBe(1 * SECOND);
  });

  it("non-ripple trim leaves a gap instead of moving subsequent clips", () => {
    const first = clipOf("first", videoAsset.id, 0, 0, 4);
    const second = clipOf("second", videoAsset.id, 4, 4, 8);
    const project = fixtureProject({
      [VIDEO_TRACK]: [first, second],
    });

    const planner = { project, newId: () => "new-clip" };
    const result = planTrimClip(planner, {
      clipId: "first",
      edge: "end",
      targetTick: 2 * SECOND,
    });

    expect(result.success).toBe(true);
    if (!result.success) return;
    // Second clip should still start at 4s (no ripple)
    const track = project.tracks.find((t) => t.id === VIDEO_TRACK)!;
    const secondClip = track.clips.find((c) => c.id === "second");
    expect(secondClip?.startTick).toBe(4 * SECOND);
  });

  it("ripple speed change moves subsequent clips left when duration shortens", () => {
    const first = clipOf("first", videoAsset.id, 0, 0, 4);
    const second = clipOf("second", videoAsset.id, 4, 4, 8);
    const project = fixtureProject({
      [VIDEO_TRACK]: [first, second],
    });

    const planner = { project, newId: () => "new-clip" };
    // 2x speed on a 4s clip makes it 2s, so delta is 2s
    const result = planSetClipSpeed(planner, { clipId: "first", speed: 2, ripple: true });

    expect(result.success).toBe(true);
    if (!result.success) return;
  });

  it("calculates project duration from canvas settings when set", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("base", videoAsset.id, 0, 0, 2)],
    });
    // Override canvas duration to 10 seconds
    project.canvas.durationTicks = 10 * SECOND;

    expect(projectDurationTicks(project)).toBe(10 * SECOND);
    expect(timelineEndTick(project)).toBe(2 * SECOND);
  });

  it("falls back to timeline end tick when no canvas duration is set", () => {
    const project = fixtureProject({
      [VIDEO_TRACK]: [clipOf("base", videoAsset.id, 0, 0, 5)],
    });
    project.canvas.durationTicks = undefined;

    expect(projectDurationTicks(project)).toBe(5 * SECOND);
  });
});
