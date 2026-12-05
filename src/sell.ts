import { Buffer } from "buffer";
import { PublicKey, VersionedTransaction, type Connection } from "@solana/web3.js";
import type { TokenAccount } from "./classify";

// Most tokens in one round. Every trade needs its own wallet approval.
export const SELL_ROUND = 10;
// A trade is skipped if it now pays less than this share of the price the owner was shown.
const MIN_SHARE_OF_QUOTE = 0.9;

export type SellItem = { account: TokenAccount; name: string; usd: number; detail?: string; image?: string | null };
export type SellResult = SellItem & {
  status: "sold" | "skipped" | "unconfirmed";
  received: number; // USDC
  note: string;
  signature?: string;
};

type Sign = (tx: VersionedTransaction) => Promise<VersionedTransaction>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function order(item: SellItem, owner: string, pause: typeof sleep) {
  const query = new URLSearchParams({ mint: item.account.mint, amount: item.account.rawAmount, taker: owner });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`/api/order?${query}`);
    if (res.status === 429 && attempt < 2) {
      await pause(5000);
      continue;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) throw new Error(body?.error ?? "Couldn't get a trade. Try again.");
    return body as { transaction: string; requestId: string; usd: number };
  }
}

// Sells one token at a time into USDC. Stops if the owner rejects, or if a result is unknown.
export async function sellTokens(
  connection: Connection,
  owner: PublicKey,
  items: SellItem[],
  sign: Sign,
  onStep: (index: number) => void = () => {},
  pause = sleep,
): Promise<SellResult[]> {
  const results: SellResult[] = [];
  const add = (item: SellItem, status: SellResult["status"], note: string, received = 0, signature?: string) =>
    results.push({ ...item, status, note, received, signature });

  for (const [i, item] of items.entries()) {
    onStep(i);
    if (i) await pause(1200);
    let signed: VersionedTransaction;
    let requestId: string;
    try {
      const trade = await order(item, owner.toBase58(), pause);
      if (trade.usd < item.usd * MIN_SHARE_OF_QUOTE) {
        add(item, "skipped", "The price dropped. Scan again to see the new one.");
        continue;
      }
      const tx = VersionedTransaction.deserialize(Buffer.from(trade.transaction, "base64"));
      const signers = tx.message.staticAccountKeys.slice(0, tx.message.header.numRequiredSignatures);
      if (!signers.some((k) => k.equals(owner))) {
        add(item, "skipped", "The trade wasn't made for this wallet.");
        continue;
      }
      if ((await connection.simulateTransaction(tx)).value.err) {
        add(item, "skipped", "The dry run failed. Check the wallet has a little SOL for fees.");
        continue;
      }
      requestId = trade.requestId;
      try {
        signed = await sign(tx);
      } catch {
        add(item, "skipped", "Not approved in your wallet. Nothing more was sent.");
        break;
      }
    } catch (e) {
      add(item, "skipped", e instanceof Error ? e.message : String(e));
      continue;
    }

    // From here the trade may reach Solana, so an unclear answer is never reported as "not sold".
    try {
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId, signedTransaction: Buffer.from(signed.serialize()).toString("base64") }),
      });
      const body = await res.json();
      if (body.status === "Success") add(item, "sold", "", body.usd, body.signature);
      else if (body.status === "Failed") add(item, "skipped", "The trade failed. The token is still yours.", 0, body.signature);
      else {
        add(item, "unconfirmed", "Check your wallet before trying again.", 0, body.signature);
        break;
      }
    } catch {
      add(item, "unconfirmed", "Check your wallet before trying again.");
      break;
    }
  }
  return results;
}
