import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@bidbridge/db";
import { AppError } from "../utils/AppError.js";

export function errorMiddleware(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  let statusCode = 500;
  let message = "Something went wrong";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      statusCode = 409;
      message = "Resource already exists";
    } else if (err.code === "P2025") {
      statusCode = 404;
      message = "Resource not found";
    }
  } else if (err instanceof SyntaxError && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON payload";
  } else {
    console.error("Unhandled Error:", err);
  }

  return res.status(statusCode).json({
    status: "error",
    message,
  });
}
