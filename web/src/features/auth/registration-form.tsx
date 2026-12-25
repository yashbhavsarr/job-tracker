"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AccountField } from "./account-field";
import { Feedback } from "./feedback";
import { GoogleButton } from "./google-button";
import { registrationSchema, type Registration } from "./validation";

async function requestEmail(input: Registration | { email: string }) {
  const response = await fetch("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "password" in input ? "register" : "resend", ...input }),
  });
  const result: { accepted?: boolean; error?: string } = await response.json();
  if (!result.accepted && !result.error) throw new Error("Unexpected registration response");
  return result;
}


function Inbox({ email }: { email: string }) {
  const [local, domain] = email.split("@");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const [waiting, setWaiting] = useState(true);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), 60_000);
    return () => clearTimeout(timer);
  }, [waiting]);

  async function resend() {
    if (waiting || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setMessage("");
    try {
      const result = await requestEmail({ email });
      setFailed(!!result.error);
      setMessage(result.error ?? "If a confirmation is available, check your inbox again.");
    } catch {
      setFailed(true);
      setMessage("Unable to request confirmation. Check your connection and try again.");
    } finally {
      setWaiting(true);
      setSending(false);
      inFlight.current = false;
    }
  }

  return (
    <div className="space-y-5">
      <h1 tabIndex={-1} ref={heading} className="text-3xl font-semibold tracking-tight">
        Check your inbox
      </h1>
      <p className="wrap-anywhere text-muted">
        If confirmation is available for <strong className="text-ink">{local[0]}***@{domain}</strong>,
        look for a JobTrack email. Open the link and select Confirm email to continue to your dashboard.
      </p>
      <p className="text-sm text-muted">Check your spam folder too. Delivery is limited to authorized project team addresses.</p>
      {message && <Feedback state={failed ? "error" : "info"}>{message}</Feedback>}
      <button type="button" className="secondary w-full" disabled={waiting || sending} onClick={resend}>
        {sending ? "Requesting confirmation…" : waiting ? "Resend available after one minute" : "Resend confirmation"}
      </button>
      <Link href="/login" className="block text-center text-sm font-semibold text-brand hover:underline">Back to login</Link>
    </div>
  );
}

export function RegistrationForm({ google }: { google: boolean }) {
  const { register, handleSubmit, reset, formState: { errors, touchedFields, isSubmitting } } =
    useForm<Registration>({ resolver: zodResolver(registrationSchema), mode: "onTouched" });
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  function field(name: keyof Registration) {
    return {
      field: register(name, name === "password" ? { deps: "confirmation" } : {}),
      error: errors[name]?.message,
      valid: !!touchedFields[name] && !errors[name],
    };
  }

  async function submit(values: Registration) {
    setError("");
    try {
      const result = await requestEmail(values);
      if (result.error) setError(result.error);
      else {
        reset();
        setEmail(values.email);
      }
    } catch {
      setError("Could not reach JobTrack. Check your connection and try again.");
    }
  }

  if (email) return <Inbox email={email} />;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">Create an account</h1>
      <Feedback state="info">Email verification is currently limited to authorized project team addresses.</Feedback>
      <form method="post" noValidate onSubmit={event => {
        event.preventDefault();
        if (inFlight.current) return;
        inFlight.current = true;
        void handleSubmit(submit)(event).finally(() => { inFlight.current = false; });
      }} className="space-y-4">
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
          <legend className="sr-only">Registration details</legend>
          <AccountField label="Full name" autoComplete="name" {...field("fullName")} />
          <AccountField label="Email address" autoComplete="email" {...field("email")} />
          <AccountField label="New password" autoComplete="new-password" {...field("password")} />
          <p className="text-sm text-muted">Use at least 12 characters, including uppercase and lowercase letters and a number.</p>
          <AccountField label="Confirm password" autoComplete="new-password" {...field("confirmation")} />
          <button className="primary h-12 w-full disabled:opacity-60" type="submit">
            {isSubmitting ? "Registering…" : "Register"}
          </button>
        </fieldset>
        {error && <Feedback state="error">{error}</Feedback>}
        {isSubmitting && <span role="status" className="sr-only">Registering your account</span>}
      </form>
      <GoogleButton enabled={google} next="/dashboard" />
      <p className="text-center text-sm text-muted">
        Already registered? <Link href="/login" className="font-semibold text-brand hover:underline">Log in</Link>

      </p>
    </div>
  );
}
