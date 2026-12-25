import { z } from "zod";
import { applicationRound, outcomes } from "./model";

const id = z.uuid();
const version = z.iso.datetime({ offset: true });
const text = z.string().trim().max(4000).refine(value => !value.includes("\0"));
const date = z.iso.date().refine(value => !value.startsWith("0000"));
const fields = z.strictObject({
  round: z.string().trim().min(1).max(120)
    .refine(value => !/[\p{Cc}]/u.test(value) && value.toLowerCase() !== applicationRound.toLowerCase()),
  date: date.nullable(),
  at: z.iso.datetime({ offset: true }).nullable(),
  location: text.max(250),
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048).regex(/^https?:\/\/[^\s]+$/i)]),
  notes: text,
}).refine(value => (value.date === null) !== (value.at === null));

export const interviewChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("schedule"), applicationId: id, fields, confirmConflict: z.boolean().optional() }),
  z.strictObject({ action: z.literal("edit"), id, version, fields, confirmConflict: z.boolean().optional(), outcome: z.enum(outcomes).optional() }),
  z.strictObject({ action: z.literal("cancel"), id, version }),
  z.strictObject({ action: z.literal("delete"), id, version }),
]);

export type InterviewChange = z.infer<typeof interviewChange>;
export type InterviewResult = { error?: string; conflict?: boolean };
