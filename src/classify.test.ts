import { expect, test } from "vitest";
import { groupAccounts, type TokenAccount } from "./classify";

const base: TokenAccount = {
  address: "a", mint: "m", program: "token", rawAmount: "100",
  decimals: 6, uiAmount: "0.0001", lamports: 2039280, frozen: false,
};

test("sorts empty, token, NFT-like and frozen accounts", () => {
  const g = groupAccounts([
    base,
    { ...base, rawAmount: "0" },
    { ...base, rawAmount: "1", decimals: 0 },
    { ...base, rawAmount: "0", frozen: true },
  ]);
  expect([g.tokens.length, g.empty.length, g.skipped.length]).toEqual([1, 1, 2]);
});
