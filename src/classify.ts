export type TokenAccount = {
  address: string;
  mint: string;
  program: "token" | "token-2022";
  rawAmount: string;
  decimals: number;
  uiAmount: string;
  lamports: number;
  frozen: boolean;
  closeAuthority?: string;
};

export function groupAccounts(accounts: TokenAccount[]) {
  const empty: TokenAccount[] = [];
  const tokens: TokenAccount[] = [];
  const skipped: TokenAccount[] = []; // frozen accounts and likely NFTs

  for (const a of accounts) {
    if (a.frozen) skipped.push(a);
    else if (a.rawAmount === "0") empty.push(a);
    else if (a.decimals === 0) skipped.push(a);
    else tokens.push(a);
  }
  return { empty, tokens, skipped };
}
