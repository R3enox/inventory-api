import type { ErrorRequestHandler, RequestHandler, Response } from "express";

export function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
): void {
  res.status(status).json({ error: { code, message } });
}

export function sendInvalid(res: Response, field: string, rule: string): void {
  sendError(res, 400, "VALIDATION_ERROR", `Invalid ${field}: expected ${rule}`);
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 404, "NOT_FOUND", "Resource not found");
};

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (isBodyParserError(error) && !res.headersSent) {
    sendError(res, 400, "VALIDATION_ERROR", "Request body cannot be read");
    return;
  }
  if (isPathDecodingError(error) && !res.headersSent) {
    notFoundHandler(req, res, next);
    return;
  }
  console.error("Unexpected error:", error);
  if (res.headersSent) {
    // Too late for a JSON body: let Express close the connection.
    next(error);
    return;
  }
  sendError(res, 500, "INTERNAL_ERROR", "Internal server error");
};

/** Whether `express.json()` rejected the request body, e.g. malformed JSON. */
function isBodyParserError(error: unknown): boolean {
  return (
    error instanceof Error &&
    "type" in error &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  );
}

/** Whether Express could not decode a route parameter, e.g. `%zz`. */
function isPathDecodingError(error: unknown): boolean {
  return error instanceof URIError && "status" in error && error.status === 400;
}
