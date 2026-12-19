/**
 * Single reusable articulated stickman rig.
 *
 * Pure vector/rig data consumed by the future unified SVG/vector renderer.
 * Contains no executable markup, scripts, or AI-generated content.
 */

export const STICKMAN_RIG_ID = "rig.stickman.default" as const;
export const STICKMAN_RIG_VERSION = 1 as const;

export type JointName =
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

export type JointDef = {
  name: JointName;
  /** Parent joint, or null for the root (hip). */
  parent: JointName | null;
  /** Offset from parent joint, in rig units (y down). */
  position: { x: number; y: number };
  /** Default rotation in degrees. */
  angleDegrees: number;
  /** Allowed animation range in degrees. */
  rangeDegrees: { min: number; max: number };
};

export type LimbDef = {
  id: string;
  from: JointName;
  to: JointName;
  /** Stroke thickness in rig units. */
  thickness: number;
};

export type StickmanRig = {
  id: typeof STICKMAN_RIG_ID;
  name: string;
  version: typeof STICKMAN_RIG_VERSION;
  /** Canonical standing height in rig units. */
  heightUnits: number;
  joints: JointDef[];
  limbs: LimbDef[];
};

const JOINT = (name: JointName, parent: JointName | null, x: number, y: number, angle: number, min: number, max: number): JointDef => ({
  name,
  parent,
  position: { x, y },
  angleDegrees: angle,
  rangeDegrees: { min, max },
});

const LIMB = (id: string, from: JointName, to: JointName, thickness: number): LimbDef => ({ id, from, to, thickness });

export const STICKMAN_RIG: StickmanRig = {
  id: STICKMAN_RIG_ID,
  name: "Default Stickman",
  version: STICKMAN_RIG_VERSION,
  heightUnits: 180,
  joints: [
    JOINT("hip", null, 0, 0, 0, -15, 15),
    JOINT("torso", "hip", 0, -55, 0, -25, 25),
    JOINT("neck", "torso", 0, -30, 0, -30, 30),
    JOINT("head", "neck", 0, -22, 0, -35, 35),
    JOINT("leftShoulder", "torso", -14, -40, 0, -40, 40),
    JOINT("rightShoulder", "torso", 14, -40, 0, -40, 40),
    JOINT("leftElbow", "leftShoulder", -26, 0, 0, 0, 140),
    JOINT("rightElbow", "rightShoulder", 26, 0, 0, 0, 140),
    JOINT("leftWrist", "leftElbow", -24, 0, 0, -40, 40),
    JOINT("rightWrist", "rightElbow", 24, 0, 0, -40, 40),
    JOINT("leftHip", "hip", -10, 8, 0, -30, 30),
    JOINT("rightHip", "hip", 10, 8, 0, -30, 30),
    JOINT("leftKnee", "leftHip", -8, 40, 0, 0, 150),
    JOINT("rightKnee", "rightHip", 8, 40, 0, 0, 150),
    JOINT("leftAnkle", "leftKnee", -6, 40, 0, -40, 40),
    JOINT("rightAnkle", "rightKnee", 6, 40, 0, -40, 40),
  ],
  limbs: [
    LIMB("torso", "hip", "torso", 6),
    LIMB("neck", "torso", "neck", 5),
    LIMB("head", "neck", "head", 5),
    LIMB("leftUpperArm", "leftShoulder", "leftElbow", 5),
    LIMB("rightUpperArm", "rightShoulder", "rightElbow", 5),
    LIMB("leftForearm", "leftElbow", "leftWrist", 5),
    LIMB("rightForearm", "rightElbow", "rightWrist", 5),
    LIMB("leftThigh", "leftHip", "leftKnee", 6),
    LIMB("rightThigh", "rightHip", "rightKnee", 6),
    LIMB("leftShin", "leftKnee", "leftAnkle", 5),
    LIMB("rightShin", "rightKnee", "rightAnkle", 5),
  ],
};

export function jointByName(rig: StickmanRig, name: JointName): JointDef | undefined {
  return rig.joints.find((joint) => joint.name === name);
}

export function limbById(rig: StickmanRig, id: string): LimbDef | undefined {
  return rig.limbs.find((limb) => limb.id === id);
}
