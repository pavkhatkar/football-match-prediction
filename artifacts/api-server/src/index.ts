import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import app from "./app";
import { logger } from "./lib/logger";

// Resolve the Python script path relative to this file's location so the path
// works regardless of the working directory (dev vs. production).
const __dirname = dirname(fileURLToPath(import.meta.url));
const pythonScriptPath = resolve(
  __dirname,
  "../../../python-project/src/python_project/RetrieveData.py",
);

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Start the existing Python prediction service.
const pythonProcess = spawn("python", [pythonScriptPath, "--port", "8000"], {
  stdio: "inherit",
});

pythonProcess.on("error", (error) => {
  logger.error({ err: error }, "Failed to start Python prediction service");
});

pythonProcess.on("exit", (code) => {
  if (code !== 0) {
    logger.error(
      { code },
      "Python prediction service stopped unexpectedly",
    );
  }
});

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    pythonProcess.kill();
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  logger.info("Python prediction service started on port 8000");
});

process.on("SIGTERM", () => {
  pythonProcess.kill();
  server.close();
});

process.on("SIGINT", () => {
  pythonProcess.kill();
  server.close();
});