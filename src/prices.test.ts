import { expect, test } from "vitest";
import { assess, isCopycat } from "./prices";

const info = { mint: "m", name: "n", symbol: "S", priceUsd: 2, liquidityUsd: 5000 };

test("groups by value and liquidity", () => {
  expect(assess("1", info).valueUsd).toBeCloseTo(2, 1);
  expect(assess("0.01", info).reason).toBe("Too small to sell");
  expect(assess("1", { ...info, liquidityUsd: 10 }).reason).toBe("Hardly any buyers");
  expect(assess("1", undefined).reason).toBe("No price found");
});

test("never values a sale above what the pool could pay", () => {
  expect(assess("1000000", info).valueUsd).toBeLessThan(2500);
});

test("spots a copycat stablecoin", () => {
  expect(isCopycat({ ...info, symbol: "USDC" })).toBe(true);
  expect(isCopycat({ ...info, symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" })).toBe(false);
});
