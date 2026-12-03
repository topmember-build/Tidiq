import type { TokenAccount } from "./classify";

export type Quote = { status: "ok"; usd: number } | { status: "none" } | { status: "error" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One quote at a time, paced to Jupiter's limit: 1 a second with a free key, 1 every 2 without.
export async function quoteAll(
  accounts: TokenAccount[],
  onQuote: (address: string, quote: Quote) => void,
  stopped: () => boolean,
  pause = sleep,
) {
  let gap = 2100;
  for (const a of accounts) {
    let quote: Quote = { status: "error" };
    for (let attempt = 0; attempt < 3 && !stopped(); attempt++) {
      try {
        const res = await fetch(`/api/quote?mint=${a.mint}&amount=${a.rawAmount}`);
        const body = await res.json();
        gap = body.keyed ? 1100 : 2100;
        if (res.ok) quote = body.usd === null ? { status: "none" } : { status: "ok", usd: body.usd };
        if (res.status !== 429) break;
      } catch {
        break;
      }
      await pause(5000);
    }
    if (stopped()) return;
    onQuote(a.address, quote);
    await pause(gap);
  }
}
