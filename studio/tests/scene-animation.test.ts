import { describe, expect, it } from "vitest";
import type { SceneJSON } from "../src/contracts/scene-schema";
import type { PoseId } from "../src/scene/poses/stickman-poses";
import type { PropId } from "../src/scene/props/reusable-props";
import {
  parseSceneJSON,
  safeParseSceneJSON,
} from "../src/contracts/scene-validation.zod";
import { STICKMAN_RIG } from "../src/scene/rig/stickman-rig";
import { STICKMAN_POSES, poseById, validatePoseAgainstRig } from "../src/scene/poses/stickman-poses";
import { REUSABLE_PROPS } from "../src/scene/props/reusable-props";
import {
  LAYOUT_IDS,
  layoutPreset,
} from "../src/contracts/scene-layouts";
import {
  renderFrame,
  layoutHintForElement,
  forwardKinematics,
} from "../src/scene/animation/animation-engine";
import {
  EASING,
  interpolateNumber,
  MOTION_PRESETS,
  presetById,
  sceneClock,
} from "../src/scene/animation/motion-presets";

const baseScene = (): SceneJSON =>
  parseSceneJSON({
    schemaVersion: 1,
    sceneId: "scene-anim-1",
    title: "Animation Scene",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    durationSeconds: 5,
    frameRate: 24,
    canvas: {
      width: 1920,
      height: 1080,
      aspectPreset: "16:9" as const,
      background: "#0A0A2C",
    },
    layers: [{ id: "layer-1", name: "Main", visible: true, locked: false }],
    elements: [
      {
        kind: "stickman",
        rigId: "rig.stickman.default",
        poseId: "idle" as PoseId,
        transform: {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          rotationDegrees: 0,
          opacity: 1,
        },
        layerId: "layer-1",
        zIndex: 0,
      },
      {
        kind: "prop",
        propId: "lightbulb" as PropId,
        transform: {
          x: 40,
          y: -40,
          scaleX: 1,
          scaleY: 1,
          rotationDegrees: 0,
          opacity: 1,
        },
        layerId: "layer-1",
        zIndex: 1,
      },
    ],
  });

function gather(nodes: any[], tag: string, out: any[] = []): any[] {
  for (const node of nodes) {
    if (node.tag === tag) out.push(node);
    if (node.children) gather(node.children, tag, out);
  }
  return out;
}

function findLines(frameNodes: any[]): any[] {
  return gather(frameNodes, "line");
}

describe("Motion presets and easing", () => {
  it("keeps every easing within [0, 1] with endpoints 0 and 1", () => {
    for (const fn of Object.values(EASING)) {
      expect(fn(0)).toBe(0);
      expect(fn(1)).toBe(1);
      expect(fn(0.5)).toBeGreaterThanOrEqual(0);
      expect(fn(0.5)).toBeLessThanOrEqual(1);
    }
  });

  it("interpolates deterministically", () => {
    expect(interpolateNumber(0, 100, 0)).toBe(0);
    expect(interpolateNumber(0, 100, 1)).toBe(100);
    expect(interpolateNumber(0, 100, 0.5, EASING.linear)).toBe(50);
    expect(interpolateNumber(0, 100, 0.5, EASING.easeInQuad)).toBe(25);
  });

  it("fadeIn / fadeOut move opacity monotonically", () => {
    const fadeIn = MOTION_PRESETS["fadeIn"];
    const fadeOut = MOTION_PRESETS["fadeOut"];
    expect(fadeIn!(0).opacity).toBe(0);
    expect(fadeIn!(1).opacity).toBe(1);
    expect(fadeOut!(0).opacity).toBe(1);
    expect(fadeOut!(1).opacity).toBe(0);
    expect(fadeIn!(0.5).opacity!).toBeLessThan(fadeIn!(1).opacity!);
  });

  it("slideInX returns to zero at progress 1", () => {
    const slide = MOTION_PRESETS["slideInX"];
    expect(slide!(0, { distance: 200 }).x).toBe(200);
    expect(slide!(1, { distance: 200 }).x).toBe(0);
  });

  it("presets are deterministic", () => {
    const a = MOTION_PRESETS["pulse"]!(0.3, { amplitude: 0.2, frequency: 3 });
    const b = MOTION_PRESETS["pulse"]!(0.3, { amplitude: 0.2, frequency: 3 });
    expect(a).toEqual(b);
  });

  it("presetById resolves registered presets", () => {
    expect(presetById("fadeIn")).toBeDefined();
    expect(presetById("gesture")).toBeDefined();
    expect(presetById("not_a_preset")).toBeUndefined();
  });
});

