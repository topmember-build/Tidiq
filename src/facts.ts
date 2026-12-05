// Turns CoinGecko's figures into sentences a newcomer can act on.
import type { TokenInfo } from "./prices";

const DAY = 86_400;

export const money = (n: number) =>
  n > 0 && n < 1
    ? "under $1"
    : "$" + n.toLocaleString("en-US", { maximumFractionDigits: n < 1000 ? 0 : 1, notation: n < 1000 ? "standard" : "compact" });

// How busy the market for this token is. Empty when CoinGecko has nothing to say.
export function activity(info: TokenInfo | undefined, now = Date.now() / 1000) {
  if (!info) return "";
  const idle = info.lastTrade ? Math.floor((now - info.lastTrade) / DAY) : 0;
  if (idle >= 2) return `No trades in ${idle} days`;
  const parts: string[] = [];
  if (info.volume24hUsd != null) parts.push(info.volume24hUsd === 0 ? "No trades in 24h" : `${money(info.volume24hUsd)} traded in 24h`);
  if (info.sellers24h != null && info.sellers24h > 0 && info.sellers24h < 25) {
    parts.push(`${info.sellers24h} seller${info.sellers24h === 1 ? "" : "s"}`);
  }
  const change = Math.round(info.change24h ?? 0);
  if (Math.abs(change) >= 5) parts.push(`price ${change > 0 ? "up" : "down"} ${Math.abs(change)}%`);
  return parts.join(", ");
}

// What price x balance claims the holding is worth. A sale often pays less.
export const paperValue = (uiAmount: string, info: TokenInfo | undefined) =>
  info?.priceUsd == null ? null : Number(uiAmount) * info.priceUsd;

// True when the price on screen would mislead: at least 25% and 50 cents above what a sale pays.
export const overstated = (paper: number | null, real: number) => paper !== null && paper - real >= 0.5 && paper >= real * 1.25;
