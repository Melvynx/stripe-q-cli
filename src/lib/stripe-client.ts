import { getAccountKey, getCurrentAccount } from "./accounts.js";
import { CliError } from "./errors.js";
import { log } from "./logger.js";

const BASE = "https://api.stripe.com/v1";
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000];
const TIMEOUT_MS = 30_000;

export type Method = "GET" | "POST" | "DELETE" | "PUT" | "PATCH";

/** Bearer auth with the account's secret key. */
function buildHeaders(key: string): Record<string, string> {
  return {
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
  };
}

/**
 * Encode an object as x-www-form-urlencoded using Stripe's bracket notation.
 * Used for BOTH request bodies and query strings so nested objects and arrays
 * (e.g. `metadata[order_id]`, `expand[]`) work identically everywhere.
 *
 * Keys that already contain Stripe bracket notation (e.g. "metadata[order_id]"
 * passed verbatim from `-d`) are preserved as-is.
 */
export function encodeForm(data: Record<string, unknown>, prefix = ""): string {
  const parts: string[] = [];
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined || val === null) continue;
    const fullKey = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(val)) {
      // If the key already ends in [] (e.g. a verbatim "expand[]" from -d), keep it.
      const arrKey = fullKey.endsWith("[]") ? fullKey : `${fullKey}[]`;
      for (const item of val) {
        if (item && typeof item === "object") {
          parts.push(encodeForm(item as Record<string, unknown>, arrKey));
        } else {
          parts.push(`${encodeURIComponent(arrKey)}=${encodeURIComponent(String(item))}`);
        }
      }
    } else if (typeof val === "object") {
      parts.push(encodeForm(val as Record<string, unknown>, fullKey));
    } else {
      parts.push(`${encodeURIComponent(fullKey)}=${encodeURIComponent(String(val))}`);
    }
  }
  return parts.filter(Boolean).join("&");
}

interface RequestOptions {
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}

async function request(method: Method, path: string, opts: RequestOptions = {}): Promise<unknown> {
  const account = getCurrentAccount();
  const key = getAccountKey(account);

  let url = `${BASE}${path}`;
  if (opts.query && Object.keys(opts.query).length > 0) {
    const qs = encodeForm(opts.query);
    if (qs) url += `?${qs}`;
  }

  const headers = buildHeaders(key);
  const fetchOpts: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };

  if (opts.body && Object.keys(opts.body).length > 0 && method !== "GET") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    fetchOpts.body = encodeForm(opts.body);
  }

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    log.debug(`[${account}] ${method} ${url}${attempt > 0 ? ` (retry ${attempt})` : ""}`);

    const res = await fetch(url, fetchOpts);

    if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
      const delay = RETRY_DELAYS[attempt] ?? 4000;
      log.warn(`${res.status} - retrying in ${delay / 1000}s...`);
      await Bun.sleep(delay);
      continue;
    }

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      const err = data as any;
      const msg = err?.error?.message ?? err?.message ?? res.statusText;
      const param = err?.error?.param ? ` (param: ${err.error.param})` : "";
      throw new CliError(res.status, `[${account}] ${res.status}: ${msg}${param}`);
    }

    return data;
  }

  throw new CliError(500, "Max retries exceeded");
}

export const stripe = {
  /** Arbitrary request — used by generated commands and the raw `api` command. */
  request(method: Method, path: string, opts: RequestOptions = {}) {
    return request(method, path, opts);
  },
  get(path: string, query?: Record<string, unknown>) {
    return request("GET", path, { query });
  },
  post(path: string, body?: Record<string, unknown>, query?: Record<string, unknown>) {
    return request("POST", path, { body, query });
  },
  delete(path: string, query?: Record<string, unknown>) {
    return request("DELETE", path, { query });
  },
};
