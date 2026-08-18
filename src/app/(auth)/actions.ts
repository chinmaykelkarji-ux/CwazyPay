"use server";

import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { loginSchema, signupSchema, requestPasswordResetSchema, resetPasswordSchema } from "@/lib/validation/auth";
import * as authService from "@/server/services/auth.service";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

function fieldErrorsFromZod(err: ZodError): Record<string, string[]> {
  return err.flatten().fieldErrors as Record<string, string[]>;
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  try {
    await authService.login(parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message, fieldErrors: safe.fieldErrors };
  }

  redirect("/dashboard");
}

export async function signupAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse({
    companyName: formData.get("companyName"),
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  try {
    await authService.signup(parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message, fieldErrors: safe.fieldErrors };
  }

  redirect("/onboarding");
}

export async function logoutAction() {
  await authService.logout();
  redirect("/login");
}

export async function requestPasswordResetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = requestPasswordResetSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  const result = await authService.requestPasswordReset(parsed.data.email);

  if (result) {
    // No email provider is configured in this build; log the reset link so
    // it is observable in development instead of silently vanishing.
    console.info(`[email:not-configured] password reset link: /reset-password?token=${result.rawToken}`);
  }

  // Always return the same success message, regardless of whether the email
  // existed, to avoid leaking account existence.
  return { success: "If an account exists for that email, a reset link has been sent." };
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };
  }

  try {
    await authService.resetPassword(parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message, fieldErrors: safe.fieldErrors };
  }

  redirect("/login");
}
