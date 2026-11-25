import { handleProfessionalPlanRequest } from "../src/server/professionalPlan.js";

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");

  const result = await handleProfessionalPlanRequest(request, request.body);
  response.status(result.status).json(result.body);
}
