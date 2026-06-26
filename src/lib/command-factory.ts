import { Command } from "commander";
import pc from "picocolors";
import { stripe, type Method } from "./stripe-client.js";
import { output } from "./output.js";
import { globalFlags } from "./config.js";
import manifest from "../generated/manifest.json" with { type: "json" };

interface Arg {
  n: string;
  in: "q" | "b";
  req?: boolean;
}
interface Op {
  name: string;
  method: Method;
  path: string;
  pathParams: string[];
  summary: string;
  isList: boolean;
  args: Arg[];
}
interface Resource {
  resource: string;
  description: string;
  ops: Op[];
}
interface Manifest {
  apiVersion: string;
  resources: Resource[];
}

const m = manifest as unknown as Manifest;

/** Commander collector for repeatable key=value options. */
function collect(val: string, prev: string[]): string[] {
  prev.push(val);
  return prev;
}

/**
 * Parse `key=value` pairs into an object. A repeated key becomes an array.
 * Keys keep Stripe bracket notation verbatim (e.g. `metadata[order_id]`),
 * which the form encoder passes through unchanged.
 */
function parsePairs(pairs: string[] | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of pairs ?? []) {
    const idx = p.indexOf("=");
    const key = idx === -1 ? p : p.slice(0, idx);
    const value = idx === -1 ? "" : p.slice(idx + 1);
    if (key in out) {
      const cur = out[key];
      if (Array.isArray(cur)) cur.push(value);
      else out[key] = [cur, value];
    } else {
      out[key] = value;
    }
  }
  return out;
}

/** Fields worth showing in a list table, in display order. */
const SUMMARY_KEYS = [
  "id",
  "object",
  "name",
  "email",
  "description",
  "status",
  "active",
  "amount",
  "amount_due",
  "amount_total",
  "amount_paid",
  "unit_amount",
  "currency",
  "quantity",
  "interval",
  "customer",
  "created",
];

function summarizeRow(item: unknown): Record<string, unknown> {
  if (!item || typeof item !== "object") return { value: item };
  const o = item as Record<string, unknown>;
  const row: Record<string, unknown> = {};
  const currency = typeof o.currency === "string" ? o.currency.toUpperCase() : "";
  for (const k of SUMMARY_KEYS) {
    if (!(k in o)) continue;
    let v = o[k];
    if (k === "created" && typeof v === "number") {
      v = new Date(v * 1000).toISOString().split("T")[0];
    } else if ((k.startsWith("amount") || k === "unit_amount") && typeof v === "number") {
      v = `${(v / 100).toFixed(2)}${currency ? " " + currency : ""}`;
    }
    row[k] = v;
  }
  if (Object.keys(row).length === 0) {
    row.id = o.id ?? "-";
    row.object = o.object ?? "-";
  }
  return row;
}

function renderResult(res: unknown, op: Op): void {
  const wantRaw =
    globalFlags.json || globalFlags.format === "json" || globalFlags.format === "yaml";
  const data = res as Record<string, unknown> | null;
  if (op.isList && data && Array.isArray(data.data)) {
    const items = data.data as unknown[];
    output(wantRaw ? items : items.map(summarizeRow));
    if (!wantRaw && data.has_more) {
      console.error(pc.dim("… more results available (use --starting-after <id>)"));
    }
    return;
  }
  output(res);
}

/** Output flags, duplicated onto every leaf command so they work post-subcommand. */
function addOutputFlags(cmd: Command): Command {
  return cmd
    .option("--json", "Output as JSON")
    .option("--format <fmt>", "Output format: text, json, csv, yaml")
    .option("--verbose", "Enable debug logging")
    .option("--no-color", "Disable colored output")
    .option("--no-header", "Omit table/csv headers");
}

function buildOp(op: Op): Command {
  const sub = new Command(op.name);
  sub.description(op.summary || `${op.method} ${op.path}`);

  for (const p of op.pathParams) {
    sub.argument(`<${p}>`, `${p} path parameter`);
  }

  if (op.method === "GET") {
    sub.option("-q, --query <key=value>", "query parameter (repeatable)", collect, []);
    if (op.isList) {
      sub.option("--limit <n>", "maximum number of objects to return");
      sub.option("--starting-after <id>", "pagination cursor (after this object id)");
      sub.option("--ending-before <id>", "pagination cursor (before this object id)");
    }
  } else if (op.method === "POST") {
    sub.option("-d, --data <key=value>", "body parameter (repeatable)", collect, []);
    sub.option("-q, --query <key=value>", "query parameter (repeatable)", collect, []);
  } else {
    sub.option("-q, --query <key=value>", "query parameter (repeatable)", collect, []);
  }
  sub.option("-e, --expand <field>", "expand a response field (repeatable)", collect, []);
  addOutputFlags(sub);

  // Document available API parameters in --help.
  if (op.args.length) {
    const flag = op.method === "POST" ? "-d" : "-q";
    const req = op.args.filter((a) => a.req).map((a) => a.n);
    const opt = op.args.filter((a) => !a.req).map((a) => a.n);
    let help = "";
    if (req.length) help += `\n${pc.bold("Required params")} (${flag}): ${req.join(", ")}`;
    if (opt.length) help += `\n${pc.dim("Optional params")} (${flag}): ${opt.join(", ")}`;
    if (help) sub.addHelpText("after", help + "\n");
  }

  sub.action(async (...callArgs: unknown[]) => {
    callArgs.pop(); // Command instance
    const opts = callArgs.pop() as Record<string, any>;
    const positionals = callArgs as string[];

    let path = op.path.replace(/^\/v1/, "");
    op.pathParams.forEach((name, i) => {
      path = path.replace(`{${name}}`, encodeURIComponent(positionals[i] ?? ""));
    });

    const query = parsePairs(opts.query);
    const body = parsePairs(opts.data);
    if (opts.limit !== undefined) query.limit = opts.limit;
    if (opts.startingAfter !== undefined) query.starting_after = opts.startingAfter;
    if (opts.endingBefore !== undefined) query.ending_before = opts.endingBefore;
    if (Array.isArray(opts.expand) && opts.expand.length) {
      if (op.method === "POST") body.expand = opts.expand;
      else query.expand = opts.expand;
    }

    let res: unknown;
    if (op.method === "GET") res = await stripe.get(path, query);
    else if (op.method === "POST") res = await stripe.post(path, body, query);
    else res = await stripe.delete(path, query);

    renderResult(res, op);
  });

  return sub;
}

/** Build one top-level Command per Stripe resource, each with its operations. */
export function buildGeneratedResources(): Command[] {
  return m.resources.map((r) => {
    const cmd = new Command(r.resource);
    const desc = r.description.length > 70 ? r.description.slice(0, 69) + "…" : r.description;
    cmd.description(desc || `${r.resource} operations`);
    for (const op of r.ops) cmd.addCommand(buildOp(op));
    return cmd;
  });
}

export function manifestMeta() {
  return {
    apiVersion: m.apiVersion,
    resourceCount: m.resources.length,
    operationCount: m.resources.reduce((n, r) => n + r.ops.length, 0),
  };
}

export { addOutputFlags };
