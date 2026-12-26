process.env.PLAYWRIGHT_BROWSERS_PATH = "0";
process.argv.push("install", "chromium", "--only-shell");
await import("@playwright/test/cli");
