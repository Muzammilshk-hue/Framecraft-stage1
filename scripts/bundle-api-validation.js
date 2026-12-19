/**
 * Builds the FrameAI Explainer API's TypeScript validation dependency chain
 * as a single plain-JS ESM bundle for the Vercel Node.js runtime.
 *
 * Bundles studio/src/contracts/scene-validation.zod.ts (the strict Zod v4
 * SceneJSON schemas, all whitelisted rig/pose/prop/layout asset IDs, and the
 * parse/safeParse validation logic) together with every internal dependency
 * and zod itself. api/frameai-explainer.js can then import a plain .js file
 * with an extension instead of a TypeScript source file, which Node.js
 * cannot resolve natively (ERR_MODULE_NOT_FOUND).
 *
 * All SceneJSON schemas, asset whitelists, and validation logic are
 * preserved unchanged; this is purely a compilation step.
 *
 * Part of `npm run build`; it runs after the Vite builds so dist/ is intact.
 */
import * as esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["studio/src/contracts/scene-validation.zod.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node18",
  outfile: "dist/frameai-validation.bundle.js",
  logLevel: "info",
});
