import { Command } from "commander";
import { loadAccounts, saveAccounts, listAccountAliases, getAccountKey } from "../lib/accounts.js";
import { output } from "../lib/output.js";
import { maskToken } from "../lib/auth.js";

export const accountsCommand = new Command("accounts")
  .description("Manage Stripe accounts")
  .addCommand(
    new Command("list")
      .description("List all configured accounts")
      .action(() => {
        const aliases = listAccountAliases();
        if (aliases.length === 0) {
          console.log("No accounts configured.");
          return;
        }
        const accounts = loadAccounts();
        const rows = aliases.map((alias) => {
          let key: string;
          try {
            key = maskToken(getAccountKey(alias));
          } catch {
            key = "(missing)";
          }
          return {
            alias,
            name: accounts[alias]?.name ?? alias,
            url: accounts[alias]?.url ?? "-",
            key,
          };
        });
        output(rows);
      }),
  )
  .addCommand(
    new Command("set-key")
      .description("Set Stripe API key for an account")
      .argument("<alias>", "Account alias (e.g. codeline)")
      .argument("<key>", "Stripe API key (sk_live_...)")
      .action((alias, key) => {
        const accounts = loadAccounts();
        if (!accounts[alias]) {
          accounts[alias] = { name: alias };
        }
        accounts[alias].key = key;
        saveAccounts(accounts);
        console.log(`Key set for ${alias}: ${maskToken(key)}`);
      }),
  )
  .addCommand(
    new Command("add")
      .description("Add a new account")
      .argument("<alias>", "Account alias")
      .option("--name <name>", "Display name")
      .option("--url <url>", "Product URL")
      .option("--key <key>", "Stripe API key")
      .action((alias, opts) => {
        const accounts = loadAccounts();
        accounts[alias] = {
          name: opts.name ?? alias,
          url: opts.url,
          key: opts.key,
        };
        saveAccounts(accounts);
        console.log(`Account "${alias}" added.`);
      }),
  )
  .addCommand(
    new Command("remove")
      .description("Remove an account")
      .argument("<alias>", "Account alias")
      .action((alias) => {
        const accounts = loadAccounts();
        delete accounts[alias];
        saveAccounts(accounts);
        console.log(`Account "${alias}" removed.`);
      }),
  );
