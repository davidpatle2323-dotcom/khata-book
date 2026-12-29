import "server-only";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { logger } from "./logger";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export function ok<T>(
  data: T,
  meta?: Record<string, unknown>,
  init?: ResponseInit
): NextResponse<ApiSuccessEnvelope<T>> {
  return NextResponse.json(
    { success: true, data, ...(meta ? { meta } : {}) },
    { status: 200, ...init }
  );
}

export function created<T>(
  data: T,
  meta?: Record<string, unknown>
): NextResponse<ApiSuccessEnvelope<T>> {
  return NextResponse.json(
    { success: true, data, ...(meta ? { meta } : {}) },
    { status: 201 }
  );
}

export function fail(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
  headers?: HeadersInit
): NextResponse<ApiErrorEnvelope> {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(fields ? { fields } : {}),
      },
    },
    { status, headers }
  );
}

export function handleApiError(
  error: unknown,
  context: string
): NextResponse<ApiErrorEnvelope> {
  if (error instanceof AppError) {
    const headers: HeadersInit | undefined =
      error.statusCode === 429 &&
      typeof error.details?.retryAfterSeconds === "number"
        ? { "Retry-After": String(error.details.retryAfterSeconds) }
        : undefined;

    return fail(error.statusCode, error.code, error.message, undefined, headers);
  }

  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "root";
      if (!fields[path]) fields[path] = issue.message;
    }
    return fail(400, "VALIDATION_ERROR", "Invalid request data.", fields);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        return fail(
          409,
          "CONFLICT",
          "A record with this unique value already exists."
        );
      case "P2025":
        return fail(404, "NOT_FOUND", "Requested record was not found.");
      case "P2003":
        return fail(400, "INVALID_REFERENCE", "Referenced record does not exist.");
      default:
        logger.error("Unhandled Prisma error", { context, code: error.code });
        return fail(500, "DATABASE_ERROR", "A database error occurred.");
    }
  }

  if (error instanceof SyntaxError) {
    return fail(400, "INVALID_JSON", "Malformed JSON request body.");
  }

  logger.error("Unhandled API error", {
    context,
    errorName: error instanceof Error ? error.name : typeof error,
    errorMessage: error instanceof Error ? error.message : "unknown",
  });

  return fail(
    500,
    "INTERNAL_ERROR",
    "An unexpected error occurred. Please try again."
  );
}
