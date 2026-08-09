import { Router, type IRouter } from "express";
import { PredictMatchBody } from "@workspace/api-zod";

const router: IRouter = Router();
const predictionServiceUrl = "http://127.0.0.1:8000/predict";

/**
 * Retry the Python prediction service up to maxAttempts times, waiting
 * delayMs between each attempt. This covers the startup window (Python
 * takes ~10 s to load its model) and any transient restart/respawn gap.
 */
async function fetchPrediction(body: object): Promise<Response> {
  const maxAttempts = 5;
  const delayMs = 3000;
  let lastErr: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
    try {
      return await fetch(predictionServiceUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr;
}

router.post("/predict", async (req, res) => {
  const parsedBody = PredictMatchBody.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({ error: "homeTeam and awayTeam are required" });
    return;
  }

  try {
    const response = await fetchPrediction(parsedBody.data);
    const payload: unknown = await response.json();
    res.status(response.status).json(payload);
  } catch (error) {
    req.log.error({ err: error }, "Prediction service unavailable after retries");
    res.status(503).json({ error: "Prediction service unavailable" });
  }
});

export default router;
