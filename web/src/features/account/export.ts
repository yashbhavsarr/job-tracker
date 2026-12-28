export const formats = {
  applications: "Applications", recruiters: "Recruiters", interviews: "Interviews",
  tasks: "Tasks", resumes: "Résumé metadata",
};

export function csv(columns: string, rows: Record<string, unknown>[]) {
  const keys = columns.split(",");
  function cell(input: unknown) {
    const value = String(input ?? "");
    const safe = /^[\s\u0000-\u001f\u200b-\u200f\ufeff]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  return "\uFEFF" + [keys.join(","), ...rows.map(row => keys.map(key => cell(row[key])).join(","))].join("\r\n");
}

export function safeUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
        /\/storage\/v1\/object\/sign\//i.test(url.pathname)) return null;
    url.search = "";
    url.hash = "";
    return url.href;
  } catch { return null; }
}
