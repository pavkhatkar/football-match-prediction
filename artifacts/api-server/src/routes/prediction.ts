import { Router, type IRouter } from "express";
import { PredictMatchBody } from "@workspace/api-zod";

const router: IRouter = Router();
const predictionServiceUrl = "http://127.0.0.1:8000/predict";

router.post("/predict", async (req, res) => {
  const parsedBody = PredictMatchBody.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({ error: "homeTeam and awayTeam are required" });
    return;
  }

  try {
    const response = await fetch(predictionServiceUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsedBody.data),
    });
    const payload: unknown = await response.json();
    res.status(response.status).json(payload);
  } catch (error) {
    req.log.error({ err: error }, "Prediction service unavailable");
    res.status(503).json({ error: "Prediction service unavailable" });
  }
});

export default router;