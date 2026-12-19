/**
 * Unified, deterministic, DOM-free SVG/vector animation engine.
 *
 * Consumes a validated SceneJSON and a frame index and returns a plain
 * SVG node tree (SvgFrame). It re-checks whitelisted rig, pose, prop and
 * layout IDs, resolves the stickman/illustration forward kinematics, renders
 * reusable props as geometry, applies layout presets as placement hints (explicit
 * element transforms take precedence), and optionally applies motion
 * presets. No executable markup, scripts, or AI-generated content is
 * produced or executed.
 */

import type { SceneJSON, Transform2D } from "../../contracts/scene-schema";
import { isStickman, isProp, isIllustration, isIllustrationProp } from "../../contracts/scene-schema";
import { STICKMAN_RIG } from "../../scene/rig/stickman-rig";
import { STICKMAN_POSES, poseById, validatePoseAgainstRig } from "../../scene/poses/stickman-poses";
import { REUSABLE_PROPS } from "../../scene/props/reusable-props";
import { ILLUSTRATION_RIG, ILLUSTRATION_POSES, illustrationPoseById, validateIllustrationPoseAgainstRig, ILLUSTRATION_REUSABLE_PROPS, type IllustrationLayerName } from "../../contracts/illustration-assets";
import { isWhitelistedAssetId } from "../../contracts/scene-validation.zod";
import { isWhitelistedLayoutId } from "../../contracts/scene-layouts";
import type { LayoutConfig } from "../../contracts/scene-layouts";
import type {
  SvgNode,
  SvgFrame,
  RenderResult,
  RenderFrameInput,
  AnimationEngineOptions,
} from "./types";
import { presetById, sceneClock } from "./motion-presets";

const DEG = Math.PI / 180;

function svgNode(
  tag: string,
  attrs: Record<string, string | number> = {},
  children: SvgNode[] = [],
): SvgNode {
  return { tag, attrs, children };
}

/**
 * Forward kinematics for the articulated stickman rig.
 *
 * Computes world joint positions (rig units, with the rig transform applied)
 * from rig defaults + pose angle offsets. Parents are resolved before
 * children, matching the rig's joint declaration order.
 */
export function forwardKinematics(
  rig: typeof STICKMAN_RIG,
  pose: (typeof STICKMAN_POSES)[keyof typeof STICKMAN_POSES],
  transform: Transform2D,
): Record<string, { x: number; y: number }> {
  const locals: Record<string, { x: number; y: number; angle: number }> = {};

  for (const joint of rig.joints) {
    const poseAngle = pose.joints[joint.name] ?? 0;
    if (joint.parent === null) {
      locals[joint.name] = {
        x: 0,
        y: 0,
        angle: joint.angleDegrees + poseAngle,
      };
    } else {
      const parent = locals[joint.parent];
      const rad = parent.angle * DEG;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const lx = joint.position.x * cos - joint.position.y * sin;
      const ly = joint.position.x * sin + joint.position.y * cos;
      locals[joint.name] = {
        x: parent.x + lx,
        y: parent.y + ly,
        angle: parent.angle + joint.angleDegrees + poseAngle,
      };
    }
  }

  const sx = transform.scaleX;
  const sy = transform.scaleY;
  const rotRad = transform.rotationDegrees * DEG;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);

  const result: Record<string, { x: number; y: number }> = {};
  for (const joint of rig.joints) {
    const l = locals[joint.name];
    const xs = l.x * sx;
    const ys = l.y * sy;
    result[joint.name] = {
      x: xs * cosR - ys * sinR + transform.x,
      y: xs * sinR + ys * cosR + transform.y,
    };
  }
  return result;
}

/**
 * Forward kinematics for the layered illustration rig.
 *
 * Computes world joint positions (rig units, with the rig transform applied)
 * from rig defaults + pose angle offsets. Parents are resolved before
 * children, matching the rig's joint declaration order.
 */
