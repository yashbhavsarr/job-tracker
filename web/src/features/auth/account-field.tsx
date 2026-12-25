"use client";

import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import type { UseFormRegisterReturn } from "react-hook-form";

type Props = {
  label: string;
  field: UseFormRegisterReturn;
  autoComplete: "name" | "email" | "current-password" | "new-password";
  error?: string;
  valid: boolean;
};

export function AccountField({ label, field, autoComplete, error, valid }: Props) {
  const [visible, setVisible] = useState(false);
  const password = autoComplete === "new-password" || autoComplete === "current-password";
  const id = field.name;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          {...field}
          id={id}
          required
          type={password ? (visible ? "text" : "password") : autoComplete === "email" ? "email" : "text"}
          autoComplete={autoComplete}
          autoCapitalize={autoComplete === "name" ? "words" : "none"}
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? id + "-error" : undefined}
          className="h-12 w-full rounded-xl border border-line bg-paper px-4 pr-20 aria-invalid:border-red-500"
        />
        <div className="absolute inset-y-0 right-1 flex items-center">
          {valid && <Check className="text-brand" size={18} aria-label="Valid" />}
          {password && (
            <button
              type="button"
              aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
              onClick={() => setVisible(!visible)}
              className="grid size-11 place-items-center rounded-lg text-muted hover:text-ink"
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          )}
        </div>
      </div>
      <p id={id + "-error"} aria-live="polite" className="text-sm text-red-700 [html[data-theme=dark]_&]:text-red-300">
        {error}
      </p>
    </div>
  );
}
