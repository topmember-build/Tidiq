import { useState } from "react";
import type { TokenAccount } from "./classify";
import { BATCH, FEE_PER_TX_SOL, type Receipt } from "./close";

// Receipt links have to name the network when testing on devnet.
const CLUSTER = import.meta.env.MODE === "devnet" ? "?cluster=devnet" : "";
const sol = (accounts: TokenAccount[]) => accounts.reduce((sum, a) => sum + a.lamports, 0) / 1e9;
const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

export function Review({ accounts, total, busy, onBack, onConfirm }: {
  accounts: TokenAccount[];
  total: number;
  busy: boolean;
  onBack: () => void;
  onConfirm: (chosen: TokenAccount[]) => void;
}) {
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const chosen = accounts.filter((a) => !skip.has(a.address));
  const approvals = Math.ceil(chosen.length / BATCH);

  const toggle = (address: string) =>
    setSkip((old) => {
      const next = new Set(old);
      if (!next.delete(address)) next.add(address);
      return next;
    });

  return (
    <div className="receipt">
      <section className="total">
        <h1>You'll receive</h1>
        <p className="amount small">{sol(chosen).toFixed(5)} SOL</p>
        <p className="muted">
          Network fee about {(approvals * FEE_PER_TX_SOL).toFixed(6)} SOL. Your wallet may add a little for priority.
          You'll be asked to approve {approvals === 1 ? "once" : `${approvals} times`}.
        </p>
      </section>
      <p>These accounts hold nothing. Closing them returns their deposit to your wallet.</p>
      {total > accounts.length && (
        <p className="muted">Showing {accounts.length} of {total}. Scan again afterwards for the next round.</p>
      )}
      <ul className={accounts.length > 7 ? "picks long" : "picks"}>
        {accounts.map((a) => (
          <li key={a.address}>
            <label>
              <input type="checkbox" checked={!skip.has(a.address)} disabled={busy} onChange={() => toggle(a.address)} />
              <span><i>Token </i>{short(a.mint)}</span>
              <span>{(a.lamports / 1e9).toFixed(5)} SOL</span>
            </label>
          </li>
        ))}
      </ul>
      <button className="primary" disabled={busy || !chosen.length} onClick={() => onConfirm(chosen)}>
        {busy ? "Waiting for your wallet and Solana…" : `Close ${chosen.length} account${chosen.length === 1 ? "" : "s"}`}
      </button>
      <button className="link" disabled={busy} onClick={onBack}>Go back</button>
    </div>
  );
}

export function Done({ receipt, onDone }: { receipt: Receipt; onDone: () => void }) {
  const { closed, signatures, unconfirmed, refused, error } = receipt;
  const link = (sig: string, label: string) => (
    <li key={sig}><a href={`https://solscan.io/tx/${sig}${CLUSTER}`} target="_blank" rel="noreferrer">{label} {short(sig)}</a></li>
  );

  return (
    <div className="receipt">
      <section className="total">
        {closed.length ? (
          <>
            <h1>Paid back to you</h1>
            <p className="amount small">{sol(closed).toFixed(5)} SOL</p>
            <p className="muted">{closed.length} account{closed.length === 1 ? "" : "s"} closed, before the network fee.</p>
          </>
        ) : (
          <h1>{unconfirmed.length ? "Sent, but not confirmed yet." : "Nothing was closed."}</h1>
        )}
      </section>
      {error && <p role="alert">{error}</p>}
      {refused > 0 && <p>{refused} account{refused === 1 ? "" : "s"} couldn't be closed and stayed as before.</p>}
      {unconfirmed.length > 0 && <p>Check the unconfirmed transaction before trying again.</p>}
      <ul>
        {signatures.map((s) => link(s, "Receipt"))}
        {unconfirmed.map((s) => link(s, "Unconfirmed"))}
      </ul>
      {closed.length > 0 && <p className="stamp">Claimed</p>}
      <button className="primary" onClick={onDone}>Scan again</button>
    </div>
  );
}
