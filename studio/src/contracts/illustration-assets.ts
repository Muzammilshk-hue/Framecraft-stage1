/**
 * Layered illustration rig, poses, and props for Generator 2D.
 *
 * Pure vector/rig data consumed by the deterministic SVG/vector renderer.
 * Contains no executable markup, scripts, or AI-generated content.
 * All asset IDs are whitelisted for validation.
 */

import type { PropShape } from "../scene/props/reusable-props";

/* ------------------------------------------------------------------ */
/* Illustration Rig (26 layers, articulated)                          */
/* ------------------------------------------------------------------ */

export const ILLUSTRATION_RIG_ID = "rig.illustration.default" as const;
export const ILLUSTRATION_RIG_VERSION = 1 as const;

export type IllustrationJointName =
  | "hip"
  | "torso"
  | "neck"
  | "head"
  | "leftShoulder"
  | "rightShoulder"
  | "leftElbow"
  | "rightElbow"
  | "leftWrist"
  | "rightWrist"
  | "leftHip"
  | "rightHip"
  | "leftKnee"
  | "rightKnee"
  | "leftAnkle"
  | "rightAnkle";

export type IllustrationLimbName =
  | "torso"
  | "neck"
  | "head"
  | "leftUpperArm"
  | "rightUpperArm"
  | "leftForearm"
  | "rightForearm"
  | "leftHand"
  | "rightHand"
  | "leftThigh"
  | "rightThigh"
  | "leftShin"
  | "rightShin"
  | "leftFoot"
  | "rightFoot";

export type IllustrationLayerName =
  | "leftFootBack"
  | "leftShinBack"
  | "leftThighBack"
  | "rightFootBack"
  | "rightShinBack"
  | "rightThighBack"
  | "torsoBack"
  | "leftUpperArmBack"
  | "leftForearmBack"
  | "leftHandBack"
  | "rightUpperArmBack"
  | "rightForearmBack"
  | "rightHandBack"
  | "headBack"
  | "leftFootFront"
  | "leftShinFront"
  | "leftThighFront"
  | "rightFootFront"
  | "rightShinFront"
  | "rightThighFront"
  | "torsoFront"
  | "leftUpperArmFront"
  | "leftForearmFront"
  | "leftHandFront"
  | "rightUpperArmFront"
  | "rightForearmFront"
  | "rightHandFront"
  | "headFront"
  | "faceFeatures";

export const ILLUSTRATION_LAYER_ORDER: readonly IllustrationLayerName[] = [
  "leftFootBack",
  "leftShinBack",
  "leftThighBack",
  "rightFootBack",
  "rightShinBack",
  "rightThighBack",
  "torsoBack",
  "leftUpperArmBack",
  "leftForearmBack",
  "leftHandBack",
  "rightUpperArmBack",
  "rightForearmBack",
  "rightHandBack",
  "headBack",
  "leftFootFront",
  "leftShinFront",
  "leftThighFront",
  "rightFootFront",
  "rightShinFront",
  "rightThighFront",
  "torsoFront",
  "leftUpperArmFront",
  "leftForearmFront",
  "leftHandFront",
  "rightUpperArmFront",
  "rightForearmFront",
  "rightHandFront",
  "headFront",
  "faceFeatures",
] as const;

export type IllustrationLimbLayerMap = Record<IllustrationLimbName, readonly IllustrationLayerName[]>;

export const ILLUSTRATION_LIMB_LAYERS: IllustrationLimbLayerMap = {
  torso: ["torsoBack", "torsoFront"],
  neck: ["headBack"],
  head: ["headBack", "headFront", "faceFeatures"],
  leftUpperArm: ["leftUpperArmBack", "leftUpperArmFront"],
  rightUpperArm: ["rightUpperArmBack", "rightUpperArmFront"],
  leftForearm: ["leftForearmBack", "leftForearmFront"],
  rightForearm: ["rightForearmBack", "rightForearmFront"],
  leftHand: ["leftHandBack", "leftHandFront"],
  rightHand: ["rightHandBack", "rightHandFront"],
  leftThigh: ["leftThighBack", "leftThighFront"],
  rightThigh: ["rightThighBack", "rightThighFront"],
  leftShin: ["leftShinBack", "leftShinFront"],
  rightShin: ["rightShinBack", "rightShinFront"],
  leftFoot: ["leftFootBack", "leftFootFront"],
  rightFoot: ["rightFootBack", "rightFootFront"],
};

