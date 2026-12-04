import { z } from "zod";

export const apiErrorCodeSchema = z.enum([
  "AUTH_REQUIRED",
  "AUTH_INVALID",
  "FORBIDDEN",
  "REGISTRATION_DISABLED",
  "MEMBERSHIP_NOT_FOUND",
  "MEMBERSHIP_INACTIVE",
  "ORGANIZATION_INACTIVE",
  "INVALID_REQUEST",
  "NOT_FOUND",
  "CONFLICT",
  "QR_INVALID",
  "ACTIVATION_INVALID",
  "ATTENDANCE_INVALID_TRANSITION",
  "UNSCHEDULED_CONFIRMATION_REQUIRED",
  "TIMESHEET_BLOCKED",
  "PERIOD_CLOSED",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
]);

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export type ApiSuccess<T> = {
  data: T;
  meta: {
    requestId: string;
  };
};

export type ApiFailure = {
  error: {
    code: ApiErrorCode;
    details?: Record<string, unknown>;
  };
  meta: {
    requestId: string;
  };
};
