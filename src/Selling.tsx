import { useEffect, useState } from "react";
import { checkAll, describe, type Check } from "./safety";
import TokenIcon from "./TokenIcon";
import type { SellItem, SellResult } from "./sell";
import { usd } from "./Trays";

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const total = (items: { usd: number }[]) => items.reduce((sum, i) => sum + i.usd, 0);

export function SellReview({ items, more, busy, step, onBack, onConfirm }: {
  items: SellItem[];
  more: number;
  busy: boolean;
  step: number;
  onBack: () => void;
  onConfirm: (chosen: SellItem[]) => void;
}) {
  // Nothing is ticked to begin with: a trade can't be undone, so the owner picks each one.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const chosen = items.filter((i) => picked.has(i.account.address));
  const count = `${chosen.length} token${chosen.length === 1 ? "" : "s"}`;

  const [checks, setChecks] = useState(new Map<string, Check>());
  const mints = items.map((i) => i.account.mint).join(",");
  useEffect(() => {
    let stopped = false;
    checkAll(mints.split(","), (mint, check) => !stopped && setChecks((old) => new Map(old).set(mint, check)), () => stopped);
    return () => { stopped = true; };
  }, [mints]);

  const toggle = (address: string) =>
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(address)) next.add(address);
      return next;
    });

  return (
    <div className="receipt">
      <section className="total">
        <h1>{chosen.length ? "You'd get about" : "Pick what to sell"}</h1>
        {chosen.length > 0 && <p className="amount small">{usd(total(chosen))}</p>}
        <p className="muted">Paid in USDC. Each token is a separate trade that you approve, and trades can't be undone.</p>
      </section>
      <p>Your whole balance of each ticked token will be sold.</p>
      <button className="link" disabled={busy} onClick={() => setPicked(new Set(chosen.length === items.length ? [] : items.map((i) => i.account.address)))}>
        {chosen.length === items.length ? "Untick all" : "Tick all"}
      </button>
      {more > 0 && <p className="muted">{more} more can be sold after this round.</p>}
      <ul className={items.length > 7 ? "picks long" : "picks"}>
        {items.map((i) => (
          <li key={i.account.address}>
            <label>
              <input type="checkbox" checked={picked.has(i.account.address)} disabled={busy} onChange={() => toggle(i.account.address)} />
              <span title={i.account.mint}><TokenIcon src={i.image} />{i.name}</span>
              <span>{usd(i.usd)}</span>
            </label>
            <div className="facts">
              {i.detail && <p>{i.detail}</p>}
              <Findings check={checks.get(i.account.mint)} />
            </div>
          </li>
        ))}
      </ul>
      <p className="muted source">Token facts and warnings come from the CoinGecko API. They can be incomplete, and no warning doesn't mean safe.</p>
      <button className="primary" disabled={busy || !chosen.length} onClick={() => onConfirm(chosen)}>
        {busy ? `Selling ${step + 1} of ${chosen.length}. Check your wallet.` : chosen.length ? `Sell ${count}` : "Tick a token to sell"}
      </button>
      <button className="link" disabled={busy} onClick={onBack}>Go back</button>
    </div>
  );
}

function Findings({ check }: { check: Check | undefined }) {
  if (!check) return <p>Checking safety data…</p>;
  if (check === "error") return <p>Couldn't check safety data.</p>;
  const { warnings, note } = describe(check);
  return (
    <>
      {warnings.map((w) => <p key={w} className="warn">{w}</p>)}
      {note && <p>{note}</p>}
    </>
  );
}

export function Sold({ results, onDone }: { results: SellResult[]; onDone: () => void }) {
  const sold = results.filter((r) => r.status === "sold");
  const unconfirmed = results.some((r) => r.status === "unconfirmed");
  return (
    <div className="receipt">
      <section className="total">
        {sold.length ? (
          <>
            <h1>Sold for</h1>
            <p className="amount small">{usd(sold.reduce((sum, r) => sum + r.received, 0))}</p>
            <p className="muted">In USDC, {sold.length} token{sold.length === 1 ? "" : "s"}. Scan again to claim any deposits this freed.</p>
          </>
        ) : (
          <h1>{unconfirmed ? "Sent, but not confirmed yet." : "Nothing was sold."}</h1>
        )}
      </section>
      <ul className="outcomes">
        {results.map((r) => (
          <li key={r.account.address}>
            <strong>{r.name}</strong>
            <span>{r.status === "sold" ? usd(r.received) : r.status === "unconfirmed" ? "Unconfirmed" : "Not sold"}</span>
            {r.note && <small>{r.note}</small>}
            {r.signature && <a href={`https://solscan.io/tx/${r.signature}`} target="_blank" rel="noreferrer">Receipt {short(r.signature)}</a>}
          </li>
        ))}
      </ul>
      {sold.length > 0 && <p className="stamp">Sold</p>}
      <button className="primary" onClick={onDone}>Scan again</button>
    </div>
  );
}
