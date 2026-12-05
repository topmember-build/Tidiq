import { groupAccounts, type TokenAccount } from "./classify";
import { activity, overstated, paperValue, money as dollars } from "./facts";
import { assess, MIN_VALUE_USD, type TokenInfo } from "./prices";
import type { Quote } from "./quotes";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
// Anything that sells for more than this isn't clutter. The owner should decide for themselves.
export const KEEP_ABOVE_USD = 20;
const MONEY = new Set([
  SOL_MINT,
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
]);

export type Row = { account: TokenAccount; info: TokenInfo | undefined; note: string; usd: number | null; detail: string };

export function summarise(accounts: TokenAccount[], info: Map<string, TokenInfo>, quotes: Map<string, Quote>) {
  const { empty, tokens, skipped } = groupAccounts(accounts);
  const sellable: Row[] = [];
  const keep: Row[] = [];
  const stuck: Row[] = [];
  const pending: TokenAccount[] = [];
  const toQuote: TokenAccount[] = [];

  for (const account of tokens) {
    const token = info.get(account.mint);
    const row = (note: string, usd: number | null = null) => {
      const paper = paperValue(account.uiAmount, token);
      const detail = MONEY.has(account.mint)
        ? ""
        : usd !== null && overstated(paper, usd)
          ? `Price says ${dollars(paper!)}, a sale pays less`
          : note === "No buyer found" && paper !== null && paper >= 1
            ? `Price says ${dollars(paper)}, but nobody is buying`
            : activity(token);
      return { account, info: token, note, usd, detail };
    };
    if (MONEY.has(account.mint)) {
      keep.push(row("Cash or stablecoin"));
      continue;
    }
    const first = assess(account.uiAmount, token);
    if (first.group === "unsellable") {
      stuck.push(row(first.reason));
      continue;
    }
    toQuote.push(account);
    const q = quotes.get(account.address);
    if (!q) pending.push(account);
    else if (q.status === "error") stuck.push(row("Couldn't get a quote"));
    else if (q.status === "none") stuck.push(row("No buyer found"));
    else if (q.usd < MIN_VALUE_USD) stuck.push(row("Too small to sell"));
    else if (q.usd > KEEP_ABOVE_USD) keep.push(row("", q.usd));
    else sellable.push(row("", q.usd));
  }

  sellable.sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
  const depositSol = empty.reduce((sum, a) => sum + a.lamports, 0) / 1e9;
  const solPrice = info.get(SOL_MINT)?.priceUsd ?? null;
  const tokensUsd = sellable.reduce((sum, r) => sum + (r.usd ?? 0), 0);
  // What the same tokens look like if you trust price x balance alone.
  const paperUsd = sellable.reduce((sum, r) => sum + (paperValue(r.account.uiAmount, r.info) ?? r.usd ?? 0), 0);
  // null when there is a deposit but no SOL price to value it with
  const totalUsd = depositSol > 0 && solPrice === null ? null : tokensUsd + depositSol * (solPrice ?? 0);
  return { empty, skipped, sellable, keep, stuck, pending, toQuote, depositSol, totalUsd, tokensUsd, paperUsd };
}
