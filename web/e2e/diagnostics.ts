import { expect, test as base } from "@playwright/test";

export const test = base.extend<{ browserDiagnostics: void }>({
  browserDiagnostics: [async ({ context }, use) => {
    const errors: string[] = [];
    context.on("page", page => {
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => {
        if (message.type() === "error" || /hydration|did not match|hydrated but/i.test(message.text())) {
          errors.push(message.text());
        }
      });
    });
    await use();
    expect(errors, "Browser console and hydration errors").toEqual([]);
  }, { auto: true }],
});
