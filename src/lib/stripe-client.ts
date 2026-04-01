import { getAccountKey, getCurrentAccount } from "./accounts.js";
import { CliError } from "./errors.js";
import { log } from "./logger.js";

const BASE = "https://api.stripe.com/v1";
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000];
const TIMEOUT_MS = 30_000;

type Method = "GET" | "POST" | "DELETE";

/** Stripe uses form-encoded bodies and Basic auth (key as username) */
function buildHeaders(key: string): Record<string, string> {
  return {
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
  };
}

/** Encode object as x-www-form-urlencoded (supports nested objects with Stripe's bracket notation) */
function encodeForm(data: Record<string, unknown>, prefix = ""): string {
  const parts: string[] = [];
  for (const [key, val] of Object.entries(data)) {
    if (val === undefined || val === null) continue;
    const fullKey = prefix ? `${prefix}[${key}]` : key;
    if (typeof val === "object" && !Array.isArray(val)) {
      parts.push(encodeForm(val as Record<string, unknown>, fullKey));
    } else if (Array.isArray(val)) {
      for (const item of val) {
        parts.push(`${encodeURIComponent(fullKey)}[]=${encodeURIComponent(String(item))}`);
      }
    } else {
      parts.push(`${encodeURIComponent(fullKey)}=${encodeURIComponent(String(val))}`);
    }
  }
  return parts.filter(Boolean).join("&");
}

async function request(method: Method, path: string, opts: { params?: Record<string, string>; body?: Record<string, unknown> } = {}): Promise<unknown> {
  const account = getCurrentAccount();
  const key = getAccountKey(account);

  let url = `${BASE}${path}`;
  if (opts.params) {
    const filtered = Object.fromEntries(
      Object.entries(opts.params).filter(([, v]) => v !== undefined && v !== ""),
    );
    if (Object.keys(filtered).length > 0) {
      url += `?${new URLSearchParams(filtered).toString()}`;
    }
  }

  const headers = buildHeaders(key);
  const fetchOpts: RequestInit = {
    method,
    headers,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };

  if (opts.body && method === "POST") {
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
      throw new CliError(res.status, `[${account}] ${res.status}: ${msg}`);
    }

    return data;
  }

  throw new CliError(500, "Max retries exceeded");
}

export const stripe = {
  get(path: string, params?: Record<string, string>) {
    return request("GET", path, { params });
  },
  post(path: string, body?: Record<string, unknown>) {
    return request("POST", path, { body });
  },
  delete(path: string) {
    return request("DELETE", path);
  },
};
