import { readFileSync } from "node:fs";
import ts from "typescript";

const sourceRoot = new URL("../", import.meta.url);
const modules = new Map();

// Load the pure TypeScript modules used by the model tests without a browser or Next.js.
export function loadTypeScript(file) {
  const key = file.href;
  if (modules.has(key)) return modules.get(key).exports;
  const compiled = { exports: {} };
  modules.set(key, compiled);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  });
  new Function("module", "exports", "require", outputText)(
    compiled,
    compiled.exports,
    (specifier) =>
      loadTypeScript(
        specifier.startsWith("@/")
          ? new URL(specifier.slice(2) + ".ts", sourceRoot)
          : new URL(specifier + ".ts", file),
      ),
  );
  return compiled.exports;
}
