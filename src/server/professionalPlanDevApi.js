import {
  handleProfessionalPlanRequest,
  MAX_PROFESSIONAL_PLAN_BODY_BYTES,
} from "./professionalPlan.js";

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let byteLength = 0;
    let bodyTooLarge = false;

    request.on("data", (chunk) => {
      if (bodyTooLarge) return;
      byteLength += Buffer.byteLength(chunk);
      if (byteLength > MAX_PROFESSIONAL_PLAN_BODY_BYTES) {
        bodyTooLarge = true;
        return;
      }
      chunks.push(Buffer.from(chunk));
    });

    request.on("end", () => {
      if (bodyTooLarge) {
        reject(Object.assign(new Error("The project details are too large."), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Send project details as valid JSON."), { status: 400 }));
      }
    });

    request.on("error", reject);
  });
}

function sendJson(response, status, body) {
  response.statusCode = status;
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.end(JSON.stringify(body));
}

export default function professionalPlanDevApi() {
  return {
    name: "framecraft-professional-plan-api",
    configureServer(server) {
      server.middlewares.use("/api/generate-plan", async (request, response) => {
        if (request.method !== "POST") {
          sendJson(response, 405, { error: "Only POST requests are supported." });
          return;
        }

        try {
          const payload = await readJsonBody(request);
          const result = await handleProfessionalPlanRequest(request, payload);
          sendJson(response, result.status, result.body);
        } catch (error) {
          sendJson(response, error.status || 400, {
            error: error.message || "The request could not be processed.",
          });
        }
      });
    },
  };
}
