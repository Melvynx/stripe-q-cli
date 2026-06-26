import { Command } from "commander";
import { stripe, type Method } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";
import { CliError } from "../lib/errors.js";
import { addOutputFlags } from "../lib/command-factory.js";

const METHODS: Method[] = ["GET", "POST", "DELETE", "PUT", "PATCH"];

function collect(val: string, prev: string[]): string[] {
  prev.push(val);
  return prev;
}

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

/** Normalise any user-supplied path to one the client can append to its /v1 base. */
function normalizePath(raw: string): string {
  let p = raw.trim();
  p = p.replace(/^https?:\/\/[^/]+/i, "");
  if (!p.startsWith("/")) p = `/${p}`;
  p = p.replace(/^\/v1/, "");
  return p;
}

/**
 * Raw passthrough to any Stripe endpoint. This is the escape hatch that
 * guarantees 100% API coverage — including endpoints newer than the bundled
 * spec — for any method, path, query, and body parameter.
 *
 *   stripe-q-cli <account> api GET /customers -q limit=3
 *   stripe-q-cli <account> api POST /products -d name="Pro" -d "metadata[tier]=gold"
 *   stripe-q-cli <account> api DELETE /products/prod_123
 */
export const apiResource = addOutputFlags(
  new Command("api")
    .description("Raw request to any Stripe API endpoint (100% coverage escape hatch)")
    .argument("<method>", "HTTP method: get, post, delete, put, patch")
    .argument("<path>", "API path, e.g. /customers or /v1/customers/cus_123")
    .option("-d, --data <key=value>", "body parameter (repeatable)", collect, [])
    .option("-q, --query <key=value>", "query parameter (repeatable)", collect, [])
    .addHelpText(
      "after",
      "\nExamples:\n" +
        "  api GET /customers -q limit=3\n" +
        '  api POST /products -d name="Pro plan" -d "metadata[tier]=gold"\n' +
        "  api POST /payment_intents/pi_123/capture\n" +
        "  api DELETE /products/prod_123\n",
    )
    .action(async (methodArg: string, pathArg: string, opts: Record<string, any>) => {
      const method = methodArg.toUpperCase() as Method;
      if (!METHODS.includes(method)) {
        throw new CliError(2, `Invalid method "${methodArg}". Use one of: ${METHODS.join(", ")}`);
      }
      const path = normalizePath(pathArg);
      const query = parsePairs(opts.query);
      const body = parsePairs(opts.data);
      const res = await stripe.request(method, path, {
        query: Object.keys(query).length ? query : undefined,
        body: Object.keys(body).length ? body : undefined,
      });
      output(res);
    }),
);
