import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const chargesResource = new Command("charges")
  .description("List recent charges")
  .option("--limit <n>", "Number of charges", "10")
  .option("--status <status>", "Filter: succeeded, pending, failed")
  .action(async (opts) => {
    const params: Record<string, string> = { limit: opts.limit };
    const data = await stripe.get("/charges", params) as any;
    const charges = data.data.map((c: any) => ({
      id: c.id,
      amount: `${(c.amount / 100).toFixed(2)} ${c.currency.toUpperCase()}`,
      status: c.status,
      description: c.description?.slice(0, 50) ?? "-",
      customer: c.customer ?? "-",
      created: new Date(c.created * 1000).toISOString().split("T")[0],
    }));
    const filtered = opts.status ? charges.filter((c: any) => c.status === opts.status) : charges;
    output(filtered);
  });