export type IllustrationRig = {
  id: typeof ILLUSTRATION_RIG_ID;
  name: string;
  version: typeof ILLUSTRATION_RIG_VERSION;
  heightUnits: number;
  joints: IllustrationJointDef[];
  limbs: IllustrationLimbDef[];
  layerOrder: readonly IllustrationLayerName[];
  limbLayers: IllustrationLimbLayerMap;
};

export type IllustrationJointDef = {
  name: IllustrationJointName;
  parent: IllustrationJointName | null;
  position: { x: number; y: number };
  angleDegrees: number;
  rangeDegrees: { min: number; max: number };
};

export type IllustrationLimbDef = {
  id: IllustrationLimbName;
  from: IllustrationJointName;
  to: IllustrationJointName;
  thickness: number;
};

const IJOINT = (
  name: IllustrationJointName,
  parent: IllustrationJointName | null,
  x: number,
  y: number,
  angle: number,
  min: number,
  max: number,
): IllustrationJointDef => ({
  name,
  parent,
  position: { x, y },
  angleDegrees: angle,
  rangeDegrees: { min, max },
});

const ILIMB = (id: IllustrationLimbName, from: IllustrationJointName, to: IllustrationJointName, thickness: number): IllustrationLimbDef => ({
  id,
  from,
  to,
  thickness,
});

export const ILLUSTRATION_RIG: IllustrationRig = {
  id: ILLUSTRATION_RIG_ID,
  name: "Default Illustration Character",
  version: ILLUSTRATION_RIG_VERSION,
  heightUnits: 200,
  joints: [
    IJOINT("hip", null, 0, 0, 0, -10, 10),
    IJOINT("torso", "hip", 0, -60, 0, -20, 20),
    IJOINT("neck", "torso", 0, -35, 0, -25, 25),
    IJOINT("head", "neck", 0, -25, 0, -30, 30),
    IJOINT("leftShoulder", "torso", -16, -45, 0, -45, 45),
    IJOINT("rightShoulder", "torso", 16, -45, 0, -45, 45),
    IJOINT("leftElbow", "leftShoulder", -30, 0, 0, 0, 150),
    IJOINT("rightElbow", "rightShoulder", 30, 0, 0, 0, 150),
    IJOINT("leftWrist", "leftElbow", -28, 0, 0, -45, 45),
    IJOINT("rightWrist", "rightElbow", 28, 0, 0, -45, 45),
    IJOINT("leftHip", "hip", -12, 10, 0, -35, 35),
    IJOINT("rightHip", "hip", 12, 10, 0, -35, 35),
    IJOINT("leftKnee", "leftHip", -10, 45, 0, 0, 160),
    IJOINT("rightKnee", "rightHip", 10, 45, 0, 0, 160),
    IJOINT("leftAnkle", "leftKnee", -8, 45, 0, -45, 45),
    IJOINT("rightAnkle", "rightKnee", 8, 45, 0, -45, 45),
  ],
  limbs: [
    ILIMB("torso", "hip", "torso", 8),
    ILIMB("neck", "torso", "neck", 6),
    ILIMB("head", "neck", "head", 6),
    ILIMB("leftUpperArm", "leftShoulder", "leftElbow", 7),
    ILIMB("rightUpperArm", "rightShoulder", "rightElbow", 7),
    ILIMB("leftForearm", "leftElbow", "leftWrist", 6),
    ILIMB("rightForearm", "rightElbow", "rightWrist", 6),
    ILIMB("leftHand", "leftWrist", "leftWrist", 5),
    ILIMB("rightHand", "rightWrist", "rightWrist", 5),
    ILIMB("leftThigh", "leftHip", "leftKnee", 8),
    ILIMB("rightThigh", "rightHip", "rightKnee", 8),
    ILIMB("leftShin", "leftKnee", "leftAnkle", 7),
    ILIMB("rightShin", "rightKnee", "rightAnkle", 7),
    ILIMB("leftFoot", "leftAnkle", "leftAnkle", 6),
    ILIMB("rightFoot", "rightAnkle", "rightAnkle", 6),
  ],
  layerOrder: ILLUSTRATION_LAYER_ORDER,
  limbLayers: ILLUSTRATION_LIMB_LAYERS,
};

