/** Mask a secret key for display: "sk_l...7XvL". Never print the full key. */
export function maskToken(token: string): string {
  if (token.length <= 8) return "****";
  return `${token.slice(0, 4)}...${token.slice(-4)}`;
}
