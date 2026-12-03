import { expect, test, vi } from "vitest";
import worker from "./worker/index.js";

const mint = "So11111111111111111111111111111111111111112";
const call = (q, env = { COINGECKO_API_KEY: "test" }) =>
  worker.fetch(new Request(`http://x/api/tokens?mints=${q}`), env);

test("rejects bad addresses", async () => {
  expect((await call("../etc")).status).toBe(400);
});

test("sends the key and trims the response", async () => {
  const spy = vi.fn(async () =>
    Response.json({ data: [{ attributes: { address: mint, name: "Wrapped SOL", symbol: "SOL", price_usd: "10", total_reserve_in_usd: "5" } }] }),
  );
  vi.stubGlobal("fetch", spy);
  const body = await (await call(mint)).json();
  expect(spy.mock.calls[0][1].headers["x-cg-pro-api-key"]).toBe("test");
  expect(body.tokens[0]).toEqual({ mint, name: "Wrapped SOL", symbol: "SOL", priceUsd: 10, liquidityUsd: 5 });
});

test("turns a Jupiter quote into dollars without sending a wallet", async () => {
  const spy = vi.fn(async () => Response.json({ outAmount: "1500000", transaction: null }));
  vi.stubGlobal("fetch", spy);
  const res = await worker.fetch(new Request(`http://x/api/quote?mint=${mint}&amount=100`), {});
  expect(await res.json()).toEqual({ keyed: false, usd: 1.5 });
  expect(spy.mock.calls[0][0]).not.toContain("taker");
});