export function illustrationForwardKinematics(
  rig: typeof ILLUSTRATION_RIG,
  pose: (typeof ILLUSTRATION_POSES)[keyof typeof ILLUSTRATION_POSES],
  transform: Transform2D,
): Record<string, { x: number; y: number }> {
  const locals: Record<string, { x: number; y: number; angle: number }> = {};

  for (const joint of rig.joints) {
    const poseAngle = pose.joints[joint.name as keyof typeof pose.joints] ?? 0;
    if (joint.parent === null) {
      locals[joint.name] = {
        x: 0,
        y: 0,
        angle: joint.angleDegrees + poseAngle,
      };
    } else {
      const parent = locals[joint.parent];
      const rad = parent.angle * DEG;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const lx = joint.position.x * cos - joint.position.y * sin;
      const ly = joint.position.x * sin + joint.position.y * cos;
      locals[joint.name] = {
        x: parent.x + lx,
        y: parent.y + ly,
        angle: parent.angle + joint.angleDegrees + poseAngle,
      };
    }
  }

  const sx = transform.scaleX;
  const sy = transform.scaleY;
  const rotRad = transform.rotationDegrees * DEG;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);

  const result: Record<string, { x: number; y: number }> = {};
  for (const joint of rig.joints) {
    const l = locals[joint.name];
    const xs = l.x * sx;
    const ys = l.y * sy;
    result[joint.name] = {
      x: xs * cosR - ys * sinR + transform.x,
      y: xs * sinR + ys * cosR + transform.y,
    };
  }
  return result;
}

/**
 * Build geometry for a reusable prop, centred at its local origin.
 * The caller positions it with a group transform.
 */
function buildPropGeometry(prop: (typeof REUSABLE_PROPS)[keyof typeof REUSABLE_PROPS]): SvgNode {
  const size = prop.sizeUnits;
  const half = size / 2;
  const baseAttrs = {
    stroke: "currentColor",
    "stroke-width": 2,
    fill: "none",
  } as Record<string, string | number>;

  let geometry: SvgNode;
  if (prop.shape === "circle") {
    geometry = svgNode("circle", { ...baseAttrs, r: half });
  } else if (prop.shape === "rect") {
    geometry = svgNode("rect", {
      ...baseAttrs,
      x: -half,
      y: -half,
      width: size,
      height: size,
    });
  } else {
    // triangle pointing up
    geometry = svgNode("polygon", {
      ...baseAttrs,
      points: `0,-${half} ${half},${half} -${half},${half}`,
    });
  }
  return geometry;
}

/**
 * Build geometry for an illustration prop, centred at its local origin.
 * The caller positions it with a group transform.
 * Renders layers in order: shadow, base, detail, highlight.
 */
function buildIllustrationPropGeometry(prop: (typeof ILLUSTRATION_REUSABLE_PROPS)[keyof typeof ILLUSTRATION_REUSABLE_PROPS]): SvgNode[] {
  const size = prop.sizeUnits;
  const baseAttrs = {
    stroke: "currentColor",
    "stroke-width": 2,
    fill: "none",
  } as Record<string, string | number>;

  const layers: SvgNode[] = [];

  // Shadow layer (always first, offset slightly)
  layers.push(svgNode("g", { opacity: 0.2, transform: "translate(2, 2)" }, [
    buildPropGeometryForShape(prop.shape, size, baseAttrs),
  ]));

  // Base layer
  layers.push(svgNode("g", {}, [
    buildPropGeometryForShape(prop.shape, size, baseAttrs),
  ]));

  // Detail layer (if applicable)
  if (prop.layers.includes("detail")) {
    layers.push(buildDetailLayer(prop.shape, size, baseAttrs));
  }

  // Highlight layer (if applicable)
  if (prop.layers.includes("highlight")) {
    layers.push(buildHighlightLayer(prop.shape, size, baseAttrs));
  }

  return layers;
}

function buildPropGeometryForShape(shape: string, size: number, baseAttrs: Record<string, string | number>): SvgNode {
  const half = size / 2;
  if (shape === "circle") {
    return svgNode("circle", { ...baseAttrs, r: half });
  } else if (shape === "rect") {
    return svgNode("rect", {
      ...baseAttrs,
      x: -half,
      y: -half,
      width: size,
      height: size,
    });
  } else {
    // triangle pointing up
    return svgNode("polygon", {
      ...baseAttrs,
      points: `0,-${half} ${half},${half} -${half},${half}`,
    });
  }
}

