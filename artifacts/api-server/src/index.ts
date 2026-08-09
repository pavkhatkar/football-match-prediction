import { spawn } from "node:child_process";
import app from "./app";
import { logger } from "./lib/logger";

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
const pythonProcess = spawn(
  "python",
  [
    "../../python-project/src/python_project/RetrieveData.py",
    "--port",
    "8000",
  ],
  {
    cwd: process.cwd(),
    stdio: "inherit",
  },
);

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