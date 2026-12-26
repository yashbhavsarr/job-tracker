import { z } from "zod";
import { categories, managedTitle, priorities } from "./model";

const id = z.uuid();
const identity = { id, version: z.iso.datetime({ offset: true }) };
const schedule = {
  date: z.iso.date().refine(value => !value.startsWith("0000")),
  at: z.iso.datetime({ offset: true }).nullable(),
};
const fields = z.strictObject({
  ...schedule,
  title: z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}]/u.test(value) && value !== managedTitle),
  description: z.string().trim().max(4000).refine(value => !value.includes("\0")),
  applicationId: id.nullable(),
  priority: z.enum(priorities),
  category: z.enum(categories),
});

export const taskChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), requestId: id, fields }),
  z.strictObject({ action: z.literal("edit"), ...identity, fields }),
  z.strictObject({ action: z.literal("postpone"), ...identity, ...schedule }),
  z.strictObject({ action: z.literal("complete"), ...identity }),
  z.strictObject({ action: z.literal("reopen"), ...identity }),
  z.strictObject({ action: z.literal("delete"), ...identity }),
]);
export type TaskChange = z.infer<typeof taskChange>;
