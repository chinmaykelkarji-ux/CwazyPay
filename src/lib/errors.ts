export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly httpStatus: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "You must be signed in to do this.") {
    super(message, "AUTHENTICATION_ERROR", 401);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to do this.") {
    super(message, "AUTHORIZATION_ERROR", 403);
  }
}

export class TenantAccessError extends AppError {
  constructor(message = "That record does not belong to your company.") {
    super(message, "TENANT_ACCESS_ERROR", 403);
  }
}

export class ValidationError extends AppError {
  constructor(
    message = "The submitted data is invalid.",
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message, "VALIDATION_ERROR", 400);
  }
}

export class NotFoundError extends AppError {
  constructor(entity = "Resource") {
    super(`${entity} was not found.`, "NOT_FOUND", 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = "This action conflicts with existing data.") {
    super(message, "CONFLICT", 409);
  }
}

export class PayrollCalculationError extends AppError {
  constructor(message: string) {
    super(message, "PAYROLL_CALCULATION_ERROR", 422);
  }
}

/**
 * Normalizes any thrown value into a safe { message, code, status } shape for
 * API responses / server action results. Never leaks stack traces or raw
 * database errors to the client.
 */
export function toSafeError(err: unknown): { message: string; code: string; status: number; fieldErrors?: Record<string, string[]> } {
  if (err instanceof ValidationError) {
    return { message: err.message, code: err.code, status: err.httpStatus, fieldErrors: err.fieldErrors };
  }
  if (err instanceof AppError) {
    return { message: err.message, code: err.code, status: err.httpStatus };
  }
  console.error(err);
  return { message: "Something went wrong. Please try again.", code: "INTERNAL_ERROR", status: 500 };
}
