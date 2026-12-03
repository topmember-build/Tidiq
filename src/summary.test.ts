import { expect, test } from "vitest";
import type { TokenAccount } from "./classify";
import type { Quote } from "./quotes";
import { SOL_MINT, summarise } from "./summary";

const acc: TokenAccount = {
  address: "a", mint: "m", program: "token", rawAmount: "5",
  decimals: 6, uiAmount: "3", lamports: 2_000_000, frozen: false,
};
const price = (mint: string, priceUsd: number) => [mint, { mint, name: mint, symbol: mint, priceUsd, liquidityUsd: 1e6 }] as const;
const info = new Map([price("m", 2), price(SOL_MINT, 100)]);
const quoted = (usd: number) => new Map<string, Quote>([["a", { status: "ok", usd }]]);

test("counts the quote, not balance x price, plus deposits", () => {
  const s = summarise([acc, { ...acc, address: "e", rawAmount: "0" }], info, quoted(1.5));
  expect(s.totalUsd).toBeCloseTo(1.7);
});

test("leaves large holdings out of the total", () => {
  const s = summarise([acc], info, quoted(500));
  expect([s.keep.length, s.totalUsd]).toEqual([1, 0]);
});

test("counts nothing until a quote arrives", () => {
  const s = summarise([acc], info, new Map());
  expect([s.pending.length, s.totalUsd]).toEqual([1, 0]);
});

test("gives no total when the deposit can't be valued", () => {
  expect(summarise([{ ...acc, rawAmount: "0" }], new Map(), new Map()).totalUsd).toBeNull();
});
