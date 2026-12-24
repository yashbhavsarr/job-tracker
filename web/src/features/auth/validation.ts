import { z } from "zod";

const email = z.email("Enter a valid email address.");
const password = z.string().min(8, "Use at least 8 characters.");

const newPassword = z.object({
  password,
  confirmation: z.string(),
});

const matches = {
  path: ["confirmation"],
  message: "Passwords must match.",
};

export const schemas: Record<Mode, z.ZodType<Fields, Fields>> = {
  login: z.object({ email, password: z.string().min(1, "Enter your password.") }),
  recovery: z.object({ email }),
  register: newPassword.extend({ email }).refine(
    values => values.password === values.confirmation, matches,
  ),
  reset: newPassword.refine(values => values.password === values.confirmation, matches),
};

export type Mode = "login" | "recovery" | "register" | "reset";
export type Fields = { email?: string; password?: string; confirmation?: string };
