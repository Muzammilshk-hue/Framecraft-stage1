import { describe, expect, it } from "vitest";
import {
  isWhitelistedAssetId,
  WHITELISTED_PROP_IDS,
  WHITELISTED_POSE_IDS,
  WHITELISTED_RIG_IDS,
} from "../src/contracts/scene-validation.zod";
import { STICKMAN_POSES } from "../src/scene/poses/stickman-poses";
import { REUSABLE_PROPS } from "../src/scene/props/reusable-props";

describe("Scene asset whitelist", () => {
  it("exposes the single approved rig id", () => {
    expect(WHITELISTED_RIG_IDS).toEqual(["rig.stickman.default"]);
  });

  it("lists all 12 approved poses", () => {
    expect([...WHITELISTED_POSE_IDS].sort()).toEqual(
      [
        "idle",
        "walk",
        "point_right",
        "point_left",
        "think",
        "hold_prop",
        "celebrate",
        "confused",
        "talk",
        "listen",
        "surprised",
        "agree",
      ].sort(),
    );
    expect(WHITELISTED_POSE_IDS.length).toBe(12);
    expect(Object.keys(STICKMAN_POSES).length).toBe(12);
  });

  it("lists all 11 approved props", () => {
    expect([...WHITELISTED_PROP_IDS].sort()).toEqual(
      [
        "coin",
        "arrow",
        "chart",
        "document",
        "lightbulb",
        "checkmark",
        "warning",
        "calendar",
        "phone",
        "laptop",
        "speechBubble",
      ].sort(),
    );
    expect(WHITELISTED_PROP_IDS.length).toBe(11);
    expect(Object.keys(REUSABLE_PROPS).length).toBe(11);
  });

  it("accepts whitelisted rig, pose and prop ids", () => {
    expect(isWhitelistedAssetId("rig.stickman.default")).toBe(true);
    expect(isWhitelistedAssetId("idle")).toBe(true);
    expect(isWhitelistedAssetId("lightbulb")).toBe(true);
  });

  it("rejects non-whitelisted ids", () => {
    expect(isWhitelistedAssetId("rig.stickman.fake")).toBe(false);
    expect(isWhitelistedAssetId("not_a_pose")).toBe(false);
    expect(isWhitelistedAssetId("not_a_prop")).toBe(false);
    expect(isWhitelistedAssetId("")).toBe(false);
  });
});
