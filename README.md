# stripe-q-cli

A multi-account Stripe CLI with **full Stripe API coverage**. Every resource and
action is generated from Stripe's official OpenAPI spec, so the entire API surface
— `list` / `create` / `retrieve` / `update` / `delete` plus custom actions like
`confirm`, `capture`, `finalize`, `pay`, `void`, `verify`, … — is available from
the command line, scoped to any of your configured Stripe accounts.

> Bundled Stripe API version: **2026-06-24.dahlia** · **76 resources** · **587 operations**

## Install

```bash
git clone https://github.com/Melvynx/stripe-q-cli.git
cd stripe-q-cli
bun install
bun run build
npx api2cli link stripe-q   # links ~/.local/bin/stripe-q-cli and adds it to PATH
```

## Accounts

Keys are stored in `~/.config/stripe-multi/accounts.json` (or via
`STRIPE_KEY_<ALIAS>` env vars). Keys are never printed in full — only masked.

```bash
stripe-q-cli accounts list
stripe-q-cli accounts add <alias> --name "Name" --url "https://example.com" --key sk_live_...
stripe-q-cli accounts set-key <alias> sk_live_...
stripe-q-cli accounts remove <alias>
```

## Usage

```
stripe-q-cli <account> <resource> <action> [path-args] [options]
stripe-q-cli <account> api <method> <path> [-d k=v] [-q k=v]
```

Discover everything with `--help` at any level:

```bash
stripe-q-cli <account> --help                     # list all 76 resources
stripe-q-cli <account> customers --help           # list actions for a resource
stripe-q-cli <account> customers create --help    # show available API params
```

### Examples

```bash
# Read
stripe-q-cli codeline balance retrieve
stripe-q-cli codeline customers list --limit 5
stripe-q-cli codeline charges list --limit 10
stripe-q-cli codeline subscriptions retrieve sub_123

# Create / update (body params via -d, repeatable; nested via bracket notation)
stripe-q-cli codeline products create -d name="Pro plan" -d "metadata[tier]=gold"
stripe-q-cli codeline prices create -d product=prod_123 -d unit_amount=999 \
  -d currency=usd -d "recurring[interval]=month"
stripe-q-cli codeline customers update cus_123 -d email="new@example.com"

# Custom actions (path args come first, in path order)
stripe-q-cli codeline payment_intents capture pi_123
stripe-q-cli codeline invoices finalize in_123
stripe-q-cli codeline subscriptions cancel sub_123

# Delete
stripe-q-cli codeline products delete prod_123

# Raw escape hatch — any method, any path, any param (100% coverage)
stripe-q-cli codeline api GET /charges -q limit=3
stripe-q-cli codeline api POST /payment_intents/pi_123/cancel
```

## Parameters

- `-d, --data <key=value>` — request body param (POST). Repeatable. Supports
  Stripe bracket notation for nested fields and arrays, e.g.
  `-d "items[0][price]=price_123"`, `-d "expand[]=customer"`.
- `-q, --query <key=value>` — query-string param. Repeatable.
- `-e, --expand <field>` — expand a response field. Repeatable.
- `--limit`, `--starting-after`, `--ending-before` — convenience flags on list actions.

## Output

Defaults to a compact human-readable table/key-value view. Use global flags
(after the action) to change the format:

```bash
stripe-q-cli codeline customers list --json     # full objects, JSON envelope
stripe-q-cli codeline customers list --format csv
```

`--json` returns `{ "ok": true, "data": ..., "meta": { "total": N } }`, or
`{ "ok": false, "error": { "code": N, "message": "..." } }` on failure.

Other global flags: `--format <text|json|csv|yaml>`, `--verbose`, `--no-color`,
`--no-header`. Exit codes: `0` success, `1` API error, `2` usage error.

## Regenerating for a newer Stripe API

The command set is derived from Stripe's OpenAPI spec. To refresh it:

```bash
curl -fsSL -o /tmp/stripe-spec3.json \
  https://raw.githubusercontent.com/stripe/openapi/master/openapi/spec3.json
bun run generate /tmp/stripe-spec3.json   # rewrites src/generated/manifest.json
bun run build
```

The spec itself is intentionally not committed (~8 MB); only the compact
`src/generated/manifest.json` is. See `scripts/generate-manifest.ts`.

---

Made with [api2cli.dev](https://api2cli.dev); command set generated from the
official [stripe/openapi](https://github.com/stripe/openapi) spec.