describe("Scene clock", () => {
  it("derives integer frame counts deterministically", () => {
    const clock = sceneClock(5, 24);
    expect(clock.frameCount).toBe(120);
    expect(clock.frameRate).toBe(24);
    expect(clock.durationSeconds).toBe(5);
  });

  it("clamps frameCount to at least 1", () => {
    const clock = sceneClock(0.01, 1);
    expect(clock.frameCount).toBe(1);
  });

  it("documents endpoint behaviour", () => {
    const clock = sceneClock(5, 24);
    expect(clock.timeForFrame(0)).toBe(0);
    // The last frame maps to the full durationSeconds (progress 1 * duration).
    expect(clock.timeForFrame(clock.frameCount - 1)).toBe(5);
    expect(clock.progressForFrame(0)).toBe(0);
    expect(clock.progressForFrame(clock.frameCount - 1)).toBe(1);
    expect(clock.frameIndexForTime(0)).toBe(0);
    expect(clock.frameIndexForTime(100)).toBe(clock.frameCount - 1);
    expect(clock.frameIndexForTime(2.5)).toBe(60);
  });

  it("progress is monotonic", () => {
    const clock = sceneClock(5, 24);
    let prev = -1;
    for (let i = 0; i < clock.frameCount; i++) {
      const p = clock.progressForFrame(i);
      expect(p).toBeGreaterThanOrEqual(prev);
      prev = p;
    }
  });
});

describe("Forward kinematics", () => {
  it("resolves idle pose joints deterministically", () => {
    const rig = STICKMAN_RIG;
    const pose = STICKMAN_POSES.idle;
    const joints = forwardKinematics(rig, pose, {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotationDegrees: 0,
      opacity: 1,
    });
    expect(joints.hip).toEqual({ x: 0, y: 0 });
    expect(joints.torso.y).toBeCloseTo(-55);
    expect(joints.head.y).toBeLessThan(joints.torso.y);
  });

  it("produces different joint positions for different poses", () => {
    const rig = STICKMAN_RIG;
    const transform = {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotationDegrees: 0,
      opacity: 1,
    };
    const idle = forwardKinematics(rig, STICKMAN_POSES.idle, transform);
    const celebrate = forwardKinematics(rig, STICKMAN_POSES.celebrate, transform);
    expect(celebrate.leftWrist).not.toEqual(idle.leftWrist);
    expect(celebrate.rightWrist).not.toEqual(idle.rightWrist);
  });

  it("applies rig transform to joint positions", () => {
    const rig = STICKMAN_RIG;
    const pose = STICKMAN_POSES.idle;
    const joints = forwardKinematics(rig, pose, {
      x: 100,
      y: -50,
      scaleX: 2,
      scaleY: 2,
      rotationDegrees: 0,
      opacity: 1,
    });
    expect(joints.hip).toEqual({ x: 100, y: -50 });
    expect(joints.torso.y).toBeCloseTo(-50 + -55 * 2);
  });

  it("all 12 poses validate against the rig", () => {
    for (const poseId of Object.keys(STICKMAN_POSES) as PoseId[]) {
      const pose = poseById(poseId)!;
      expect(validatePoseAgainstRig(pose, STICKMAN_RIG)).toBeNull();
    }
  });
});

