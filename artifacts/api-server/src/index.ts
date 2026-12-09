import { createServer } from "http";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import app from "./app";
import { initChatSocket } from "./lib/chatSocket";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// One process can also serve the built web app (artifacts/conciergo/dist/public), so a host that runs
// a single Node server gets the web, the API and live chat on one domain. Vercel serves the web itself
// and never runs this file, so it is unaffected.
const staticDir = process.env["STATIC_DIR"] ? path.resolve(process.env["STATIC_DIR"]) : null;
if (staticDir) {
  const indexHtml = path.join(staticDir, "index.html");
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`STATIC_DIR has no index.html: ${staticDir}`);
  }
  app.use(
    "/assets",
    express.static(path.join(staticDir, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }),
  );
  app.use(express.static(staticDir, { index: false, maxAge: 0 }));
  app.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api/")) return next();
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(indexHtml);
  });
  logger.info({ staticDir }, "Serving the web app");
}

const httpServer = createServer(app);
initChatSocket(httpServer);

httpServer.listen(port, (err?: Error) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});
