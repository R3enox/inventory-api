import type { CookieOptions, Request, Response } from "express";
import { sessionLifetimeMs } from "./sessions.js";

const cookieName = "session";

export function readSessionCookie(req: Request): string | undefined {
  const prefix = `${cookieName}=`;
  return req.headers.cookie
    ?.split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}

export function setSessionCookie(
  res: Response,
  token: string,
  secure: boolean,
): void {
  res.cookie(cookieName, token, {
    ...cookieOptions(secure),
    maxAge: sessionLifetimeMs,
  });
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  res.clearCookie(cookieName, cookieOptions(secure));
}

function cookieOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: "strict", path: "/" };
}
