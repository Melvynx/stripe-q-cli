import { existsSync, readFileSync, writeFileSync, mkdirSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { CliError } from "./errors.js";

const ACCOUNTS_DIR = join(homedir(), ".config", "stripe-multi");
const ACCOUNTS_FILE = join(ACCOUNTS_DIR, "accounts.json");

// Auto-load env vars from known .env files
const ENV_FILES = [
  join(homedir(), "cc/bun/.env"),
  join(homedir(), ".openclaw/.env"),
];

for (const envFile of ENV_FILES) {
  if (existsSync(envFile)) {
    const content = readFileSync(envFile, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      // Remove surrounding quotes
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

export interface StripeAccount {
  name: string;
  url?: string;
  key?: string;
}

/** Currently selected account for this command invocation */
let currentAccount: string | null = null;

export function setCurrentAccount(name: string): void {
  currentAccount = name;
}

export function getCurrentAccount(): string {
  if (!currentAccount) {
    throw new CliError(2, "No account selected. Use: stripe-q-cli <account> <command>");
  }
  return currentAccount;
}

/** Load all accounts from config */
export function loadAccounts(): Record<string, StripeAccount> {
  if (!existsSync(ACCOUNTS_FILE)) return {};
  return JSON.parse(readFileSync(ACCOUNTS_FILE, "utf-8"));
}

/** Save accounts to config */
export function saveAccounts(accounts: Record<string, StripeAccount>): void {
  mkdirSync(ACCOUNTS_DIR, { recursive: true });
  writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2));
}

/** Get Stripe key for an account. Checks config file first, then env var. */
export function getAccountKey(alias: string): string {
  const accounts = loadAccounts();
  const account = accounts[alias];

  // Check if key is stored in accounts.json
  if (account?.key) return account.key;

  // Fall back to env var: STRIPE_KEY_<ALIAS>
  const envKey = process.env[`STRIPE_KEY_${alias.toUpperCase()}`];
  if (envKey) return envKey;

  throw new CliError(
    2,
    `No Stripe key found for account "${alias}".`,
    `Set it with: stripe-q-cli accounts set-key ${alias} <key>\n` +
      `Or set env var: STRIPE_KEY_${alias.toUpperCase()}`,
  );
}

/** List account aliases */
export function listAccountAliases(): string[] {
  const accounts = loadAccounts();
  const fromConfig = Object.keys(accounts);

  // Also check env vars for STRIPE_KEY_*
  const fromEnv = Object.keys(process.env)
    .filter((k) => k.startsWith("STRIPE_KEY_"))
    .map((k) => k.replace("STRIPE_KEY_", "").toLowerCase());

  return [...new Set([...fromConfig, ...fromEnv])];
}
