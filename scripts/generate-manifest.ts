#!/usr/bin/env bun
/**
 * generate-manifest.ts
 *
 * Reads Stripe's official OpenAPI spec (spec3.json) and emits a compact command
 * manifest at src/generated/manifest.json. The CLI's command-factory turns this
 * manifest into a Commander command tree that covers 100% of the Stripe REST API.
 *
 * Regenerate (the spec is intentionally NOT committed — it's ~8MB):
 *
 *   curl -fsSL -o /tmp/stripe-spec3.json \
 *     https://raw.githubusercontent.com/stripe/openapi/master/openapi/spec3.json
 *   bun run scripts/generate-manifest.ts /tmp/stripe-spec3.json
 *
 * The resulting manifest is the single source of truth for every generated command.
 */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";

const specPath = process.argv[2];
if (!specPath) {
  console.error("usage: bun run scripts/generate-manifest.ts <path-to-spec3.json>");
  process.exit(2);
}

const spec = JSON.parse(readFileSync(specPath, "utf-8"));
const paths: Record<string, Record<string, any>> = spec.paths;

type Method = "GET" | "POST" | "DELETE";

interface Arg {
  /** parameter name */
  n: string;
  /** location: q = query, b = body */
  in: "q" | "b";
  /** required */
  req?: boolean;
}

interface OpEntry {
  name: string;
  method: Method;
  path: string; // full path including /v1 and {placeholders}
  pathParams: string[];
  summary: string;
  isList: boolean;
  args: Arg[];
}

interface ResourceEntry {
  resource: string;
  description: string;
  ops: OpEntry[];
}

/** Strip HTML tags / markdown links and collapse whitespace, truncate. */
function clean(text: string | undefined, max = 110): string {
  if (!text) return "";
  let s = text
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // first sentence-ish
  const dot = s.indexOf(". ");
  if (dot > 30 && dot < max) s = s.slice(0, dot + 1);
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + "…";
  return s;
}

/** Detect whether a 200 response is a Stripe list (object: "list"). */
function isListResponse(op: any): boolean {
  const schema = op?.responses?.["200"]?.content?.["application/json"]?.schema;
  const obj = schema?.properties?.object;
  if (obj?.enum && Array.isArray(obj.enum) && obj.enum.includes("list")) return true;
  // some lists are anyOf/allOf; also treat presence of data + has_more as a list
  const props = schema?.properties;
  if (props && props.data && props.has_more) return true;
  return false;
}

/** Extract body parameter properties for a POST operation. */
function bodyArgs(op: any): Arg[] {
  const schema =
    op?.requestBody?.content?.["application/x-www-form-urlencoded"]?.schema ??
    op?.requestBody?.content?.["application/json"]?.schema;
  if (!schema?.properties) return [];
  const required: string[] = Array.isArray(schema.required) ? schema.required : [];
  return Object.keys(schema.properties).map((n) => ({
    n,
    in: "b" as const,
    ...(required.includes(n) ? { req: true } : {}),
  }));
}

/** Extract query parameters for an operation. */
function queryArgs(op: any): Arg[] {
  const params: any[] = Array.isArray(op?.parameters) ? op.parameters : [];
  return params
    .filter((p) => p.in === "query")
    .map((p) => ({ n: p.name, in: "q" as const, ...(p.required ? { req: true } : {}) }));
}

/** Ordered path-parameter names extracted from the path template. */
function extractPathParams(path: string): string[] {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]!);
}

/**
 * Build a stable, human-friendly subcommand name from a path + method.
 * Verbs: list / create / retrieve / update / delete; custom actions keep their
 * literal verb (confirm, capture, pay, finalize, void, verify, ...).
 */