export function illustrationJointByName(rig: IllustrationRig, name: IllustrationJointName): IllustrationJointDef | undefined {
  return rig.joints.find((joint) => joint.name === name);
}

export function illustrationLimbById(rig: IllustrationRig, id: IllustrationLimbName): IllustrationLimbDef | undefined {
  return rig.limbs.find((limb) => limb.id === id);
}

/* ------------------------------------------------------------------ */
/* Illustration Poses (14 poses)                                      */
/* ------------------------------------------------------------------ */

export const ILLUSTRATION_POSE_IDLE = "illustration.idle" as const;
export const ILLUSTRATION_POSE_WALK = "illustration.walk" as const;
export const ILLUSTRATION_POSE_POINT_RIGHT = "illustration.point_right" as const;
export const ILLUSTRATION_POSE_POINT_LEFT = "illustration.point_left" as const;
export const ILLUSTRATION_POSE_THINK = "illustration.think" as const;
export const ILLUSTRATION_POSE_HOLD_PROP = "illustration.hold_prop" as const;
export const ILLUSTRATION_POSE_CELEBRATE = "illustration.celebrate" as const;
export const ILLUSTRATION_POSE_CONFUSED = "illustration.confused" as const;
export const ILLUSTRATION_POSE_TALK = "illustration.talk" as const;
export const ILLUSTRATION_POSE_LISTEN = "illustration.listen" as const;
export const ILLUSTRATION_POSE_SURPRISED = "illustration.surprised" as const;
export const ILLUSTRATION_POSE_AGREE = "illustration.agree" as const;
export const ILLUSTRATION_POSE_SIT = "illustration.sit" as const;
export const ILLUSTRATION_POSE_WAVE = "illustration.wave" as const;

export type IllustrationPoseId =
  | typeof ILLUSTRATION_POSE_IDLE
  | typeof ILLUSTRATION_POSE_WALK
  | typeof ILLUSTRATION_POSE_POINT_RIGHT
  | typeof ILLUSTRATION_POSE_POINT_LEFT
  | typeof ILLUSTRATION_POSE_THINK
  | typeof ILLUSTRATION_POSE_HOLD_PROP
  | typeof ILLUSTRATION_POSE_CELEBRATE
  | typeof ILLUSTRATION_POSE_CONFUSED
  | typeof ILLUSTRATION_POSE_TALK
  | typeof ILLUSTRATION_POSE_LISTEN
  | typeof ILLUSTRATION_POSE_SURPRISED
  | typeof ILLUSTRATION_POSE_AGREE
  | typeof ILLUSTRATION_POSE_SIT
  | typeof ILLUSTRATION_POSE_WAVE;

export type IllustrationPoseJointAngles = Record<IllustrationJointName, number>;

export type IllustrationPose = {
  id: IllustrationPoseId;
  rigId: typeof ILLUSTRATION_RIG_ID;
  label: string;
  joints: IllustrationPoseJointAngles;
};

const allIllustrationJoints: IllustrationJointName[] = [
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
];

const illustrationBaseAngles: IllustrationPoseJointAngles = Object.fromEntries(
  allIllustrationJoints.map((name) => [name, 0]),
) as IllustrationPoseJointAngles;

function illustrationPose(
  id: IllustrationPoseId,
  label: string,
  overrides: Partial<IllustrationPoseJointAngles>,
): IllustrationPose {
  return {
    id,
    rigId: ILLUSTRATION_RIG_ID,
    label,
    joints: { ...illustrationBaseAngles, ...overrides },
  };
}

