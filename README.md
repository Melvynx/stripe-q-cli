# stripe-q-cli

CLI for the stripe-q API. Made with [api2cli.dev](https://api2cli.dev).

## Install

```bash
npx api2cli install <user>/stripe-q-cli
```

This clones the repo, builds the CLI, links it to your PATH, and installs the AgentSkill to your coding agents.

## Install AgentSkill only

```bash
npx skills add <user>/stripe-q-cli
```

## Usage

```bash
stripe-q-cli auth set "your-token"
stripe-q-cli auth test
stripe-q-cli --help
```

## Resources

Run `stripe-q-cli --help` to see available resources.

## Global Flags

All commands support: `--json`, `--format <text|json|csv|yaml>`, `--verbose`, `--no-color`, `--no-header`