function actionName(
  segmentsAfterResource: string[],
  method: Method,
  endsWithId: boolean,
  hasGet: boolean,
  isList: boolean,
): string {
  const literals = segmentsAfterResource.filter((s) => !s.startsWith("{"));
  const prefix = literals.join("_");
  const join = (verb: string) => (prefix ? `${prefix}_${verb}` : verb);

  if (segmentsAfterResource.length === 0) {
    // operates on the collection or the resource root
    if (method === "GET") return isList ? "list" : "retrieve";
    if (method === "POST") return "create";
    return "delete";
  }

  if (endsWithId) {
    // operates on a specific (sub-)item: /res/{id} or /res/{id}/sub/{id}
    if (method === "GET") return join("retrieve");
    if (method === "POST") return join("update");
    return join("delete");
  }

  // ends with a literal segment: either a sub-collection or a custom action
  if (method === "GET") return isList ? join("list") : join("retrieve");
  if (method === "DELETE") return join("delete");
  // POST on a literal:
  //  - if a GET exists at the same path => sub-collection create
  //  - otherwise => custom action; the literal path *is* the verb
  if (hasGet) return join("create");
  return prefix; // e.g. confirm, capture, sources_verify, mark_uncollectible
}

const resources = new Map<string, ResourceEntry>();
const collisions: string[] = [];

const sortedPaths = Object.keys(paths).sort();
for (const fullPath of sortedPaths) {
  if (!fullPath.startsWith("/v1/")) continue;
  const item = paths[fullPath]!;
  const segments = fullPath.slice("/v1/".length).split("/");
  const resource = segments[0]!;
  const after = segments.slice(1);
  const endsWithId = after.length > 0 && after[after.length - 1]!.startsWith("{");
  const hasGet = !!item.get;

  if (!resources.has(resource)) {
    resources.set(resource, { resource, description: "", ops: [] });
  }
  const entry = resources.get(resource)!;

  for (const m of ["get", "post", "delete"] as const) {
    const op = item[m];
    if (!op) continue;
    const method = m.toUpperCase() as Method;
    const list = isListResponse(op);
    let name = actionName(after, method, endsWithId, hasGet, list);
    if (!name) name = method.toLowerCase();

    // de-collide within a resource
    if (entry.ops.some((o) => o.name === name)) {
      const base = name;
      let i = 2;
      while (entry.ops.some((o) => o.name === `${base}_${i}`)) i++;
      name = `${base}_${i}`;
      collisions.push(`${resource}: ${base} -> ${name} (${method} ${fullPath})`);
    }

    const args = method === "POST" ? bodyArgs(op) : queryArgs(op);
    entry.ops.push({
      name,
      method,
      path: fullPath,
      pathParams: extractPathParams(fullPath),
      summary: clean(op.description || op.summary),
      isList: list,
      args,
    });
  }
}

// Resource-level description: prefer the top-level list/retrieve summary. For
// namespaced resources (no bare list/retrieve, e.g. billing, checkout) a random
// sub-action summary would be misleading, so fall back to a generic label.
for (const entry of resources.values()) {
  entry.ops.sort((a, b) => a.name.localeCompare(b.name));
  const base =
    entry.ops.find((o) => o.name === "list") ?? entry.ops.find((o) => o.name === "retrieve");
  entry.description = base?.summary || `${entry.resource} — ${entry.ops.length} operations`;
}

const manifest = {
  generatedFrom: "stripe openapi spec3.json",
  apiVersion: spec.info?.version ?? "unknown",
  resourceCount: resources.size,
  operationCount: [...resources.values()].reduce((n, r) => n + r.ops.length, 0),
  resources: [...resources.values()].sort((a, b) => a.resource.localeCompare(b.resource)),
};

const outPath = join(import.meta.dir, "..", "src", "generated", "manifest.json");
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(manifest, null, 0));

console.log(`Wrote ${outPath}`);
console.log(`  apiVersion: ${manifest.apiVersion}`);
console.log(`  resources:  ${manifest.resourceCount}`);
console.log(`  operations: ${manifest.operationCount}`);
if (collisions.length) {
  console.log(`  collisions resolved: ${collisions.length}`);
  for (const c of collisions) console.log(`    - ${c}`);
}
