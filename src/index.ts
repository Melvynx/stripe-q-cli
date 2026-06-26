#!/usr/bin/env bun
import { Command } from "commander";
import { globalFlags } from "./lib/config.js";
import { setCurrentAccount, listAccountAliases } from "./lib/accounts.js";
import { accountsCommand } from "./resources/accounts-cmd.js";
import { apiResource } from "./resources/api.js";
import { buildGeneratedResources, manifestMeta } from "./lib/command-factory.js";
import { handleError } from "./lib/errors.js";

/**
 * stripe-q-cli - Multi-account Stripe CLI with full Stripe API coverage.
 *
 * Usage:
 *   stripe-q-cli <account> <resource> <action> [options]
 *   stripe-q-cli codeline customers list --limit 5
 *   stripe-q-cli lumail products create -d name="Pro" -d "default_price_data[currency]=usd"
 *   stripe-q-cli saveit api GET /charges -q limit=3
 *   stripe-q-cli accounts list
 *
 * Every resource/action is generated from Stripe's official OpenAPI spec, so the
 * full API surface (list/create/retrieve/update/delete + custom actions like
 * confirm, capture, finalize, pay, void, ...) is available. The `api` command is
 * a raw escape hatch for anything else.
 */
const meta = manifestMeta();

const firstArg = process.argv[2];
const isGlobal =
  firstArg === "accounts" ||
  firstArg === "--help" ||
  firstArg === "-h" ||
  firstArg === "-V" ||
  firstArg === "--version" ||
  !firstArg;

async function main() {
  if (isGlobal) {
    const program = new Command();
    program
      .name("stripe-q-cli")
      .description(
        "Multi-account Stripe CLI — full Stripe API coverage\n\n" +
          `Stripe API ${meta.apiVersion} · ${meta.resourceCount} resources · ${meta.operationCount} operations\n\n` +
          "Usage: stripe-q-cli <account> <resource> <action> [options]\n" +
          "       stripe-q-cli <account> api <method> <path> [-d k=v] [-q k=v]\n\n" +
          "Accounts: " +
          (listAccountAliases().join(", ") || "(none configured)"),
      )
      .version(meta.apiVersion, "-V, --version", "output the bundled Stripe API version");
    program.addCommand(accountsCommand);
    await program.parseAsync();
    return;
  }

  // First arg is the account alias.
  const account = firstArg;
  setCurrentAccount(account);
  process.argv.splice(2, 1); // remove the account arg so commander sees the rest

  const program = new Command();
  program
    .name(`stripe-q-cli ${account}`)
    .description(
      `Stripe CLI for account: ${account}\n` +
        `Full Stripe API coverage (${meta.resourceCount} resources, ${meta.operationCount} operations)`,
    )
    .version(meta.apiVersion)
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

  program.addCommand(apiResource);
  for (const resource of buildGeneratedResources()) {
    program.addCommand(resource);
  }

  await program.parseAsync();
}

main().catch((err) => handleError(err, globalFlags.json));
