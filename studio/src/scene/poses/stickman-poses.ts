/**
 * Initial 12 approved stickman poses.
 *
 * Each pose stores per-joint angle offsets (degrees) relative to the rig
 * defaults. Pure data for the unified SVG/vector renderer; no executable SVG.
 */

import type { JointName, StickmanRig } from "../rig/stickman-rig";

export const POSE_IDLE = "idle" as const;
export const POSE_WALK = "walk" as const;
export const POSE_POINT_RIGHT = "point_right" as const;
export const POSE_POINT_LEFT = "point_left" as const;
export const POSE_THINK = "think" as const;
export const POSE_HOLD_PROP = "hold_prop" as const;
export const POSE_CELEBRATE = "celebrate" as const;
export const POSE_CONFUSED = "confused" as const;
export const POSE_TALK = "talk" as const;
export const POSE_LISTEN = "listen" as const;
export const POSE_SURPRISED = "surprised" as const;
export const POSE_AGREE = "agree" as const;

export type PoseId =
  | typeof POSE_IDLE
  | typeof POSE_WALK
  | typeof POSE_POINT_RIGHT
  | typeof POSE_POINT_LEFT
  | typeof POSE_THINK
  | typeof POSE_HOLD_PROP
  | typeof POSE_CELEBRATE
  | typeof POSE_CONFUSED
  | typeof POSE_TALK
  | typeof POSE_LISTEN
  | typeof POSE_SURPRISED
  | typeof POSE_AGREE;

export type PoseJointAngles = Record<JointName, number>;

export type StickmanPose = {
  id: PoseId;
  rigId: "rig.stickman.default";
  label: string;
  joints: PoseJointAngles;
};

const allJoints: JointName[] = [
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

const baseAngles: PoseJointAngles = Object.fromEntries(allJoints.map((name) => [name, 0])) as PoseJointAngles;

function pose(id: PoseId, label: string, overrides: Partial<PoseJointAngles>): StickmanPose {
  return {
    id,
    rigId: "rig.stickman.default",
    label,
    joints: { ...baseAngles, ...overrides },
  };
}

export const STICKMAN_POSES: Record<PoseId, StickmanPose> = {
  [POSE_IDLE]: pose(POSE_IDLE, "Idle", {}),
  [POSE_WALK]: pose(POSE_WALK, "Walk", {
    leftHip: 20, rightHip: -10, leftKnee: 40, rightKnee: 10,
    leftShoulder: -10, rightShoulder: 10,
  }),
  [POSE_POINT_RIGHT]: pose(POSE_POINT_RIGHT, "Point Right", {
    rightShoulder: 20, rightElbow: 100, rightWrist: -10,
    leftShoulder: -20, leftElbow: 60,
  }),
  [POSE_POINT_LEFT]: pose(POSE_POINT_LEFT, "Point Left", {
    leftShoulder: 20, leftElbow: 100, leftWrist: 10,
    rightShoulder: -20, rightElbow: 60,
  }),
  [POSE_THINK]: pose(POSE_THINK, "Think", {
    leftShoulder: 15, leftElbow: 90, leftWrist: -30,
    head: 10, neck: 10,
  }),
  [POSE_HOLD_PROP]: pose(POSE_HOLD_PROP, "Hold Prop", {
    leftShoulder: -10, leftElbow: 70, leftWrist: 20,
    rightShoulder: -10, rightElbow: 70, rightWrist: -20,
  }),
  [POSE_CELEBRATE]: pose(POSE_CELEBRATE, "Celebrate", {
    leftShoulder: -40, leftElbow: 90,
    rightShoulder: 40, rightElbow: 90,
  }),
  [POSE_CONFUSED]: pose(POSE_CONFUSED, "Confused", {
    head: -15, neck: -15, leftShoulder: 10, rightShoulder: -10,
  }),
  [POSE_TALK]: pose(POSE_TALK, "Talk", {
    head: 5, neck: 5,
  }),
  [POSE_LISTEN]: pose(POSE_LISTEN, "Listen", {
    head: -5, neck: -5,
  }),
  [POSE_SURPRISED]: pose(POSE_SURPRISED, "Surprised", {
    head: -20, neck: -10, leftShoulder: 15, rightShoulder: -15,
  }),
  [POSE_AGREE]: pose(POSE_AGREE, "Agree", {
    head: 12, neck: 12,
  }),
};

export function poseById(poseId: PoseId): StickmanPose | undefined {
  return STICKMAN_POSES[poseId];
}

export function validatePoseAgainstRig(pose: StickmanPose, rig: StickmanRig): string | null {
  if (pose.rigId !== rig.id) return `Pose ${pose.id} references unknown rig ${pose.rigId}.`;
  for (const jointName of Object.keys(pose.joints) as JointName[]) {
    const joint = rig.joints.find((j) => j.name === jointName);
    if (!joint) return `Pose ${pose.id} references unknown joint ${jointName}.`;
    const angle = pose.joints[jointName];
    if (angle < joint.rangeDegrees.min || angle > joint.rangeDegrees.max) {
      return `Pose ${pose.id} joint ${jointName} angle ${angle} outside range [${joint.rangeDegrees.min}, ${joint.rangeDegrees.max}].`;
    }
  }
  return null;
}
