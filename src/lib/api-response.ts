import type { ZodError } from "zod";

function respond(data: unknown, status: number) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function apiSuccess<T>(data: T, status = 200) {
  return respond(data, status);
}

export function apiError(message: string, status = 400) {
  return respond({ error: message }, status);
}

export function validationError(error: ZodError) {
  return apiError(error.issues[0]?.message || "Invalid input", 422);
}

// Keep request bodies and private service errors out of logs.
export function serverError(logMessage: string) {
  console.error(logMessage);
  return apiError("Something went wrong", 500);
}
