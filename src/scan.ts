import { Connection, PublicKey } from "@solana/web3.js";
import type { TokenAccount } from "./classify";

const PROGRAMS = [
  ["token", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"],
  ["token-2022", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"],
] as const;

export async function scanWallet(connection: Connection, owner: PublicKey): Promise<TokenAccount[]> {
  const results = await Promise.all(
    PROGRAMS.map(async ([program, id]) => {
      const res = await connection.getParsedTokenAccountsByOwner(owner, { programId: new PublicKey(id) });
      return res.value.map(({ pubkey, account }): TokenAccount => {
        const info = account.data.parsed.info;
        return {
          address: pubkey.toBase58(),
          mint: info.mint,
          program,
          rawAmount: info.tokenAmount.amount,
          decimals: info.tokenAmount.decimals,
          uiAmount: info.tokenAmount.uiAmountString,
          lamports: account.lamports,
          frozen: info.state === "frozen",
          closeAuthority: info.closeAuthority,
        };
      });
    }),
  );
  return results.flat();
}
