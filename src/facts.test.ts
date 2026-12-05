import { expect, test } from "vitest";
import { activity, overstated } from "./facts";
import { describe } from "./safety";

const info = { mint: "m", name: "n", symbol: "S", priceUsd: 1, liquidityUsd: 5000 };
const now = 1_000_000_000;

test("says plainly how busy a token is", () => {
  expect(activity({ ...info, lastTrade: now - 12 * 86_400 }, now)).toBe("No trades in 12 days");
  expect(activity({ ...info, lastTrade: now, volume24hUsd: 40, sellers24h: 3, change24h: -12.4 }, now)).toBe("$40 traded in 24h, 3 sellers, price down 12%");
  expect(activity(info, now)).toBe("");
});

test("only calls a price overstated when the gap matters", () => {
  expect([overstated(40, 12), overstated(1.2, 1), overstated(null, 1)]).toEqual([true, false, false]);
});

test("warns on flags and never turns unknown into safe", () => {
  const clear = { honeypot: false, mintAuthority: false, freezeAuthority: false, developerPercent: 1, top10Percent: 20 };
  expect(describe(clear)).toEqual({ warnings: [], note: "No warnings reported." });
  expect(describe({ ...clear, honeypot: null }).note).toBe("No warnings reported. Unknown: honeypot.");
  expect(describe({ ...clear, freezeAuthority: true }).warnings).toEqual(["Someone can still freeze accounts"]);
  const none = { honeypot: null, mintAuthority: null, freezeAuthority: null, developerPercent: null, top10Percent: null };
  expect(describe(none).note).toBe("CoinGecko has no safety data for this token.");
});
