import { expect, test, vi } from "vitest";
import handler from "./api/index.js";

test("routes a rewritten Vercel request, body included", async () => {
  vi.stubEnv("SOLANA_RPC_URL", "https://rpc.example/key");
  const spy = vi.fn(async () => Response.json({ result: 1 }));
  vi.stubGlobal("fetch", spy);
  const res = await handler.fetch(new Request("http://x/api/index?route=rpc", { method: "POST", body: '{"method":"getBlockHeight"}' }));
  expect([res.status, spy.mock.calls[0][1].body]).toEqual([200, '{"method":"getBlockHeight"}']);
});
