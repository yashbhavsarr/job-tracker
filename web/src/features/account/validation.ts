import { z } from "zod";

export const displayName = z.string().normalize("NFC").trim().min(1).max(120)
  .refine(value => !/[\p{Cc}\p{Cf}]/u.test(value))
  .transform(value => value.replace(/\s+/gu, " "));

export const accountChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("initialize") }),
  z.strictObject({ action: z.literal("profile"), name: displayName }),
  z.strictObject({ action: z.literal("goal"), goal: z.number().int().min(1).max(999) }),
]);
