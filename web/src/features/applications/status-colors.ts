import type { Status } from "@/types/application";
export const colors: Record<Status, string> = {
  Saved: "bg-[#a1afa9]", Applied: "bg-[#45846c]", Screening: "bg-[#65b4d2]",
  Interview: "bg-[#9d8bdb]", Offer: "bg-[#b1d86e]", Rejected: "bg-[#ea8785]", Withdrawn: "bg-[#d6aa60]",
};
