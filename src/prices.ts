export type TokenInfo = {
  mint: string;
  name: string;
  symbol: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  image?: string | null;
  volume24hUsd?: number | null;
  lastTrade?: number | null; // seconds since 1970
  change24h?: number | null; // percent
  sellers24h?: number | null;
};

// First-pass cut-offs. A real swap quote will confirm these later.
export const MIN_VALUE_USD = 0.1;
export const MIN_LIQUIDITY_USD = 1000;

// Rough proceeds of selling into a pool holding half its liquidity on each side.
// A big bag in a small pool is worth far less than balance x price.
export function assess(uiAmount: string, info: TokenInfo | undefined) {
  const no = (reason: string) => ({ group: "unsellable" as const, valueUsd: null, reason });
  if (!info || info.priceUsd === null) return no("No price found");
  const liquidity = info.liquidityUsd ?? 0;
  if (liquidity < MIN_LIQUIDITY_USD) return no("Hardly any buyers");
  const paper = Number(uiAmount) * info.priceUsd;
  const side = liquidity / 2;
  const proceeds = (paper * side) / (side + paper);
  if (proceeds < MIN_VALUE_USD) return no("Too small to sell");
  return { group: "maybe" as const, valueUsd: proceeds, reason: "" };
}

// Copycat tokens often borrow the names of well-known stablecoins.
const REAL: Record<string, string> = {
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
};
export const isCopycat = (info: TokenInfo | undefined) => {
  const real = info && REAL[info.symbol.toUpperCase()];
  return Boolean(real && real !== info.mint);
};

export async function fetchTokenInfo(mints: string[]): Promise<Map<string, TokenInfo>> {
  const unique = [...new Set(mints)];
  const found = new Map<string, TokenInfo>();
  for (let i = 0; i < unique.length; i += 50) {
    const res = await fetch(`/api/tokens?mints=${unique.slice(i, i + 50).join(",")}`);
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new Error(body?.error ?? "Price service is not running.");
    for (const t of body.tokens as TokenInfo[]) found.set(t.mint, t);
  }
  return found;
}