function buildDetailLayer(shape: string, size: number, baseAttrs: Record<string, string | number>): SvgNode {
  const half = size / 2;
  // Simple detail geometry based on shape
  if (shape === "circle") {
    return svgNode("circle", {
      ...baseAttrs,
      r: half * 0.5,
      fill: "currentColor",
      stroke: "none",
    });
  } else if (shape === "rect") {
    return svgNode("rect", {
      ...baseAttrs,
      x: -half * 0.6,
      y: -half * 0.6,
      width: size * 0.6,
      height: size * 0.6,
      fill: "currentColor",
      stroke: "none",
    });
  } else {
    return svgNode("polygon", {
      ...baseAttrs,
      points: `0,-${half * 0.5} ${half * 0.5},${half * 0.5} -${half * 0.5},${half * 0.5}`,
      fill: "currentColor",
      stroke: "none",
    });
  }
}

function buildHighlightLayer(shape: string, size: number, baseAttrs: Record<string, string | number>): SvgNode {
  const half = size / 2;
  // Simple highlight geometry (top edge)
  if (shape === "circle") {
    return svgNode("path", {
      d: `M ${-half * 0.7} ${-half * 0.3} Q 0 ${-half * 0.7} ${half * 0.7} ${-half * 0.3}`,
      ...baseAttrs,
      "stroke-width": 1.5,
      fill: "none",
      stroke: "currentColor",
      opacity: 0.6,
    });
  } else if (shape === "rect") {
    return svgNode("line", {
      x1: -half,
      y1: -half,
      x2: half,
      y2: -half,
      ...baseAttrs,
      "stroke-width": 1.5,
      opacity: 0.6,
    });
  } else {
    return svgNode("line", {
      x1: 0,
      y1: -half,
      x2: half * 0.7,
      y2: half * 0.3,
      ...baseAttrs,
      "stroke-width": 1.5,
      opacity: 0.6,
    });
  }
}

function propGroupNode(
  prop: (typeof REUSABLE_PROPS)[keyof typeof REUSABLE_PROPS],
  transform: Transform2D,
  centerX: number,
  centerY: number,
): SvgNode {
  const cx = transform.x + prop.anchor.x * transform.scaleX + centerX;
  const cy = transform.y + prop.anchor.y * transform.scaleY + centerY;
  const geometry = buildPropGeometry(prop);
  return svgNode("g", {
    transform: `translate(${cx} ${cy}) rotate(${transform.rotationDegrees}) scale(${transform.scaleX} ${transform.scaleY})`,
    opacity: transform.opacity,
  }, [geometry]);
}

function illustrationPropGroupNode(
  prop: (typeof ILLUSTRATION_REUSABLE_PROPS)[keyof typeof ILLUSTRATION_REUSABLE_PROPS],
  transform: Transform2D,
  centerX: number,
  centerY: number,
): SvgNode {
  const cx = transform.x + prop.anchor.x * transform.scaleX + centerX;
  const cy = transform.y + prop.anchor.y * transform.scaleY + centerY;
  const layers = buildIllustrationPropGeometry(prop);
  return svgNode("g", {
    transform: `translate(${cx} ${cy}) rotate(${transform.rotationDegrees}) scale(${transform.scaleX} ${transform.scaleY})`,
    opacity: transform.opacity,
  }, layers);
}

function stickmanGroupNode(
  rig: typeof STICKMAN_RIG,
  pose: (typeof STICKMAN_POSES)[keyof typeof STICKMAN_POSES],
  transform: Transform2D,
  centerX: number,
  centerY: number,
): SvgNode {
  const joints = forwardKinematics(rig, pose, transform);
  const limbScale = Math.max(transform.scaleX, transform.scaleY);
  const limbNodes = rig.limbs.map((limb) => {
    const a = joints[limb.from];
    const b = joints[limb.to];
    const strokeWidth = Math.max(0.5, limb.thickness * limbScale);
    return svgNode("line", {
      x1: a.x + centerX,
      y1: a.y + centerY,
      x2: b.x + centerX,
      y2: b.y + centerY,
      stroke: "currentColor",
      "stroke-width": strokeWidth,
      "stroke-linecap": "round",
    });
  });
  const head = joints.head;
  const headRadius = Math.max(2, 6 * limbScale);
  return svgNode("g", {
    opacity: transform.opacity,
  }, [
    ...limbNodes,
    svgNode("circle", {
      cx: head.x + centerX,
      cy: head.y + centerY,
      r: headRadius,
      stroke: "currentColor",
      "stroke-width": 2,
      fill: "none",
    }),
  ]);
}