describe("renderFrame output", () => {
  it("renders a valid SvgFrame for a stickman + prop scene", () => {
    const scene = baseScene();
    const result = renderFrame({ scene, frameIndex: 0 });
    expect(result.warnings).toEqual([]);
    const { frame } = result;
    expect(frame.frameIndex).toBe(0);
    expect(frame.timeSeconds).toBe(0);
    expect(frame.durationSeconds).toBe(5);
    expect(frame.frameRate).toBe(24);
    expect(frame.width).toBe(1920);
    expect(frame.height).toBe(1080);
    expect(frame.viewBox).toBe("0 0 1920 1080");
    expect(frame.background).toBe("#0A0A2C");

    const rects = gather(frame.nodes, "rect", []);
    expect(rects.some((r) => r.attrs.fill === "#0A0A2C")).toBe(true);
    expect(frame.nodes.length).toBeGreaterThan(1);
  });

  it("renders stickman limbs and head", () => {
    const scene = baseScene();
    const frame = renderFrame({ scene, frameIndex: 0 }).frame;
    const lines = findLines(frame.nodes);
    // The rig defines 11 limbs; each renders one line.
    expect(lines.length).toBe(11);
    const circles = gather(frame.nodes, "circle", []);
    expect(circles.length).toBeGreaterThan(0);
  });

  it("renders prop geometry for circle, rect and triangle shapes", () => {
    for (const propId of ["coin", "chart", "arrow"] as PropId[]) {
      const prop = REUSABLE_PROPS[propId]!;
      const scene = parseSceneJSON({
        ...baseScene(),
        elements: [
          {
            kind: "stickman",
            rigId: "rig.stickman.default",
            poseId: "idle",
            transform: {
              x: 0,
              y: 0,
              scaleX: 1,
              scaleY: 1,
              rotationDegrees: 0,
              opacity: 1,
            },
            layerId: "layer-1",
            zIndex: 0,
          },
          {
            kind: "prop",
            propId,
            transform: {
              x: 0,
              y: 0,
              scaleX: 1,
              scaleY: 1,
              rotationDegrees: 0,
              opacity: 1,
            },
            layerId: "layer-1",
            zIndex: 1,
          },
        ],
      });
      const frame = renderFrame({ scene, frameIndex: 0 }).frame;
      const polygons = gather(frame.nodes, "polygon", []);
      const circles = gather(frame.nodes, "circle", []);
      const rects = gather(frame.nodes, "rect", []);
      // background rect + possibly prop rect
      if (prop.shape === "circle") expect(circles.length).toBeGreaterThan(1);
      if (prop.shape === "rect") expect(rects.length).toBeGreaterThan(1);
      if (prop.shape === "triangle") expect(polygons.length).toBeGreaterThan(0);
    }
  });

  it("is deterministic across repeated renders", () => {
    const scene = baseScene();
    const a = renderFrame({ scene, frameIndex: 59 });
    const b = renderFrame({ scene, frameIndex: 59 });
    expect(a).toEqual(b);
    expect(a.frame.timeSeconds).toBeCloseTo(59 / 24);
  });

  it("clamps out-of-range frame index", () => {
    const scene = baseScene();
    const first = renderFrame({ scene, frameIndex: 0 }).frame;
    const last = renderFrame({ scene, frameIndex: 9999 }).frame;
    expect(first.frameIndex).toBe(0);
    expect(last.frameIndex).toBe(scene.durationSeconds * scene.frameRate - 1);
    expect(last.timeSeconds).toBeCloseTo(last.frameIndex / scene.frameRate);
  });
});