export const ILLUSTRATION_POSES: Record<IllustrationPoseId, IllustrationPose> = {
  [ILLUSTRATION_POSE_IDLE]: illustrationPose(ILLUSTRATION_POSE_IDLE, "Idle", {}),
  [ILLUSTRATION_POSE_WALK]: illustrationPose(ILLUSTRATION_POSE_WALK, "Walk", {
    leftHip: 25, rightHip: -15, leftKnee: 50, rightKnee: 15,
    leftShoulder: -15, rightShoulder: 15,
    leftElbow: 20, rightElbow: 20,
  }),
  [ILLUSTRATION_POSE_POINT_RIGHT]: illustrationPose(ILLUSTRATION_POSE_POINT_RIGHT, "Point Right", {
    rightShoulder: 25, rightElbow: 110, rightWrist: -10,
    leftShoulder: -25, leftElbow: 70,
    head: 5, neck: 5,
  }),
  [ILLUSTRATION_POSE_POINT_LEFT]: illustrationPose(ILLUSTRATION_POSE_POINT_LEFT, "Point Left", {
    leftShoulder: 25, leftElbow: 110, leftWrist: 10,
    rightShoulder: -25, rightElbow: 70,
    head: -5, neck: -5,
  }),
  [ILLUSTRATION_POSE_THINK]: illustrationPose(ILLUSTRATION_POSE_THINK, "Think", {
    leftShoulder: 20, leftElbow: 100, leftWrist: -35,
    rightShoulder: -10, rightElbow: 40,
    head: 15, neck: 10,
  }),
  [ILLUSTRATION_POSE_HOLD_PROP]: illustrationPose(ILLUSTRATION_POSE_HOLD_PROP, "Hold Prop", {
    leftShoulder: -15, leftElbow: 80, leftWrist: 25,
    rightShoulder: -15, rightElbow: 80, rightWrist: -25,
  }),
  [ILLUSTRATION_POSE_CELEBRATE]: illustrationPose(ILLUSTRATION_POSE_CELEBRATE, "Celebrate", {
    leftShoulder: -45, leftElbow: 100,
    rightShoulder: 45, rightElbow: 100,
    leftHip: -10, rightHip: 10,
  }),
  [ILLUSTRATION_POSE_CONFUSED]: illustrationPose(ILLUSTRATION_POSE_CONFUSED, "Confused", {
    head: -20, neck: -15, leftShoulder: 15, rightShoulder: -15,
    leftElbow: 30, rightElbow: 30,
  }),
  [ILLUSTRATION_POSE_TALK]: illustrationPose(ILLUSTRATION_POSE_TALK, "Talk", {
    head: 8, neck: 8,
    leftShoulder: -5, rightShoulder: 5,
  }),
  [ILLUSTRATION_POSE_LISTEN]: illustrationPose(ILLUSTRATION_POSE_LISTEN, "Listen", {
    head: -8, neck: -8,
    leftShoulder: 5, rightShoulder: -5,
  }),
  [ILLUSTRATION_POSE_SURPRISED]: illustrationPose(ILLUSTRATION_POSE_SURPRISED, "Surprised", {
    head: -25, neck: -15, leftShoulder: 20, rightShoulder: -20,
    leftElbow: 40, rightElbow: 40,
  }),
  [ILLUSTRATION_POSE_AGREE]: illustrationPose(ILLUSTRATION_POSE_AGREE, "Agree", {
    head: 15, neck: 15,
  }),
  [ILLUSTRATION_POSE_SIT]: illustrationPose(ILLUSTRATION_POSE_SIT, "Sit", {
    leftHip: 35, rightHip: 35, leftKnee: 100, rightKnee: 100,
    leftShoulder: -10, rightShoulder: -10,
    leftElbow: 40, rightElbow: 40,
  }),
  [ILLUSTRATION_POSE_WAVE]: illustrationPose(ILLUSTRATION_POSE_WAVE, "Wave", {
    rightShoulder: 30, rightElbow: 120, rightWrist: 20,
    leftShoulder: -20, leftElbow: 50,
    head: -5, neck: -5,
  }),
};

export function illustrationPoseById(poseId: IllustrationPoseId): IllustrationPose | undefined {
  return ILLUSTRATION_POSES[poseId];
}

