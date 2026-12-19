import { describe, expect, it } from "vitest";
import {
  ILLUSTRATION_RIG,
  ILLUSTRATION_RIG_ID,
  ILLUSTRATION_POSES,
  ILLUSTRATION_REUSABLE_PROPS,
  ILLUSTRATION_LIMB_LAYERS,
  ILLUSTRATION_LAYER_ORDER,
  WHITELISTED_ILLUSTRATION_RIG_IDS,
  WHITELISTED_ILLUSTRATION_POSE_IDS,
  WHITELISTED_ILLUSTRATION_PROP_IDS,
  isWhitelistedIllustrationAssetId,
  illustrationPoseById,
  illustrationPropById,
  validateIllustrationPoseAgainstRig,
} from "../src/contracts/illustration-assets";

describe("Illustration Rig", () => {
  it("has the correct rig ID and version", () => {
    expect(ILLUSTRATION_RIG.id).toBe("rig.illustration.default");
    expect(ILLUSTRATION_RIG.version).toBe(1);
    expect(ILLUSTRATION_RIG.name).toBe("Default Illustration Character");
    expect(ILLUSTRATION_RIG.heightUnits).toBe(200);
  });

  it("has 16 joints matching the stickman structure", () => {
    expect(ILLUSTRATION_RIG.joints).toHaveLength(16);
    const jointNames = ILLUSTRATION_RIG.joints.map((j) => j.name);
    expect(jointNames).toEqual([
      "hip",
      "torso",
      "neck",
      "head",
      "leftShoulder",
      "rightShoulder",
      "leftElbow",
      "rightElbow",
      "leftWrist",
      "rightWrist",
      "leftHip",
      "rightHip",
      "leftKnee",
      "rightKnee",
      "leftAnkle",
      "rightAnkle",
    ]);
  });

  it("has 15 limbs with proper thickness", () => {
    expect(ILLUSTRATION_RIG.limbs).toHaveLength(15);
    const limbIds = ILLUSTRATION_RIG.limbs.map((l) => l.id);
    expect(limbIds).toContain("torso");
    expect(limbIds).toContain("head");
    expect(limbIds).toContain("leftUpperArm");
    expect(limbIds).toContain("rightUpperArm");
    expect(limbIds).toContain("leftForearm");
    expect(limbIds).toContain("rightForearm");
    expect(limbIds).toContain("leftHand");
    expect(limbIds).toContain("rightHand");
    expect(limbIds).toContain("leftThigh");
    expect(limbIds).toContain("rightThigh");
    expect(limbIds).toContain("leftShin");
    expect(limbIds).toContain("rightShin");
    expect(limbIds).toContain("leftFoot");
    expect(limbIds).toContain("rightFoot");
  });

  it("has 29 layers in correct back-to-front order", () => {
    expect(ILLUSTRATION_LAYER_ORDER).toHaveLength(29);
    expect(ILLUSTRATION_LAYER_ORDER[0]).toBe("leftFootBack");
    expect(ILLUSTRATION_LAYER_ORDER[28]).toBe("faceFeatures");
  });

  it("maps each limb to its layers", () => {
    expect(ILLUSTRATION_LIMB_LAYERS.torso).toEqual(["torsoBack", "torsoFront"]);
    expect(ILLUSTRATION_LIMB_LAYERS.head).toEqual(["headBack", "headFront", "faceFeatures"]);
    expect(ILLUSTRATION_LIMB_LAYERS.leftUpperArm).toEqual(["leftUpperArmBack", "leftUpperArmFront"]);
  });
});

