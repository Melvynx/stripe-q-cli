/** CLI binary name. */
export const APP_CLI = "stripe-q-cli";

/** Stripe REST API base URL. */
export const BASE_URL = "https://api.stripe.com/v1";

/** Global state for output flags (set by the root command's preAction hook). */
export const globalFlags = {
  json: false,
  format: "text" as "text" | "json" | "csv" | "yaml",
  verbose: false,
  noColor: false,
  noHeader: false,
};