/**
 * Render the layered illustration rig.
 * Each limb renders its layers in back-to-front order (layerOrder).
 */
function illustrationGroupNode(
  rig: typeof ILLUSTRATION_RIG,
  pose: (typeof ILLUSTRATION_POSES)[keyof typeof ILLUSTRATION_POSES],
  transform: Transform2D,
  centerX: number,
  centerY: number,
): SvgNode {
  const joints = illustrationForwardKinematics(rig, pose, transform);
  const limbScale = Math.max(transform.scaleX, transform.scaleY);

  // Build limb geometry grouped by layer
  const layerNodes: Map<IllustrationLayerName, SvgNode[]> = new Map();

  for (const limb of rig.limbs) {
    const a = joints[limb.from];
    const b = joints[limb.to];
    const strokeWidth = Math.max(0.5, limb.thickness * limbScale);

    const limbLine = svgNode("line", {
      x1: a.x + centerX,
      y1: a.y + centerY,
      x2: b.x + centerX,
      y2: b.y + centerY,
      stroke: "currentColor",
      "stroke-width": strokeWidth,
      "stroke-linecap": "round",
    });

    const layers = rig.limbLayers[limb.id as keyof typeof rig.limbLayers];
    if (layers) {
      for (const layerName of layers) {
        if (!layerNodes.has(layerName)) {
          layerNodes.set(layerName, []);
        }
        layerNodes.get(layerName)!.push(limbLine);
      }
    }
  }

  // Head circle
  const head = joints.head;
  const headRadius = Math.max(2, 8 * limbScale);
  const headCircle = svgNode("circle", {
    cx: head.x + centerX,
    cy: head.y + centerY,
    r: headRadius,
    stroke: "currentColor",
    "stroke-width": 2,
    fill: "none",
  });

  // Face features (simple eyes/mouth for idle pose)
  const faceFeatures = svgNode("g", {}, [
    svgNode("circle", {
      cx: head.x + centerX - 3 * limbScale,
      cy: head.y + centerY - 3 * limbScale,
      r: Math.max(1, 1.5 * limbScale),
      fill: "currentColor",
    }),
    svgNode("circle", {
      cx: head.x + centerX + 3 * limbScale,
      cy: head.y + centerY - 3 * limbScale,
      r: Math.max(1, 1.5 * limbScale),
      fill: "currentColor",
    }),
    svgNode("path", {
      d: `M ${head.x + centerX - 4 * limbScale} ${head.y + centerY + 2 * limbScale} Q ${head.x + centerX} ${head.y + centerY + 6 * limbScale} ${head.x + centerX + 4 * limbScale} ${head.y + centerY + 2 * limbScale}`,
      stroke: "currentColor",
      "stroke-width": 1.5,
      fill: "none",
      "stroke-linecap": "round",
    }),
  ]);

  layerNodes.get("headBack")?.push(headCircle);
  layerNodes.get("headFront")?.push(headCircle);
  layerNodes.get("faceFeatures")?.push(...faceFeatures.children);

  // Build final group with layers in correct order
  const layerGroups: SvgNode[] = [];
  for (const layerName of rig.layerOrder) {
    const nodes = layerNodes.get(layerName);
    if (nodes && nodes.length > 0) {
      layerGroups.push(svgNode("g", { "data-layer": layerName }, nodes));
    }
  }

  return svgNode("g", {
    opacity: transform.opacity,
  }, layerGroups);
}

/**
 * Layout placement hints derived from the six whitelisted layout presets.
 * Returns a base Transform2D suggestion; explicit element transforms take
 * precedence and override every property of this hint.
 */
