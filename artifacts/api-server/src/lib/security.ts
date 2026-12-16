import type { Request, Response, NextFunction } from "express";

// Browsers may call the API cross-origin only from the app itself and local dev servers. Auth is a
// Bearer token, never a cookie, so no origin gets credentials. CORS_ORIGINS adds more, comma-separated.
const DEFAULT_ORIGINS = ["https://conciergo.cristiancode.dev"];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

const extraOrigins = (process.env["CORS_ORIGINS"] ?? "")
  .split(",")
  .map((value) => value.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowedOrigins = new Set([...DEFAULT_ORIGINS, ...extraOrigins]);

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  return allowedOrigins.has(origin) || LOCAL_ORIGIN.test(origin);
}

// Same option shape for the cors package and socket.io.
export const corsOptions = {
  origin(origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    callback(null, isAllowedOrigin(origin));
  },
  credentials: false,
};

// The same headers vercel.json sets, for hosts that run this server directly.
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
}
