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
  expect(spy.mock.calls[0][0]).toContain("include=top_pools");
  expect(body.tokens[0]).toEqual({
    mint, name: "Wrapped SOL", symbol: "SOL", priceUsd: 10, liquidityUsd: 5,
    image: null, volume24hUsd: null, lastTrade: null, change24h: null, sellers24h: null,
  });
});

test("reads pool figures only when the token is the pool's base token", async () => {
  const other = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const token = (address) => ({ attributes: { address, volume_usd: { h24: "40" }, image_url: "missing.png" }, relationships: { top_pools: { data: [{ id: "p" }] } } });
  const pool = { id: "p", attributes: { price_change_percentage: { h24: "-12" }, transactions: { h24: { sellers: 3 } } }, relationships: { base_token: { data: { id: `solana_${mint}` } } } };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [token(mint), token(other)], included: [pool] })));
  const { tokens } = await (await call(mint)).json();
  expect(tokens.map((t) => [t.volume24hUsd, t.change24h, t.sellers24h, t.image])).toEqual([[40, -12, 3, null], [40, null, null, null]]);
});

test("reports safety flags, and unknown as unknown", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: { attributes: {
    is_honeypot: "unknown", mint_authority: "no", freeze_authority: mint,
    developer_holding_percentage: "10.72", holders: { distribution_percentage: { top_10: "32.9" } },
  } } })));
  const res = await worker.fetch(new Request(`http://x/api/safety?mint=${mint}`), { COINGECKO_API_KEY: "test" });
  expect(await res.json()).toEqual({ honeypot: null, mintAuthority: false, freezeAuthority: true, developerPercent: 10.72, top10Percent: 32.9 });
});

test("turns a Jupiter quote into dollars without sending a wallet", async () => {
  const spy = vi.fn(async () => Response.json({ outAmount: "1500000", transaction: null }));
  vi.stubGlobal("fetch", spy);
  const res = await worker.fetch(new Request(`http://x/api/quote?mint=${mint}&amount=100`), {});
  expect(await res.json()).toEqual({ keyed: false, usd: 1.5 });
  expect(spy.mock.calls[0][0]).not.toContain("taker");
});

const rpcEnv = { SOLANA_RPC_URL: "https://rpc.example/key" };
const rpcCall = (body, env = rpcEnv, headers = {}) =>
  worker.fetch(new Request("http://x/api/rpc", { method: "POST", headers, body: JSON.stringify(body) }), env);

test("forwards an allowed Solana call to the private RPC address", async () => {
  const spy = vi.fn(async () => Response.json({ result: 1 }));
  vi.stubGlobal("fetch", spy);
  const res = await rpcCall({ method: "getBlockHeight" });
  expect([res.status, spy.mock.calls[0][0]]).toEqual([200, rpcEnv.SOLANA_RPC_URL]);
});

test("refuses other calls, batches, other programs, other sites and oversized bodies", async () => {
  const spy = vi.fn();
  vi.stubGlobal("fetch", spy);
  const statuses = await Promise.all([
    rpcCall({ method: "getProgramAccounts" }),
    rpcCall([{ method: "getBlockHeight" }]),
    rpcCall({ method: "getTokenAccountsByOwner", params: ["a", { mint }] }),
    rpcCall({ method: "getBlockHeight" }, rpcEnv, { "sec-fetch-site": "cross-site" }),
    rpcCall({ method: "sendTransaction", params: ["x".repeat(5000)] }),
  ]);
  expect(statuses.map((r) => r.status)).toEqual([403, 403, 403, 403, 413]);
  expect(spy).not.toHaveBeenCalled();
});

test("stops a visitor who goes over the limit", async () => {
  const res = await rpcCall({ method: "getBlockHeight" }, { ...rpcEnv, RPC_LIMIT: { limit: async () => ({ success: false }) } });
  expect(res.status).toBe(429);
});

test("builds a USDC trade for the owner without adding a fee", async () => {
  const spy = vi.fn(async () => Response.json({ transaction: "AAAA", requestId: "r", outAmount: "2500000" }));
  vi.stubGlobal("fetch", spy);
  const res = await worker.fetch(new Request(`http://x/api/order?mint=${mint}&amount=5&taker=${mint}`), {});
  expect(await res.json()).toEqual({ transaction: "AAAA", requestId: "r", usd: 2.5 });
  expect(spy.mock.calls[0][0]).toContain("outputMint=EPjFWdd5");
  expect(spy.mock.calls[0][0]).not.toContain("referral");
});

test("reports an unreachable execute as unknown, not failed", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  const res = await worker.fetch(new Request("http://x/api/execute", { method: "POST", body: '{"signedTransaction":"AA","requestId":"r"}' }), {});
  expect((await res.json()).status).toBe("Unknown");
});
