#!/usr/bin/env bun
import { Command } from "commander";
import { globalFlags } from "./lib/config.js";
import { setCurrentAccount, listAccountAliases } from "./lib/accounts.js";
import { accountsCommand } from "./resources/accounts-cmd.js";
import { balanceResource } from "./resources/balance.js";
import { chargesResource } from "./resources/charges.js";
import { customersResource } from "./resources/customers.js";
import { subscriptionsResource } from "./resources/subscriptions.js";
import { invoicesResource } from "./resources/invoices.js";
import { paymentsResource } from "./resources/payments.js";
import { productsResource } from "./resources/products.js";
import { payoutsResource } from "./resources/payouts.js";

/**
 * stripe-q-cli - Multi-account Stripe CLI
 *
 * Usage:
 *   stripe-q-cli <account> <command> [options]
 *   stripe-q-cli codeline balance
 *   stripe-q-cli lumail charges --limit 5
 *   stripe-q-cli accounts list
 */

// Check if first arg is "accounts" (no account prefix needed)
const firstArg = process.argv[2];
if (firstArg === "accounts" || firstArg === "--help" || firstArg === "-h" || firstArg === "-V" || firstArg === "--version" || !firstArg) {
  // Global commands - no account needed
  const program = new Command();
  program
    .name("stripe-q-cli")
    .description("Multi-account Stripe CLI\n\nUsage: stripe-q-cli <account> <command>\n\nAccounts: " + listAccountAliases().join(", "))
    .version("1.0.0");
  program.addCommand(accountsCommand);
  program.parse();
} else {
  // First arg is the account alias
  const account = firstArg;
  setCurrentAccount(account);

  // Remove the account arg so commander sees the rest
  process.argv.splice(2, 1);

  const program = new Command();
  program
    .name(`stripe-q-cli ${account}`)
    .description(`Stripe CLI for account: ${account}`)
    .version("1.0.0")
    .option("--json", "Output as JSON", false)
    .option("--format <fmt>", "Output format: text, json, csv, yaml", "text")
    .option("--verbose", "Enable debug logging", false)
    .option("--no-color", "Disable colored output")
    .option("--no-header", "Omit table/csv headers")
    .hook("preAction", (_thisCmd, actionCmd) => {
      const root = actionCmd.optsWithGlobals();
      globalFlags.json = root.json ?? false;
      globalFlags.format = root.format ?? "text";
      globalFlags.verbose = root.verbose ?? false;
      globalFlags.noColor = root.color === false;
      globalFlags.noHeader = root.header === false;
    });

  program.addCommand(balanceResource);
  program.addCommand(chargesResource);
  program.addCommand(customersResource);
  program.addCommand(subscriptionsResource);
  program.addCommand(invoicesResource);
  program.addCommand(paymentsResource);
  program.addCommand(productsResource);
  program.addCommand(payoutsResource);

  program.parse();
}
