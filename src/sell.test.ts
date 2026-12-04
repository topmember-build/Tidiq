import { Buffer } from "buffer";
import { Keypair, SystemProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { afterEach, expect, test, vi } from "vitest";
import { sellTokens, type SellItem } from "./sell";

const owner = Keypair.generate();
const trade = (signer = owner.publicKey) =>
  Buffer.from(new VersionedTransaction(new TransactionMessage({
    payerKey: signer, recentBlockhash: Keypair.generate().publicKey.toBase58(),
    instructions: [SystemProgram.transfer({ fromPubkey: signer, toPubkey: signer, lamports: 1 })],
  }).compileToV0Message()).serialize()).toString("base64");

const item = (usd = 1): SellItem => ({
  name: "OLD", usd,
  account: { address: Keypair.generate().publicKey.toBase58(), mint: "m", program: "token", rawAmount: "5", decimals: 6, uiAmount: "1", lamports: 1, frozen: false },
});
const connection = (err: unknown = null) => ({ simulateTransaction: async () => ({ value: { err } }) }) as never;
const server = (order: object, done: object = { status: "Success", signature: "sig", usd: 0.99 }) => {
  const spy = vi.fn(async (url: string) => Response.json(url.startsWith("/api/order") ? { transaction: trade(), requestId: "r", usd: 1, ...order } : done));
  vi.stubGlobal("fetch", spy);
  return () => spy.mock.calls.filter(([url]) => url === "/api/execute").length;
};
const sign = vi.fn(async (tx: VersionedTransaction) => { tx.sign([owner]); return tx; });
const sell = (items: SellItem[], signer = sign, c = connection()) =>
  sellTokens(c, owner.publicKey, items, signer, () => {}, async () => {});

afterEach(() => { vi.unstubAllGlobals(); sign.mockClear(); });

test("sells each ticked token and reports what arrived", async () => {
  const sent = server({});
  const r = await sell([item(), item()]);
  expect([r.map((x) => x.status), r[0].received, sent()]).toEqual([["sold", "sold"], 0.99, 2]);
});

test("never asks for a signature if the price fell, the signer is wrong or the dry run fails", async () => {
  server({ usd: 0.5 });
  expect((await sell([item()]))[0].status).toBe("skipped");
  server({ transaction: trade(Keypair.generate().publicKey) });
  expect((await sell([item()]))[0].status).toBe("skipped");
  server({});
  expect((await sell([item()], sign, connection("bad")))[0].status).toBe("skipped");
  expect(sign).not.toHaveBeenCalled();
});

test("stops when the owner rejects", async () => {
  const sent = server({});
  const r = await sell([item(), item()], vi.fn(async () => { throw new Error("rejected"); }));
  expect([r.length, r[0].status, sent()]).toEqual([1, "skipped", 0]);
});

test("stops and says unconfirmed when the result is unclear", async () => {
  const sent = server({}, { status: "Unknown" });
  const r = await sell([item(), item()]);
  expect([r.length, r[0].status, sent()]).toEqual([1, "unconfirmed", 1]);
});
