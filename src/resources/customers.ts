import { Command } from "commander";
import { stripe } from "../lib/stripe-client.js";
import { output } from "../lib/output.js";

export const customersResource = new Command("customers")
  .description("Manage customers")
  .addCommand(
    new Command("list")
      .description("List customers")
      .option("--limit <n>", "Number of customers", "10")
      .option("--email <email>", "Filter by email")
      .action(async (opts) => {
        const params: Record<string, string> = { limit: opts.limit };
        if (opts.email) params.email = opts.email;
        const data = await stripe.get("/customers", params) as any;
        const customers = data.data.map((c: any) => ({
          id: c.id,
          email: c.email ?? "-",
          name: c.name ?? "-",
          created: new Date(c.created * 1000).toISOString().split("T")[0],
        }));
        output(customers);
      }),
  )
  .addCommand(
    new Command("get")
      .description("Get a customer by ID")
      .argument("<id>", "Customer ID")
      .action(async (id) => {
        const data = await stripe.get(`/customers/${id}`) as any;
        output({
          id: data.id,
          email: data.email,
          name: data.name,
          phone: data.phone ?? "-",
          balance: `${(data.balance / 100).toFixed(2)} ${(data.currency ?? "usd").toUpperCase()}`,
          created: new Date(data.created * 1000).toISOString().split("T")[0],
        });
      }),
  );
