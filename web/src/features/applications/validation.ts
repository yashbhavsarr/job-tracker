import { z } from "zod";
import { modes, sources, statuses } from "@/types/application";

const text = z.string().max(4000).refine(value => !value.includes("\0"));
const name = z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}]/u.test(value));
const date = z.iso.date().refine(value => !value.startsWith("0000"));
const optionalDate = z.union([date, z.literal("")]);
const salary = z.string().regex(/^(?:\d{1,12}(?:\.\d{1,2})?)?$/);
const status = z.enum(statuses);

export const applicationFields = z.strictObject({
  source: z.enum(sources).or(z.literal("")).optional(),
  company: name,
  role: name,
  location: text.trim().max(120),
  mode: z.enum(modes),
  status,
  date,
  description: text,
  notes: text,
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(2048).regex(/^https?:\/\/[^\s]+$/i)
    .refine(value => {
      const parsed = URL.parse(value);
      return parsed && !parsed.username && !parsed.password;
    })]),
  currency: z.enum(["INR", "USD"]).optional(),
  salaryMin: salary,
  salaryMax: salary,
  followUp: optionalDate,
  interviewDate: optionalDate,
}).refine(data => !data.salaryMax || Number(data.salaryMin) <= Number(data.salaryMax));

const version = z.iso.datetime({ offset: true }).optional();

export const applicationChange = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("save"), id: z.uuid().optional(), version, requestId: z.uuid().optional(),
    recruiterId: z.uuid().nullable().optional(), resumeId: z.uuid().nullable().optional(), fields: applicationFields,
  }),
  z.strictObject({ action: z.literal("move"), id: z.uuid(), version, status }),
  z.strictObject({ action: z.literal("delete"), id: z.uuid(), version }),
]).refine(change => change.action === "save" && !change.id
  ? !!change.requestId && !change.version
  : !!change.version && (change.action !== "save" || !change.requestId));

export type ApplicationChange = z.infer<typeof applicationChange>;
export type MutationResult = { error?: string };
