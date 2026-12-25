import { readFileSync } from "node:fs";
import ts from "typescript";

// Load the pure TypeScript calculations with controlled dependencies.
export function load(file, dependencies = {}) {
  const source = readFileSync(new URL("../../src/" + file + ".ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", code)(exports, id => dependencies[id]);
  return exports;
}