describe("Whitelist rejection", () => {
  it("rejects a non-whitelisted rig id", () => {
    const scene = {
      ...baseScene(),
      elements: [
        {
          ...baseScene().elements[0],
          rigId: "rig.stickman.fake",
        },
      ],
    } as unknown as SceneJSON;
    expect(() => renderFrame({ scene, frameIndex: 0 })).toThrow(
      /not whitelisted/,
    );
  });

  it("rejects a non-whitelisted pose id", () => {
    const scene = {
      ...baseScene(),
      elements: [
        { ...baseScene().elements[0], poseId: "not_a_pose" as PoseId },
      ],
    } as unknown as SceneJSON;
    expect(() => renderFrame({ scene, frameIndex: 0 })).toThrow(
      /not whitelisted|not registered/,
    );
  });

  it("rejects a non-whitelisted prop id", () => {
    const scene = {
      ...baseScene(),
      elements: [
        baseScene().elements[0],
        { ...baseScene().elements[1], propId: "not_a_prop" as PropId },
      ],
    } as unknown as SceneJSON;
    expect(() => renderFrame({ scene, frameIndex: 0 })).toThrow(
      /not whitelisted/,
    );
  });

  it("rejects a non-whitelisted layout id", () => {
    const scene = {
      ...baseScene(),
      layout: { layoutId: "layout.fake" as const, anchor: "center" },
    } as unknown as SceneJSON;
    expect(() => renderFrame({ scene, frameIndex: 0 })).toThrow(
      /not whitelisted/,
    );
  });

  it("accepts safeParseSceneJSON output and rejects invalid input", () => {
    const valid = safeParseSceneJSON(baseScene());
    expect(valid.success).toBe(true);
    if (valid.success) {
      const result = renderFrame({ scene: valid.data, frameIndex: 0 });
      expect(result.frame.frameIndex).toBe(0);
    }
    const invalid = safeParseSceneJSON({});
    expect(invalid.success).toBe(false);
  });
});

describe("Layout compatibility (six presets)", () => {
  it("renders every whitelisted layout preset without crashing", () => {
    for (const layoutId of LAYOUT_IDS) {
      const scene = parseSceneJSON({
        ...baseScene(),
        layout: layoutPreset(layoutId),
      });
      const result = renderFrame({ scene, frameIndex: 0 });
      expect(result.frame.frameIndex).toBe(0);
      expect(result.frame.nodes.length).toBeGreaterThan(1);
    }
  });

  it("explicit element transform takes precedence over layout hint", () => {
    const scene = parseSceneJSON({
      ...baseScene(),
      layout: layoutPreset("layout.title.opening"), // anchor bottom -> hint y = +H/4
    });
    const frame = renderFrame({ scene, frameIndex: 0 }).frame;
    // Explicit transform x=0,y=0 wins over layout hint. Hip -> torso line
    // starts at hip world x = centreX (=960), not offset by layout.
    const lines = findLines(frame.nodes);
    const hipToTorso = lines[0];
    expect(hipToTorso.attrs.x1).toBeCloseTo(1920 / 2);
  });

  it("layoutHintForElement returns deterministic placement", () => {
    const layout = layoutPreset("layout.title.opening") as any;
    layout.anchor = "bottom";
    const hint = layoutHintForElement(
      layout,
      { kind: "stickman", transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotationDegrees: 0, opacity: 1 } },
      0,
      { width: 1920, height: 1080 },
      [{ kind: "stickman" }],
    );
    expect(hint.y).toBe(1080 / 4);
  });
});

describe("Motion preset overlay", () => {
  it("applies a per-element preset at render time", () => {
    const scene = baseScene();
    const result = renderFrame({
      scene,
      frameIndex: 119, // last frame -> progress 1 (120 frames at 24 fps)
      options: {
        elementPresets: [
          { elementIndex: 0, presetId: "fadeOut", progress: 1 },
        ],
      },
    });
    // fadeOut at progress 1 -> opacity 0; the stickman group carries opacity.
    const groups = gather(result.frame.nodes, "g");
    const stickmanGroup = groups.find((g) => g.children?.some((c: any) => c.tag === "line"));
    expect(stickmanGroup?.attrs.opacity).toBe(0);
  });
});