export function validateIllustrationPoseAgainstRig(
  pose: IllustrationPose,
  rig: IllustrationRig,
): string | null {
  if (pose.rigId !== rig.id) return `Illustration pose ${pose.id} references unknown rig ${pose.rigId}.`;
  for (const jointName of Object.keys(pose.joints) as IllustrationJointName[]) {
    const joint = rig.joints.find((j) => j.name === jointName);
    if (!joint) return `Illustration pose ${pose.id} references unknown joint ${jointName}.`;
    const angle = pose.joints[jointName];
    if (angle < joint.rangeDegrees.min || angle > joint.rangeDegrees.max) {
      return `Illustration pose ${pose.id} joint ${jointName} angle ${angle} outside range [${joint.rangeDegrees.min}, ${joint.rangeDegrees.max}].`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Illustration Props (8 props with layered SVG mapping)             */
/* ------------------------------------------------------------------ */

export const ILLUSTRATION_PROP_COIN = "illustration.coin" as const;
export const ILLUSTRATION_PROP_ARROW = "illustration.arrow" as const;
export const ILLUSTRATION_PROP_CHART = "illustration.chart" as const;
export const ILLUSTRATION_PROP_DOCUMENT = "illustration.document" as const;
export const ILLUSTRATION_PROP_LIGHTBULB = "illustration.lightbulb" as const;
export const ILLUSTRATION_PROP_CHECKMARK = "illustration.checkmark" as const;
export const ILLUSTRATION_PROP_CALENDAR = "illustration.calendar" as const;
export const ILLUSTRATION_PROP_PHONE = "illustration.phone" as const;

export type IllustrationPropId =
  | typeof ILLUSTRATION_PROP_COIN
  | typeof ILLUSTRATION_PROP_ARROW
  | typeof ILLUSTRATION_PROP_CHART
  | typeof ILLUSTRATION_PROP_DOCUMENT
  | typeof ILLUSTRATION_PROP_LIGHTBULB
  | typeof ILLUSTRATION_PROP_CHECKMARK
  | typeof ILLUSTRATION_PROP_CALENDAR
  | typeof ILLUSTRATION_PROP_PHONE;

export type IllustrationPropLayerName =
  | "base"
  | "detail"
  | "highlight"
  | "shadow";

export const ILLUSTRATION_PROP_LAYER_ORDER: readonly IllustrationPropLayerName[] = [
  "shadow",
  "base",
  "detail",
  "highlight",
] as const;

export type IllustrationPropLayerMap = Record<IllustrationPropId, readonly IllustrationPropLayerName[]>;

export const ILLUSTRATION_PROP_LAYERS: IllustrationPropLayerMap = {
  [ILLUSTRATION_PROP_COIN]: ["shadow", "base", "detail", "highlight"],
  [ILLUSTRATION_PROP_ARROW]: ["shadow", "base", "detail"],
  [ILLUSTRATION_PROP_CHART]: ["shadow", "base", "detail", "highlight"],
  [ILLUSTRATION_PROP_DOCUMENT]: ["shadow", "base", "detail"],
  [ILLUSTRATION_PROP_LIGHTBULB]: ["shadow", "base", "detail", "highlight"],
  [ILLUSTRATION_PROP_CHECKMARK]: ["shadow", "base", "highlight"],
  [ILLUSTRATION_PROP_CALENDAR]: ["shadow", "base", "detail", "highlight"],
  [ILLUSTRATION_PROP_PHONE]: ["shadow", "base", "detail", "highlight"],
};

export type IllustrationReusableProp = {
  id: IllustrationPropId;
  label: string;
  category: "icon" | "object" | "ui";
  shape: PropShape;
  sizeUnits: number;
  anchor: { x: number; y: number };
  paletteSlot: string;
  layers: readonly IllustrationPropLayerName[];
};

export const ILLUSTRATION_REUSABLE_PROPS: Record<IllustrationPropId, IllustrationReusableProp> = {
  [ILLUSTRATION_PROP_COIN]: {
    id: ILLUSTRATION_PROP_COIN,
    label: "Illustration Coin",
    category: "object",
    shape: "circle",
    sizeUnits: 12,
    anchor: { x: 0, y: 0 },
    paletteSlot: "illustration.prop.coin",
    layers: ["shadow", "base", "detail", "highlight"],
  },
  [ILLUSTRATION_PROP_ARROW]: {
    id: ILLUSTRATION_PROP_ARROW,
    label: "Illustration Arrow",
    category: "icon",
    shape: "triangle",
    sizeUnits: 26,
    anchor: { x: 0, y: -8 },
    paletteSlot: "illustration.prop.arrow",
    layers: ["shadow", "base", "detail"],
  },
  [ILLUSTRATION_PROP_CHART]: {
    id: ILLUSTRATION_PROP_CHART,
    label: "Illustration Chart",
    category: "icon",
    shape: "rect",
    sizeUnits: 28,
    anchor: { x: 0, y: 0 },
    paletteSlot: "illustration.prop.chart",
    layers: ["shadow", "base", "detail", "highlight"],
  },
  [ILLUSTRATION_PROP_DOCUMENT]: {
    id: ILLUSTRATION_PROP_DOCUMENT,
    label: "Illustration Document",
    category: "object",
    shape: "rect",
    sizeUnits: 26,
    anchor: { x: 0, y: -6 },
    paletteSlot: "illustration.prop.document",
    layers: ["shadow", "base", "detail"],
  },
  [ILLUSTRATION_PROP_LIGHTBULB]: {
    id: ILLUSTRATION_PROP_LIGHTBULB,
    label: "Illustration Lightbulb",
    category: "icon",
    shape: "circle",
    sizeUnits: 22,
    anchor: { x: 0, y: -6 },
    paletteSlot: "illustration.prop.lightbulb",
    layers: ["shadow", "base", "detail", "highlight"],
  },
  [ILLUSTRATION_PROP_CHECKMARK]: {
    id: ILLUSTRATION_PROP_CHECKMARK,
    label: "Illustration Checkmark",
    category: "icon",
    shape: "triangle",
    sizeUnits: 24,
    anchor: { x: 0, y: -8 },
    paletteSlot: "illustration.prop.checkmark",
    layers: ["shadow", "base", "highlight"],
  },
  [ILLUSTRATION_PROP_CALENDAR]: {
    id: ILLUSTRATION_PROP_CALENDAR,
    label: "Illustration Calendar",
    category: "object",
    shape: "rect",
    sizeUnits: 28,
    anchor: { x: 0, y: -8 },
    paletteSlot: "illustration.prop.calendar",
    layers: ["shadow", "base", "detail", "highlight"],
  },
  [ILLUSTRATION_PROP_PHONE]: {
    id: ILLUSTRATION_PROP_PHONE,
    label: "Illustration Phone",
    category: "object",
    shape: "rect",
    sizeUnits: 32,
    anchor: { x: 0, y: -10 },
    paletteSlot: "illustration.prop.phone",
    layers: ["shadow", "base", "detail", "highlight"],
  },
};

export function illustrationPropById(propId: IllustrationPropId): IllustrationReusableProp | undefined {
  return ILLUSTRATION_REUSABLE_PROPS[propId];
}

/* ------------------------------------------------------------------ */
/* Whitelists for validation                                          */
/* ------------------------------------------------------------------ */

export const WHITELISTED_ILLUSTRATION_RIG_IDS: readonly string[] = [ILLUSTRATION_RIG_ID];
export const WHITELISTED_ILLUSTRATION_POSE_IDS: readonly string[] = Object.keys(ILLUSTRATION_POSES) as IllustrationPoseId[];
export const WHITELISTED_ILLUSTRATION_PROP_IDS: readonly string[] = Object.keys(ILLUSTRATION_REUSABLE_PROPS) as IllustrationPropId[];

export function isWhitelistedIllustrationAssetId(id: string): boolean {
  return (
    WHITELISTED_ILLUSTRATION_RIG_IDS.includes(id) ||
    WHITELISTED_ILLUSTRATION_POSE_IDS.includes(id) ||
    WHITELISTED_ILLUSTRATION_PROP_IDS.includes(id)
  );
}