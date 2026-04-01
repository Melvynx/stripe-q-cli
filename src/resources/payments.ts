import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const paymentsResource = new Command("payments")
  .description("List payment intents")
  .option("--limit <n>", "Number of payments", "10")
  .action(async (opts) => {
    const params: Record<string, string> = { limit: opts.limit };
    const data = await stripe.get("/payment_intents", params) as any;
    const payments = data.data.map((p: any) => ({
      id: p.id,
      amount: `${(p.amount / 100).toFixed(2)} ${p.currency.toUpperCase()}`,
      status: p.status,
      customer: p.customer ?? "-",
      description: p.description?.slice(0, 40) ?? "-",
      created: new Date(p.created * 1000).toISOString().split("T")[0],
    }));
    output(payments);
  });
