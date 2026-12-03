import { expect, test, vi } from "vitest";
import type { TokenAccount } from "./classify";
import { quoteAll, type Quote } from "./quotes";

test("retries when rate limited, then reports the quote", async () => {
  const replies = [Response.json({ keyed: false }, { status: 429 }), Response.json({ keyed: false, usd: 1.25 })];
  vi.stubGlobal("fetch", vi.fn(async () => replies.shift()));
  const got: Quote[] = [];
  await quoteAll([{ address: "a", mint: "m", rawAmount: "1" } as TokenAccount], (_, q) => got.push(q), () => false, async () => {});
  expect(got).toEqual([{ status: "ok", usd: 1.25 }]);
});