describe("Illustration Poses", () => {
  it("has 14 poses", () => {
    expect(Object.keys(ILLUSTRATION_POSES)).toHaveLength(14);
  });

  it("includes all required pose IDs", () => {
    const expectedPoses = [
      "illustration.idle",
      "illustration.walk",
      "illustration.point_right",
      "illustration.point_left",
      "illustration.think",
      "illustration.hold_prop",
      "illustration.celebrate",
      "illustration.confused",
      "illustration.talk",
      "illustration.listen",
      "illustration.surprised",
      "illustration.agree",
      "illustration.sit",
      "illustration.wave",
    ];
    expectedPoses.forEach((poseId) => {
      expect(ILLUSTRATION_POSES[poseId as keyof typeof ILLUSTRATION_POSES]).toBeDefined();
      expect(ILLUSTRATION_POSES[poseId as keyof typeof ILLUSTRATION_POSES].rigId).toBe(ILLUSTRATION_RIG_ID);
    });
  });

  it("poseById returns correct pose", () => {
    const pose = illustrationPoseById("illustration.idle");
    expect(pose).toBeDefined();
    expect(pose?.id).toBe("illustration.idle");
    expect(pose?.label).toBe("Idle");
  });

  it("poseById returns undefined for unknown pose", () => {
    expect(illustrationPoseById("illustration.unknown" as any)).toBeUndefined();
  });

  it("all poses validate against rig", () => {
    Object.values(ILLUSTRATION_POSES).forEach((pose) => {
      const error = validateIllustrationPoseAgainstRig(pose, ILLUSTRATION_RIG);
      expect(error).toBeNull();
    });
  });
});

describe("Illustration Props", () => {
  it("has 8 props", () => {
    expect(Object.keys(ILLUSTRATION_REUSABLE_PROPS)).toHaveLength(8);
  });

  it("includes all required prop IDs", () => {
    const expectedProps = [
      "illustration.coin",
      "illustration.arrow",
      "illustration.chart",
      "illustration.document",
      "illustration.lightbulb",
      "illustration.checkmark",
      "illustration.calendar",
      "illustration.phone",
    ];
    expectedProps.forEach((propId) => {
      expect(ILLUSTRATION_REUSABLE_PROPS[propId as keyof typeof ILLUSTRATION_REUSABLE_PROPS]).toBeDefined();
    });
  });

  it("each prop has layers defined", () => {
    Object.values(ILLUSTRATION_REUSABLE_PROPS).forEach((prop) => {
      expect(prop.layers).toBeDefined();
      expect(prop.layers.length).toBeGreaterThan(0);
      expect(prop.sizeUnits).toBeGreaterThan(0);
    });
  });

  it("propById returns correct prop", () => {
    const prop = illustrationPropById("illustration.lightbulb");
    expect(prop).toBeDefined();
    expect(prop?.id).toBe("illustration.lightbulb");
    expect(prop?.label).toBe("Illustration Lightbulb");
  });
});

describe("Illustration Whitelists", () => {
  it("whitelists the correct rig ID", () => {
    expect(WHITELISTED_ILLUSTRATION_RIG_IDS).toEqual(["rig.illustration.default"]);
  });

  it("whitelists all 14 pose IDs", () => {
    expect(WHITELISTED_ILLUSTRATION_POSE_IDS).toHaveLength(14);
    expect(WHITELISTED_ILLUSTRATION_POSE_IDS).toContain("illustration.idle");
    expect(WHITELISTED_ILLUSTRATION_POSE_IDS).toContain("illustration.wave");
  });

  it("whitelists all 8 prop IDs", () => {
    expect(WHITELISTED_ILLUSTRATION_PROP_IDS).toHaveLength(8);
    expect(WHITELISTED_ILLUSTRATION_PROP_IDS).toContain("illustration.coin");
    expect(WHITELISTED_ILLUSTRATION_PROP_IDS).toContain("illustration.phone");
  });

  it("isWhitelistedIllustrationAssetId returns true for whitelisted IDs", () => {
    expect(isWhitelistedIllustrationAssetId("rig.illustration.default")).toBe(true);
    expect(isWhitelistedIllustrationAssetId("illustration.idle")).toBe(true);
    expect(isWhitelistedIllustrationAssetId("illustration.lightbulb")).toBe(true);
  });

  it("isWhitelistedIllustrationAssetId returns false for non-whitelisted IDs", () => {
    expect(isWhitelistedIllustrationAssetId("rig.stickman.default")).toBe(false);
    expect(isWhitelistedIllustrationAssetId("idle")).toBe(false);
    expect(isWhitelistedIllustrationAssetId("lightbulb")).toBe(false);
    expect(isWhitelistedIllustrationAssetId("illustration.invalid")).toBe(false);
  });
});