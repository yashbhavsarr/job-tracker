"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Feedback } from "./feedback";
import { AccountField } from "./account-field";
import { schemas, type Fields, type Mode } from "./validation";
import { GoogleButton } from "./google-button";
import { announceChange, useAuthRequest } from "./request";
import { signedInPath } from "@/lib/supabase/redirect";

const titles = { login: "Log in", recovery: "Recover your password", reset: "Reset your password" };
const actions = { login: "Log in", recovery: "Send reset link", reset: "Update password" };
const notices = {
  "google-cancelled": "Google sign-in was cancelled or declined. Try again or use email.",
  "google-error": "The Google sign-in link is invalid or expired. Start again.",
  "logout-warning": "Local session cleared. We could not verify server sign-out.",
  "reset-warning": "Password updated. We could not verify sign-out on other devices.",
  reset: "Password updated. Log in with your new password.",
};

export function AccountForm({ mode, next = "/dashboard", notice, google = false }: {
  mode: Mode; next?: string; notice?: string; google?: boolean;
}) {
  const { register, handleSubmit, formState: { errors, touchedFields, isSubmitting } } = useForm<Fields>({
    resolver: zodResolver(schemas[mode]), mode: "onTouched",
  });
  const { send, error, busy } = useAuthRequest();
  const [sent, setSent] = useState(false);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), 60_000);
    return () => clearTimeout(timer);
  }, [waiting]);

  function field(name: keyof Fields) {
    return {
      field: register(name, name === "password" ? { deps: "confirmation" } : {}),
      error: errors[name]?.message,
      valid: !!touchedFields[name] && !errors[name],
    };
  }

  async function submit(values: Fields) {
    if (waiting) return;
    await send("/auth/" + mode, { ...values, next }, result => {
      if (mode === "recovery") {
        setSent(true);
        setWaiting(true);
      } else {
        announceChange();
        window.location.replace(mode === "reset"
          ? result.next === "/login?notice=reset" ? result.next : "/login?notice=reset-warning"
          : signedInPath(result.next));
      }
    });
  }

  const message = notice && Object.hasOwn(notices, notice) ? notices[notice as keyof typeof notices] : null;
  const disabled = busy || isSubmitting;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">{titles[mode]}</h1>
      {message && <Feedback state={notice === "reset" ? "success" : "info"}>{message}</Feedback>}
      {mode === "recovery" && (
        <Feedback state="info">
          {sent ? "If a reset link is available, check your inbox and spam folder. Open the newest link to continue."
            : "Enter your account email. Delivery is currently limited to authorized project team addresses."}
        </Feedback>
      )}
      <form method="post" noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
        <fieldset disabled={disabled} className="min-w-0 space-y-4">
          <legend className="sr-only">{titles[mode]}</legend>
          {mode !== "reset" && <AccountField label="Email address" autoComplete="email" {...field("email")} />}
          {mode !== "recovery" && (
            <AccountField label={mode === "reset" ? "New password" : "Password"}
              autoComplete={mode === "reset" ? "new-password" : "current-password"} {...field("password")} />
          )}
          {mode === "reset" && <>
            <p className="text-sm text-muted">Use at least 12 characters, including uppercase and lowercase letters and a number.</p>
            <AccountField label="Confirm password" autoComplete="new-password" {...field("confirmation")} />
          </>}
          {mode === "login" && <Link href="/forgot-password" className="block text-right text-sm font-medium text-brand hover:underline">Forgot password?</Link>}
          <button type="submit" disabled={waiting} className="primary h-12 w-full disabled:opacity-60">
            {disabled ? "Please wait…" : waiting ? "Resend available after one minute" : sent ? "Resend reset link" : actions[mode]}
          </button>
        </fieldset>
        {disabled && <span role="status" className="sr-only">Processing your request</span>}
        {error && <Feedback state="error">{error}</Feedback>}
      </form>
      {mode === "login" && <GoogleButton enabled={google} next={next} />}
      <p className="text-center text-sm text-muted [&_a]:font-semibold [&_a]:text-brand [&_a]:hover:underline">
        {mode === "login" ? <>Need an account? <Link href="/register">Register</Link></> : <Link href="/login">Back to login</Link>}
      </p>
    </div>
  );
}
