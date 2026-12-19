/**
 * FrameAI Explainer API - Generates validated storyboard SceneJSON from natural language prompts.
 * Returns validated structured SceneJSON only, using whitelisted asset IDs.
 *
 * The same handler logic runs in two environments (no second AI backend):
 *   - this Vercel serverless function (default export)
 *   - root Vite dev middleware (src/server/frameaiExplainerDevApi.js)
 *
 * Validation dependency chain:
 *   - Production (Vercel): the pre-built ESM bundle in dist/,
 *     `dist/frameai-validation.bundle.js`, produced by `npm run bundle:api-validation`
 *     (part of `npm run build`). Imported as a plain .js file with an extension,
 *     so the Node.js runtime resolves it instead of failing with
 *     ERR_MODULE_NOT_FOUND on the TypeScript source.
 *   - Vite dev: falls back to the TypeScript source, which Vite resolves.
 */
let safeParseSceneJSON;
try {
  const mod = await import("../dist/frameai-validation.bundle.js");
  safeParseSceneJSON = mod.safeParseSceneJSON;
} catch {
  const mod = await import("../studio/src/contracts/scene-validation.zod.ts");
  safeParseSceneJSON = mod.safeParseSceneJSON;
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-1.5-flash";

/**
 * "generator-2d-scene" returns a single validated scene; anything else
 * (including "generator-2d") returns the full validated scenes array.
 */
export function isGenerator2DSceneMode(mode) {
  return mode === "generator-2d-scene";
}

const SYSTEM_INSTRUCTION = `You are FrameAI Explainer, an AI that creates illustrated explainer video storyboards for FrameCraft 2D Generator.
Your output must be a valid JSON array of SceneJSON objects (schema v1) that uses ONLY whitelisted asset IDs.
No extra text, no markdown fences, no executable markup, scripts, or arbitrary SVG/HTML/JS.

WHITELISTED ASSETS (use ONLY these IDs):
- Illustration rig: "rig.illustration.default" (illustrated character)
- Illustration poses (14): "illustration.idle", "illustration.walk", "illustration.point_right",
  "illustration.point_left", "illustration.think", "illustration.hold_prop", "illustration.celebrate",
  "illustration.confused", "illustration.talk", "illustration.listen", "illustration.surprised",
  "illustration.agree", "illustration.sit", "illustration.wave"
- Illustration props (8): "illustration.coin", "illustration.arrow", "illustration.chart",
  "illustration.document", "illustration.lightbulb", "illustration.checkmark", "illustration.calendar",
  "illustration.phone"
- Layouts (6): "layout.title.opening", "layout.character.text",
  "layout.character.object.sideBySide", "layout.chart.data", "layout.process.steps",
  "layout.fullscreen.visual"

SCENEJSON SCHEMA (v1) — every scene object must satisfy:
{
  "schemaVersion": 1,
  "sceneId": "string (unique per scene)",
  "title": "string",
  "createdAt": "ISO8601 datetime with timezone offset, e.g. 2026-12-18T00:00:00+00:00",
  "updatedAt": "ISO8601 datetime with timezone offset",
  "durationSeconds": positive number (recommend 4-10),
  "frameRate": 24,
  "canvas": { "width": 1920, "height": 1080, "aspectPreset": "16:9", "background": "#0A0A2C" },
  "layers": [{ "id": "layer-1", "name": "Main", "visible": true, "locked": false }],
  "elements": [ ... ],
  "layout": optional layout preset config (see below),
  "audio": optional; omit unless narration is required
}

Element kinds (use illustration rig/poses/props for primary visuals):
- illustration: { kind: "illustration", rigId: "rig.illustration.default",
  poseId: <one of the 14 illustration poses>, transform: {...}, layerId, zIndex }
- illustrationProp: { kind: "illustrationProp", propId: <one of the 8 illustration props>,
  transform: {...}, layerId, zIndex }
- stickman: { kind: "stickman", rigId: "rig.stickman.default", poseId: <stickman pose>, ... }
- prop: { kind: "prop", propId: <stickman prop id>, ... }

Transform: x/y in canvas units (center = 0,0), scaleX/scaleY positive, rotationDegrees, opacity 0-1.

Layout preset configs (exact fields):
- layout.title.opening: { layoutId, anchor: "center" | "top" | "bottom" }
- layout.character.text: { layoutId, characterPosition: "left" | "right", textSide: "left" | "right" }
- layout.character.object.sideBySide: { layoutId, characterPosition, objectPosition: "left" | "right", gap: positive number }
- layout.chart.data: { layoutId, chartPosition: "left" | "right" | "top" | "bottom", showLegend?: boolean }
- layout.process.steps: { layoutId, stepCount: positive integer, orientation: "horizontal" | "vertical" }
- layout.fullscreen.visual: { layoutId, fit: "contain" | "cover" }

RULES:
1. Output ONLY a JSON array of SceneJSON objects. No extra text, no markdown.
2. Each scene 4-10 seconds. Total scenes 3-8 for a typical explainer.
3. createdAt/updatedAt must be ISO8601 datetimes with a timezone offset.
4. Use illustration rig/poses/props for the primary visuals.
5. Include one layout preset per scene.
6. NEVER use non-whitelisted IDs. NEVER generate arbitrary SVG/HTML/JS.`;

/** Shared request handler. Returns { status, body } for any HTTP adapter. */
export async function handleFrameAIExplainerRequest(request, payload) {
  if (request.method !== "POST") {
    return { status: 405, body: { error: "Only POST requests are supported." } };
  }

  const { prompt, mode } = payload || {};

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return { status: 400, body: { error: "Missing prompt in request body." } };
  }

  if (!GEMINI_API_KEY) {
    return { status: 500, body: { error: "GEMINI_API_KEY environment variable is not configured." } };
  }

  try {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `${SYSTEM_INSTRUCTION}\n\nUser Request: ${prompt}\n\nReturn ONLY the JSON array of SceneJSON objects.`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.5,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return { status: response.status, body: { error: `Gemini API error: ${errText}` } };
    }

    const data = await response.json();
    const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!candidateText) {
      return { status: 500, body: { error: "Invalid or empty response received from Gemini API." } };
    }

    let scenes;
    try {
      scenes = JSON.parse(candidateText);
    } catch (parseErr) {
      console.error("Failed to parse AI response as JSON:", candidateText);
      return { status: 500, body: { error: "AI returned invalid JSON format." } };
    }

    if (!Array.isArray(scenes)) {
      return { status: 500, body: { error: "AI response must be a JSON array of scenes." } };
    }

    // Validate each scene with Zod against the SceneJSON schema + whitelisted assets.
    const validatedScenes = [];
    const errors = [];

    for (let i = 0; i < scenes.length; i++) {
      const result = safeParseSceneJSON(scenes[i]);
      if (result.success) {
        validatedScenes.push(result.data);
      } else {
        errors.push(`Scene ${i}: ${result.error.message}`);
      }
    }

    if (validatedScenes.length === 0) {
      return { status: 500, body: { error: "All scenes failed validation.", details: errors } };
    }

    if (errors.length > 0) {
      console.warn("Some scenes failed validation:", errors);
    }

    // Response contracts:
    //   mode "generator-2d-scene" -> { scene: ... }
    //   anything else (e.g. "generator-2d") -> { scenes: [...] }
    if (isGenerator2DSceneMode(mode)) {
      return {
        status: 200,
        body: {
          scene: validatedScenes[0],
          warnings: errors.length > 0 ? errors : undefined,
        },
      };
    }

    return {
      status: 200,
      body: {
        scenes: validatedScenes,
        warnings: errors.length > 0 ? errors : undefined,
      },
    };
  } catch (error) {
    console.error("FrameAI Explainer error:", error);
    return { status: 500, body: { error: error.message || "Internal server error in FrameAI Explainer." } };
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
  }

  const payload = req.body || {};
  const result = await handleFrameAIExplainerRequest(req, payload);
  return res.status(result.status).json(result.body);
}
