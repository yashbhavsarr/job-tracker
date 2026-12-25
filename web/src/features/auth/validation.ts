import { z } from "zod";

export const emailSchema = z.string().trim().max(254).pipe(z.email("Enter a valid email address."));
const matches = { path: ["confirmation"], message: "Passwords must match." };
const newPassword = z.object({
  password: z.string().min(12, "Use at least 12 characters.").max(128, "Use at most 128 characters.")
    .regex(/[a-z]/, "Include a lowercase letter.")
    .regex(/[A-Z]/, "Include an uppercase letter.")
    .regex(/[0-9]/, "Include a number."),
  confirmation: z.string().min(1, "Confirm your password."),
});

export const registrationSchema = newPassword.extend({
  fullName: z.string().trim().min(1, "Enter your full name.").max(120, "Use at most 120 characters.")
    .refine(name => !/[\x00-\x1f\x7f]/.test(name), "Enter a name without control characters."),
  email: emailSchema,
}).refine(values => values.password === values.confirmation, matches);

export type Registration = z.infer<typeof registrationSchema>;
export type Mode = "login" | "recovery" | "reset";
export type Fields = { email?: string; password?: string; confirmation?: string };

export const schemas: Record<Mode, z.ZodType<Fields, Fields>> = {
  login: z.object({ email: emailSchema, password: z.string().min(1, "Enter your password.").max(128) }),
  recovery: z.object({ email: emailSchema }),
  reset: newPassword.refine(values => values.password === values.confirmation, matches),
};
