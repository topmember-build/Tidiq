import { Buffer } from "buffer";
import { Connection, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import type { TokenAccount } from "./classify";

const PROGRAM_ID = {
  token: new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
  "token-2022": new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"),
};
export const BATCH = 12;
// Most accounts offered at once, so nobody faces dozens of wallet approvals.
export const ROUND = 48;
export const FEE_PER_TX_SOL = 0.000005;

export function closable(accounts: TokenAccount[], owner: string) {
  return accounts.filter((a) => a.rawAmount === "0" && !a.frozen && (!a.closeAuthority || a.closeAuthority === owner));
}

// CloseAccount (instruction 9). The deposit always goes back to the owner.
export function closeInstruction(account: TokenAccount, owner: PublicKey) {
  return new TransactionInstruction({
    programId: PROGRAM_ID[account.program],
    keys: [
      { pubkey: new PublicKey(account.address), isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
    ],
    data: Buffer.from([9]),
  });
}

export type Receipt = {
  closed: TokenAccount[];
  signatures: string[];
  unconfirmed: string[];
  refused: number;
  error: string;
};

type Send = (tx: Transaction, connection: Connection) => Promise<string>;

async function build(connection: Connection, owner: PublicKey, accounts: TokenAccount[]) {
  const latest = await connection.getLatestBlockhash();
  const tx = new Transaction({ feePayer: owner, ...latest }).add(...accounts.map((a) => closeInstruction(a, owner)));
  return { tx, latest };
}

async function simulate(connection: Connection, owner: PublicKey, accounts: TokenAccount[]) {
  const { tx } = await build(connection, owner, accounts);
  return (await connection.simulateTransaction(tx)).value.err;
}

// Polls over HTTP, so it works with RPC providers or networks that block websockets.
async function confirm(connection: Connection, signature: string, lastValidBlockHeight: number, wait: number) {
  for (;;) {
    const status = (await connection.getSignatureStatuses([signature])).value[0];
    if (status?.err) return "failed";
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return "ok";
    if ((await connection.getBlockHeight()) > lastValidBlockHeight) return "unknown";
    await new Promise((r) => setTimeout(r, wait));
  }
}

export async function closeAccounts(
  connection: Connection,
  owner: PublicKey,
  accounts: TokenAccount[],
  send: Send,
  wait = 1500,
): Promise<Receipt> {
  const receipt: Receipt = { closed: [], signatures: [], unconfirmed: [], refused: 0, error: "" };
  try {
    for (let i = 0; i < accounts.length; i += BATCH) {
      let batch = accounts.slice(i, i + BATCH);
      // Dry run first. If the batch fails, test one by one and drop the accounts that can't close.
      const batchError = await simulate(connection, owner, batch);
      if (batchError) {
        const good: TokenAccount[] = [];
        for (const a of batch) if (!(await simulate(connection, owner, [a]))) good.push(a);
        receipt.refused += batch.length - good.length;
        if (!good.length) {
          receipt.error = `The dry run failed (${JSON.stringify(batchError)}). Check the wallet has a little SOL for the fee.`;
          continue;
        }
        batch = good;
      }
      const { tx, latest } = await build(connection, owner, batch);
      const signature = await send(tx, connection);
      let outcome = "unknown";
      try {
        outcome = await confirm(connection, signature, latest.lastValidBlockHeight, wait);
      } catch {
        // Sent, but the status check failed. Report it as unconfirmed, never as closed.
      }
      if (outcome === "ok") {
        receipt.closed.push(...batch);
        receipt.signatures.push(signature);
      } else if (outcome === "unknown") {
        receipt.unconfirmed.push(signature);
      } else {
        receipt.error = "A transaction failed on Solana. Nothing in it was closed.";
      }
    }
  } catch (e) {
    receipt.error = e instanceof Error ? e.message : String(e);
  }
  return receipt;
}
