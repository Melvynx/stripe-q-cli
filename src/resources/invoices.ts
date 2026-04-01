import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const invoicesResource = new Command("invoices")
  .description("Manage invoices")
  .addCommand(
    new Command("list")
      .description("List invoices")
      .option("--limit <n>", "Number of invoices", "10")
      .option("--status <status>", "Filter: draft, open, paid, void, uncollectible")
      .option("--customer <id>", "Filter by customer ID")
      .action(async (opts) => {
        const params: Record<string, string> = { limit: opts.limit };
        if (opts.status) params.status = opts.status;
        if (opts.customer) params.customer = opts.customer;
        const data = await stripe.get("/invoices", params) as any;
        const invoices = data.data.map((i: any) => ({
          id: i.id,
          customer: i.customer,
          status: i.status,
          amount_due: `${(i.amount_due / 100).toFixed(2)} ${i.currency.toUpperCase()}`,
          amount_paid: `${(i.amount_paid / 100).toFixed(2)} ${i.currency.toUpperCase()}`,
          created: new Date(i.created * 1000).toISOString().split("T")[0],
        }));
        output(invoices);
      }),
  );