export function layoutHintForElement(
  layout: LayoutConfig,
  element: { kind: "stickman" | "prop" | "illustration" | "illustrationProp"; transform: Transform2D },
  index: number,
  canvas: { width: number; height: number },
  allElements: Array<{ kind: "stickman" | "prop" | "illustration" | "illustrationProp" }>,
): Transform2D {
  const W = canvas.width;
  const H = canvas.height;
  const isStick = element.kind === "stickman" || element.kind === "illustration";
  const isProp = element.kind === "prop" || element.kind === "illustrationProp";
  const stickIndex = allElements.slice(0, index).filter((e) => e.kind === "stickman" || e.kind === "illustration").length;
  const propIndex = allElements.slice(0, index).filter((e) => e.kind === "prop" || e.kind === "illustrationProp").length;

  const base: Transform2D = {
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotationDegrees: 0,
    opacity: 1,
  };

  switch (layout.layoutId) {
    case "layout.title.opening":
      base.y =
        layout.anchor === "top"
          ? -H / 4
          : layout.anchor === "bottom"
            ? H / 4
            : 0;
      return base;
    case "layout.character.text": {
      const side = isStick ? layout.characterPosition : layout.textSide;
      base.x = side === "left" ? -W / 4 : W / 4;
      return base;
    }
    case "layout.character.object.sideBySide": {
      if (isStick) {
        base.x = layout.characterPosition === "left" ? -layout.gap / 2 : layout.gap / 2;
      } else {
        base.x = layout.objectPosition === "left" ? -layout.gap / 2 : layout.gap / 2;
      }
      return base;
    }
    case "layout.chart.data": {
      if (!isProp) return base;
      switch (layout.chartPosition) {
        case "left":
          base.x = -W / 4;
          break;
        case "right":
          base.x = W / 4;
          break;
        case "top":
          base.y = -H / 4;
          break;
        case "bottom":
          base.y = H / 4;
          break;
      }
      return base;
    }
    case "layout.process.steps": {
      const n = Math.max(allElements.length, layout.stepCount);
      const stepW = W / (n + 1);
      if (layout.orientation === "horizontal") {
        base.x = (stickIndex + propIndex + 1) * stepW - W / 2;
      } else {
        base.y = (stickIndex + propIndex + 1) * stepW - H / 2;
      }
      return base;
    }
    case "layout.fullscreen.visual": {
      const s =
        layout.fit === "contain" ? Math.min(W, H) / 180 : Math.max(W, H) / 180;
      base.scaleX = s;
      base.scaleY = s;
      return base;
    }
    default:
      return base;
  }
}

function resolveElementTransform(
  scene: SceneJSON,
  element: { kind: "stickman" | "prop" | "illustration" | "illustrationProp"; transform: Transform2D },
  index: number,
  options: AnimationEngineOptions | undefined,
  warnings: string[],
): Transform2D {
  let hint: Transform2D | undefined;
  if (scene.layout) {
    hint = layoutHintForElement(scene.layout, element, index, scene.canvas, scene.elements);
  }
  // Layout hint is the base; explicit element transform takes precedence.
  const merged: Transform2D = hint ? { ...hint } : { ...element.transform };
  const finalTransform: Transform2D = { ...merged, ...element.transform };

  const presetRef = options?.elementPresets?.find((p) => p.elementIndex === index);
  if (presetRef) {
    const preset = presetById(presetRef.presetId);
    if (preset) {
      const delta = preset(presetRef.progress, presetRef.config);
      Object.assign(finalTransform, delta);
    } else {
      warnings.push(`Motion preset "${presetRef.presetId}" is not registered.`);
    }
  }

  return finalTransform;
}

