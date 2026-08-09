import { execSync } from "node:child_process";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import app from "./app";
import { logger } from "./lib/logger";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pythonScriptPath = resolve(
  __dirname,
  "../../../python-project/src/python_project/RetrieveData.py",
);

const rawPort = process.env["PORT"];
if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/**
 * Ensure port 8000 is free before spawning Python.
 * Handles orphaned Python processes left by previous deployment startup cycles
 * that were killed with SIGKILL (bypassing the SIGTERM cleanup handler).
 */
await new Promise<void>((resolve) => {
  const probe = createServer();
  probe.once("error", () => {
    // Something is already on port 8000 – kill it.
    logger.warn("Port 8000 in use; freeing it before starting Python service");
    try {
      execSync("lsof -ti:8000 | xargs kill -9 2>/dev/null || true", {
        stdio: "ignore",
        shell: true,
      });
    } catch {}
    try {
      execSync("fuser -k 8000/tcp 2>/dev/null || true", {
        stdio: "ignore",
        shell: true,
      });
    } catch {}
    setTimeout(resolve, 1000); // give the OS time to release the port
  });
  probe.once("listening", () => probe.close(resolve)); // port was free
  probe.listen(8000, "127.0.0.1");
});

let currentPython = spawnPython();

function spawnPython() {
  logger.info({ path: pythonScriptPath }, "Spawning Python prediction service");

  const proc = spawn("python3", [pythonScriptPath, "--port", "8000"], {
    stdio: ["ignore", "pipe", "pipe"],
  });

  // Route Python's stdout/stderr through pino so the lines appear in the
  // Replit deployment log (which only captures structured JSON from pino,
  // not raw child-process output written through stdio inheritance).
  createInterface({ input: proc.stdout! }).on("line", (line) => {
    logger.info({ source: "python" }, line);
  });
  createInterface({ input: proc.stderr! }).on("line", (line) => {
    logger.warn({ source: "python" }, line);
  });

  proc.on("error", (err) => {
    logger.error({ err }, "Python prediction service failed to start");
    scheduleRespawn();
  });

  proc.on("exit", (code, signal) => {
    logger.error(
      { code, signal },
      "Python prediction service exited; respawning in 3 s",
    );
    scheduleRespawn();
  });

  return proc;
}

function scheduleRespawn() {
  setTimeout(() => {
    currentPython = spawnPython();
  }, 3000);
}

const server = app.listen(port, () => {
  logger.info({ port }, "Server listening");
});

process.on("SIGTERM", () => {
  currentPython.kill();
  server.close();
});

process.on("SIGINT", () => {
  currentPython.kill();
  server.close();
});
