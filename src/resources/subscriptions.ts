import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const subscriptionsResource = new Command("subscriptions")
  .description("Manage subscriptions")
  .addCommand(
    new Command("list")
      .description("List subscriptions")
      .option("--limit <n>", "Number of subscriptions", "10")
      .option("--status <status>", "Filter: active, past_due, canceled, trialing, all")
      .option("--customer <id>", "Filter by customer ID")
      .action(async (opts) => {
        const params: Record<string, string> = { limit: opts.limit };
        if (opts.status) params.status = opts.status;
        if (opts.customer) params.customer = opts.customer;
        const data = await stripe.get("/subscriptions", params) as any;
        const subs = data.data.map((s: any) => ({
          id: s.id,
          customer: s.customer,
          status: s.status,
          plan: s.items?.data?.[0]?.price?.id ?? "-",
          amount: s.items?.data?.[0]?.price ? `${(s.items.data[0].price.unit_amount / 100).toFixed(2)} ${s.items.data[0].price.currency.toUpperCase()}` : "-",
          interval: s.items?.data?.[0]?.price?.recurring?.interval ?? "-",
          current_period_end: new Date(s.current_period_end * 1000).toISOString().split("T")[0],
        }));
        output(subs);
      }),
  );