export function renderFrame(input: RenderFrameInput): RenderResult {
  const { scene, frameIndex, options } = input;
  const warnings: string[] = [];

  // Whitelist guard: layout ID.
  if (scene.layout && !isWhitelistedLayoutId(scene.layout.layoutId)) {
    throw new Error(`Layout id "${scene.layout.layoutId}" is not whitelisted.`);
  }

  const clock = sceneClock(scene.durationSeconds, scene.frameRate);
  const frameIndexClamped = Math.min(clock.frameCount - 1, Math.max(0, frameIndex));
  const timeSeconds = frameIndexClamped / scene.frameRate;

  const centerX = scene.canvas.width / 2;
  const centerY = scene.canvas.height / 2;
  const rig = STICKMAN_RIG;

  const nodes: SvgNode[] = [];
  nodes.push(
    svgNode("rect", {
      x: 0,
      y: 0,
      width: scene.canvas.width,
      height: scene.canvas.height,
      fill: scene.canvas.background,
    }),
  );

  const rootChildren: SvgNode[] = [];

  scene.elements.forEach((element, elementIndex) => {
    if (isStickman(element)) {
      // Whitelist guard: rig + pose IDs.
      if (!isWhitelistedAssetId(element.rigId)) {
        throw new Error(`Rig id "${element.rigId}" is not whitelisted.`);
      }
      if (!isWhitelistedAssetId(element.poseId)) {
        throw new Error(`Pose id "${element.poseId}" is not whitelisted.`);
      }
      const pose = poseById(element.poseId);
      if (!pose) {
        throw new Error(`Pose id "${element.poseId}" is not registered.`);
      }
      const poseError = validatePoseAgainstRig(pose, rig);
      if (poseError) {
        throw new Error(poseError);
      }

      const transform = resolveElementTransform(scene, element, elementIndex, options, warnings);
      rootChildren.push(stickmanGroupNode(rig, pose, transform, centerX, centerY));
    } else if (isProp(element)) {
      // Whitelist guard: prop ID.
      if (!isWhitelistedAssetId(element.propId)) {
        throw new Error(`Prop id "${element.propId}" is not whitelisted.`);
      }
      const prop = REUSABLE_PROPS[element.propId];
      if (!prop) {
        throw new Error(`Prop id "${element.propId}" is not registered.`);
      }

      const transform = resolveElementTransform(scene, element, elementIndex, options, warnings);
      rootChildren.push(propGroupNode(prop, transform, centerX, centerY));
    } else if (isIllustration(element)) {
      // Whitelist guard: illustration rig + pose IDs.
      if (!isWhitelistedAssetId(element.rigId)) {
        throw new Error(`Illustration rig id "${element.rigId}" is not whitelisted.`);
      }
      if (!isWhitelistedAssetId(element.poseId)) {
        throw new Error(`Illustration pose id "${element.poseId}" is not whitelisted.`);
      }
      const pose = illustrationPoseById(element.poseId);
      if (!pose) {
        throw new Error(`Illustration pose id "${element.poseId}" is not registered.`);
      }
      const poseError = validateIllustrationPoseAgainstRig(pose, ILLUSTRATION_RIG);
      if (poseError) {
        throw new Error(poseError);
      }

      const transform = resolveElementTransform(scene, element, elementIndex, options, warnings);
      rootChildren.push(illustrationGroupNode(ILLUSTRATION_RIG, pose, transform, centerX, centerY));
    } else if (isIllustrationProp(element)) {
      // Whitelist guard: illustration prop ID.
      if (!isWhitelistedAssetId(element.propId)) {
        throw new Error(`Illustration prop id "${element.propId}" is not whitelisted.`);
      }
      const prop = ILLUSTRATION_REUSABLE_PROPS[element.propId];
      if (!prop) {
        throw new Error(`Illustration prop id "${element.propId}" is not registered.`);
      }

      const transform = resolveElementTransform(scene, element, elementIndex, options, warnings);
      rootChildren.push(illustrationPropGroupNode(prop, transform, centerX, centerY));
    }
  });

  nodes.push(svgNode("g", {}, rootChildren));

  const frame: SvgFrame = {
    frameIndex: frameIndexClamped,
    timeSeconds,
    durationSeconds: scene.durationSeconds,
    frameRate: scene.frameRate,
    width: scene.canvas.width,
    height: scene.canvas.height,
    viewBox: `0 0 ${scene.canvas.width} ${scene.canvas.height}`,
    background: scene.canvas.background,
    nodes,
  };

  return { frame, warnings };
}