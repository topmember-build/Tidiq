import type { CSSProperties, ReactNode } from "react";
import type { TokenAccount } from "./classify";
import CountUp from "./CountUp";
import { overstated } from "./facts";
import TokenIcon from "./TokenIcon";
import { isCopycat, type TokenInfo } from "./prices";
import type { Quote } from "./quotes";
import { KEEP_ABOVE_USD, summarise, type Row } from "./summary";

const MAX_COINS = 18;
const MAX_RINGS = 220;
const COLOURS = ["#ffcf33", "#ff6b4a", "#7ad7f0", "#b8e986", "#d3b5ff"];
const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const name = (r: Row) => r.info?.symbol || short(r.account.mint);
export const usd = (n: number) =>
  n > 0 && n < 0.01 ? "under $0.01" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });

type Props = {
  accounts: TokenAccount[];
  info: Map<string, TokenInfo>;
  quotes: Map<string, Quote>;
  children: ReactNode;
};

export default function Trays({ accounts, info, quotes, children }: Props) {
  const s = summarise(accounts, info, quotes);
  const checking = s.pending.length > 0;
  const nothing = !checking && !s.sellable.length && !s.empty.length;
  const biggest = s.sellable[0]?.usd ?? 1;
  const total = s.totalUsd === null ? `${s.depositSol.toFixed(4)} SOL` : usd(s.totalUsd);

  return (
    <div className="board">
      <section className="summary" aria-live="polite">
        <p>{nothing ? "Your wallet" : checking ? "Adding it up" : "Sitting in your wallet"}</p>
        {nothing ? (
          <h1>Nothing to claim.</h1>
        ) : (
          <p className="amount" style={{ "--chars": total.length } as CSSProperties}>
            {s.totalUsd === null ? `${s.depositSol.toFixed(4)} SOL` : <CountUp value={s.totalUsd} format={usd} />}
          </p>
        )}
        <p className="soft">
          {checking
            ? `${s.toQuote.length - s.pending.length} of ${s.toQuote.length} tokens priced`
            : nothing
              ? "No empty accounts and nothing small that sells."
              : "Deposits plus live quotes, before fees."}
        </p>
        {children}
      </section>

      <Tray className="sell" title={`${s.sellable.length} tokens to sell`} rows={s.sellable}>
        {s.sellable.length ? (
          <div className="coins">
            {s.sellable.slice(0, MAX_COINS).map((r, i) => {
              const size = Math.round(60 + Math.sqrt((r.usd ?? 0) / biggest) * 62);
              const style = { "--d": `${size}px`, background: COLOURS[i % COLOURS.length] } as CSSProperties;
              return (
                <div key={r.account.address} className={isCopycat(r.info) ? "coin fake" : "coin"} style={style}>
                  {size >= 84 && <TokenIcon src={r.info?.image} />}
                  <b>{name(r)}</b>
                  <span>{usd(r.usd ?? 0)}</span>
                </div>
              );
            })}
            {s.sellable.length > MAX_COINS && <p className="more">and {s.sellable.length - MAX_COINS} smaller</p>}
          </div>
        ) : (
          <p>{checking ? "Coins land here as quotes come in." : "No small tokens with a buyer."}</p>
        )}
        {!checking && overstated(s.paperUsd, s.tokensUsd) && (
          <p className="gap">Prices alone say {usd(s.paperUsd)}. Selling now gets about {usd(s.tokensUsd)}.</p>
        )}
      </Tray>

      <Tray className="stuck" title={`${s.stuck.length} with no sale`} rows={s.stuck}>
        <Rings count={s.stuck.length} />
        {s.stuck.length > 0 && (
          <ul className="why">
            {reasons(s.stuck).map(([reason, count]) => (
              <li key={reason}>{count}: {reason.toLowerCase()}</li>
            ))}
          </ul>
        )}
      </Tray>

      <Tray className="empty" title={`${s.empty.length} empty accounts`}>
        {s.empty.length > 0 && <p>Holding {s.depositSol.toFixed(5)} SOL in deposits.</p>}
        <Rings count={s.empty.length} />
      </Tray>

      <Tray className="keep" title={`${s.keep.length} yours to keep`} rows={s.keep}>
        <p>Stablecoins and anything that sells for over {usd(KEEP_ABOVE_USD)}. Not counted.</p>
      </Tray>

      <Tray className="left" title={`${s.skipped.length} not touched`}>
        <p>Collectibles and frozen items stay where they are.</p>
      </Tray>
    </div>
  );
}

function Tray({ className, title, rows, children }: { className: string; title: string; rows?: Row[]; children: ReactNode }) {
  return (
    <section className={`tray ${className}`}>
      <h2>{title}</h2>
      {children}
      {rows && rows.length > 0 && (
        <details>
          <summary>See the list</summary>
          <ul className={rows.length > 7 ? "long" : undefined}>
            {rows.map((r) => (
              <li key={r.account.address}>
                <span title={name(r)}>
                  <span className="token"><TokenIcon src={r.info?.image} />{name(r)}</span>
                  {isCopycat(r.info) && <small>not the real one</small>}
                  {r.detail && <span className="detail">{r.detail}</span>}
                </span>
                <span>{r.usd === null ? r.note : usd(r.usd)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

// The most common reasons nothing here can be sold, most frequent first.
function reasons(rows: Row[]) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.note, (counts.get(r.note) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
}

// One ring per account, so the clutter is visible. Very large wallets are summarised.
function Rings({ count }: { count: number }) {
  return (
    <div className="rings" aria-hidden="true">
      {Array.from({ length: Math.min(count, MAX_RINGS) }, (_, i) => <i key={i} />)}
      {count > MAX_RINGS && <span>+{count - MAX_RINGS}</span>}
    </div>
  );
}
