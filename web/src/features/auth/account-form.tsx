"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle, CircleAlert, Info, LoaderCircle } from "lucide-react";
import { AccountField } from "./account-field";
import { schemas, type Fields, type Mode } from "./validation";

const icons = { info: Info, loading: LoaderCircle, success: CheckCircle, error: CircleAlert };

function Feedback({ state, children }: { state: keyof typeof icons; children: ReactNode }) {
  const Icon = icons[state];
  return (
    <div role={state === "error" ? "alert" : "status"} className="flex gap-2 rounded-xl bg-paper p-3 text-sm text-muted">
      <Icon size={18} className="mt-0.5 shrink-0 text-brand" />
      {children}
    </div>
  );
}

type Props = { mode: Mode; title: string; action: string; children: ReactNode };

export function AccountForm({ mode, title, action, children }: Props) {
  const { register, formState: { errors, touchedFields } } = useForm<Fields>({
    resolver: zodResolver(schemas[mode]),
    mode: "onTouched",
  });
  const newPassword = mode === "reset" || mode === "register";

  function field(name: keyof Fields) {
    return {
      field: register(name, name === "password" ? { deps: "confirmation" } : {}),
      error: errors[name]?.message,
      valid: !!touchedFields[name] && !errors[name],
    };
  }

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <Feedback state="info">
        Authentication is not enabled yet. These forms are previews. Use sample values only.
      </Feedback>
      <fieldset className="space-y-4">
        <legend className="sr-only">{title}</legend>
        {mode !== "reset" && <AccountField label="Email address" autoComplete="email" {...field("email")} />}
        {mode !== "recovery" && (
          <AccountField
            label={newPassword ? "New password" : "Password"}
            autoComplete={newPassword ? "new-password" : "current-password"}
            {...field("password")}
          />
        )}
        {newPassword && <AccountField label="Confirm password" autoComplete="new-password" {...field("confirmation")} />}
        {mode === "login" && (
          <Link href="/forgot-password" className="block text-right text-sm font-medium text-brand hover:underline">
            Forgot password?
          </Link>
        )}
        <button type="button" disabled className="h-12 w-full cursor-not-allowed rounded-full bg-lime font-semibold text-[#173b31]">
          {action}
        </button>
        {(mode === "login" || mode === "register") && (
          <button type="button" disabled className="flex h-12 w-full cursor-not-allowed items-center justify-center gap-3 rounded-full border border-line font-medium">
            <span aria-hidden className="text-xl font-bold text-brand">G</span>
            Continue with Google
          </button>
        )}
      </fieldset>
      <p className="text-center text-sm text-muted [&_a]:font-semibold [&_a]:text-brand [&_a]:hover:underline">
        {children}
      </p>
    </div>
  );
}
