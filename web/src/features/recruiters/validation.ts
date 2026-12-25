import { z } from "zod";

const name = z.string().trim().min(1).max(120).refine(value => !/[\p{Cc}]/u.test(value));
const text = z.string().trim().refine(value => !value.includes("\0"));
export const email = z.string().trim().toLowerCase().max(254).refine(value => !value || z.email().safeParse(value).success);
export const phone = z.string().trim().max(35).refine(value => {
  const digits = value.replace(/\D/g, "").length;
  return !value || (/^\+?[\d ().-]+$/.test(value) && digits >= 7 && digits <= 15);
});
export const linkedin = z.string().trim().max(2048).refine(value => !value ||
  /^https:\/\/(?:www\.)?linkedin\.com\/in\/[a-z0-9_-]+\/?(?:[?#][^\s]*)?$/i.test(value)
).transform(value => value.split(/[?#]/)[0]);

export const contactFields = z.strictObject({
  name, email, phone, linkedin,
  notes: text.max(4000),
  designation: text.max(120),
});

const identity = { id: z.uuid(), version: z.iso.datetime({ offset: true }) };
export const recruiterChange = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), company: name, requestId: z.uuid(), fields: contactFields }),
  z.strictObject({ action: z.literal("edit"), ...identity, fields: contactFields }),
  z.strictObject({ action: z.literal("delete"), ...identity }),
]);

export type RecruiterChange = z.infer<typeof recruiterChange>;
