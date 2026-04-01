import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const productsResource = new Command("products")
  .description("List products")
  .option("--limit <n>", "Number of products", "10")
  .option("--active", "Only active products")
  .action(async (opts) => {
    const params: Record<string, string> = { limit: opts.limit };
    if (opts.active) params.active = "true";
    const data = await stripe.get("/products", params) as any;
    const products = data.data.map((p: any) => ({
      id: p.id,
      name: p.name,
      active: p.active,
      type: p.type ?? "-",
      created: new Date(p.created * 1000).toISOString().split("T")[0],
    }));
    output(products);
  });
