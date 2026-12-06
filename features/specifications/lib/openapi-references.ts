import { asObject, type JsonObject } from "./openapi-schema";

export const httpMethods = new Set([
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
]);

export function pointerSegments(reference: string) {
  if (!reference.startsWith("#/")) return;
  try {
    const parts = decodeURIComponent(reference.slice(2)).split("/");
    if (parts.some((part) => /~(?![01])/.test(part))) return;
    return parts.map((part) =>
      part.replaceAll("~1", "/").replaceAll("~0", "~"),
    );
  } catch {
    return;
  }
}

export function openApiPointer(document: unknown, reference: string) {
  if (reference === "#") return document;
  const parts = pointerSegments(reference);
  if (!parts) return;
  let value: unknown = document;
  for (const part of parts) {
    if (
      !value ||
      typeof value !== "object" ||
      !Object.hasOwn(value, part) ||
      (Array.isArray(value) && !/^(0|[1-9][0-9]*)$/.test(part))
    )
      return;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

const literalKeys = new Set([
  "example",
  "default",
  "enum",
  "const",
  "value",
  "x-syncnesto-property-order",
]);
const nameMaps = new Set([
  "properties",
  "patternProperties",
  "dependentSchemas",
  "$defs",
  "headers",
  "responses",
  "content",
  "examples",
  "callbacks",
  "links",
]);

export function prepareOpenApiOutput(
  document: JsonObject,
  dependenciesOnly: boolean,
) {
  const { components, ...root } = document;
  const definitions = asObject(components);
  const used = new Map<string, Set<string>>();
  const unresolved = new Set<string>();
  if (Object.keys(asObject(document.paths)).length) {
    const knownIds = new Set<string>();
    for (const pathItem of Object.values(asObject(document.paths))) {
      for (const [key, operation] of Object.entries(asObject(pathItem))) {
        const id = asObject(operation).operationId;
        if (httpMethods.has(key) && typeof id === "string") knownIds.add(id);
      }
    }
    const visitReference = (reference: string, based: boolean) => {
      if (based || openApiPointer(document, reference) === undefined) {
        unresolved.add(reference);
        return;
      }
      const [category, name] = pointerSegments(reference)?.slice(1, 3) ?? [];
      if (
        !category ||
        !name ||
        pointerSegments(reference)?.[0] !== "components"
      )
        return;
      const names = used.get(category) ?? new Set<string>();
      if (names.has(name)) return;
      names.add(name);
      used.set(category, names);
      visit(asObject(definitions[category])[name], false, false);
    };
    const visit = (value: unknown, names: boolean, based: boolean) => {
      if (Array.isArray(value)) {
        value.forEach((item) => visit(item, false, based));
        return;
      }
      const node = asObject(value);
      const newBase = based || typeof node.$id === "string";
      if (!names) {
        for (const key of ["$ref", "$dynamicRef", "operationRef"]) {
          if (typeof node[key] === "string") visitReference(node[key], newBase);
        }
        if (
          typeof node.operationId === "string" &&
          !node.responses &&
          !knownIds.has(node.operationId)
        )
          unresolved.add(`operationId ${node.operationId}`);
        if (Array.isArray(node.security)) {
          for (const requirement of node.security)
            for (const key of Object.keys(asObject(requirement)))
              visitReference(
                `#/components/securitySchemes/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`,
                false,
              );
        }
        for (const target of Object.values(
          asObject(asObject(node.discriminator).mapping),
        )) {
          if (typeof target !== "string") continue;
          const localName = Object.hasOwn(
            asObject(definitions.schemas),
            target,
          );
          visitReference(
            localName ? `#/components/schemas/${target}` : target,
            newBase,
          );
        }
      }
      for (const [key, child] of Object.entries(node)) {
        if (names || (!literalKeys.has(key) && !key.startsWith("x-"))) {
          visit(child, !names && nameMaps.has(key), newBase);
        }
      }
    };
    visit(root, false, false);
    if (!dependenciesOnly)
      for (const category of Object.values(definitions))
        visit(category, true, false);
  }
  const selected = dependenciesOnly
    ? Object.fromEntries(
        [...used].map(([category, names]) => [
          category,
          Object.fromEntries(
            [...names].map((name) => [
              name,
              asObject(definitions[category])[name],
            ]),
          ),
        ]),
      )
    : definitions;
  const output = {
    ...root,
    ...(Object.keys(selected).length ? { components: selected } : {}),
  };
  const paths = Object.entries(asObject(document.paths)).filter(([key]) =>
    key.startsWith("/"),
  );
  return {
    document: output,
    unresolved: [...unresolved],
    pathCount: paths.length,
    operationCount: paths.reduce(
      (count, [, path]) =>
        count +
        Object.keys(asObject(path)).filter((key) => httpMethods.has(key))
          .length,
      0,
    ),
    definitionCount: Object.entries(selected)
      .filter(([key]) => !key.startsWith("x-"))
      .reduce(
        (count, [, category]) => count + Object.keys(asObject(category)).length,
        0,
      ),
  };
}
