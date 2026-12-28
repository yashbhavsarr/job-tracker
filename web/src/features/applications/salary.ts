export function salaryRange(min: string, max: string, currency = "INR") {
  const format = new Intl.NumberFormat(currency === "USD" ? "en-US" : "en-IN", {
    style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
  });
  if (min && max) return format.format(Number(min)) + " – " + format.format(Number(max));
  if (min) return "From " + format.format(Number(min));
  return max ? "Up to " + format.format(Number(max)) : "";
}

const dayFormatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function readableDay(value: string) {
  return value ? dayFormatter.format(new Date(value)) : "—";
}
