import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const balanceResource = new Command("balance")
  .description("Get account balance")
  .action(async () => {
    const data = await stripe.get("/balance") as any;
    const result = {
      available: data.available?.map((b: any) => `${(b.amount / 100).toFixed(2)} ${b.currency.toUpperCase()}`).join(", ") ?? "-",
      pending: data.pending?.map((b: any) => `${(b.amount / 100).toFixed(2)} ${b.currency.toUpperCase()}`).join(", ") ?? "-",
    };
    output(result);
  });
