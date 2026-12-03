import { Keypair } from "@solana/web3.js";
import { expect, test, vi } from "vitest";
import type { TokenAccount } from "./classify";
import { closable, closeAccounts, closeInstruction } from "./close";

const owner = Keypair.generate().publicKey;
const acc = (over: Partial<TokenAccount> = {}): TokenAccount => ({
  address: Keypair.generate().publicKey.toBase58(), mint: "m", program: "token", rawAmount: "0",
  decimals: 6, uiAmount: "0", lamports: 2_000_000, frozen: false, ...over,
});
const connection = (simErrors: unknown[] = []) => ({
  getLatestBlockhash: async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 10 }),
  simulateTransaction: async () => ({ value: { err: simErrors.shift() ?? null } }),
  getSignatureStatuses: async () => ({ value: [{ err: null, confirmationStatus: "confirmed" }] }),
  getBlockHeight: async () => 1,
}) as never;

test("only offers empty accounts the owner may close", () => {
  const ok = acc();
  expect(closable([ok, acc({ rawAmount: "1" }), acc({ frozen: true }), acc({ closeAuthority: "other" })], owner.toBase58())).toEqual([ok]);
});

test("returns the deposit to the owner", () => {
  const ix = closeInstruction(acc(), owner);
  expect([...ix.data]).toEqual([9]);
  expect(ix.keys[1].pubkey.equals(owner)).toBe(true);
});

test("sends in batches and reports what closed", async () => {
  const send = vi.fn(async () => "sig");
  const r = await closeAccounts(connection(), owner, Array.from({ length: 13 }, () => acc()), send, 0);
  expect([send.mock.calls.length, r.closed.length, r.error]).toEqual([2, 13, ""]);
});

test("drops an account that fails the dry run", async () => {
  const r = await closeAccounts(connection(["bad", null, "bad"]), owner, [acc(), acc()], async () => "sig", 0);
  expect([r.closed.length, r.refused]).toEqual([1, 1]);
});

test("reports a rejected signature without claiming success", async () => {
  const r = await closeAccounts(connection(), owner, [acc()], async () => { throw new Error("User rejected"); }, 0);
  expect([r.closed.length, r.error]).toEqual([0, "User rejected"]);
});
