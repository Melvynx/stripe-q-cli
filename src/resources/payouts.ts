import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const payoutsResource = new Command("payouts")
  .description("List payouts")
  .option("--limit <n>", "Number of payouts", "10")
  .option("--status <status>", "Filter: paid, pending, in_transit, canceled, failed")
  .action(async (opts) => {
    const params: Record<string, string> = { limit: opts.limit };
    if (opts.status) params.status = opts.status;
    const data = await stripe.get("/payouts", params) as any;
    const payouts = data.data.map((p: any) => ({
      id: p.id,
      amount: `${(p.amount / 100).toFixed(2)} ${p.currency.toUpperCase()}`,
      status: p.status,
      arrival: new Date(p.arrival_date * 1000).toISOString().split("T")[0],
      created: new Date(p.created * 1000).toISOString().split("T")[0],
    }));
    output(payouts);
  });
