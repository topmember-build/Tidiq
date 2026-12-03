import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { groupAccounts, type TokenAccount } from "./classify";
import { scanWallet } from "./scan";
import { fetchTokenInfo, isCopycat, type TokenInfo } from "./prices";
import { KEEP_ABOVE_USD, SOL_MINT, summarise } from "./summary";
import { quoteAll, type Quote } from "./quotes";
import Logo from "./Logo";
import CountUp from "./CountUp";
import { closable, closeAccounts, ROUND, type Receipt } from "./close";
import { Done, Review } from "./Closing";

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const usd = (n: number) =>
  n > 0 && n < 0.01 ? "under $0.01" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Scan = { accounts: TokenAccount[]; info: Map<string, TokenInfo> };

export default function App() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [typed, setTyped] = useState("");
  const [preview, setPreview] = useState<PublicKey | null>(null);
  const [formError, setFormError] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState("");
  const owner = preview ?? publicKey;
  const ownerId = owner?.toBase58();

  useEffect(() => {
    let stale = false;
    setScan(null);
    setError("");
    if (!ownerId) return;
    (async () => {
      setStep("Looking through the wallet…");
      const accounts = await scanWallet(connection, new PublicKey(ownerId));
      if (stale) return;
      setStep("Checking what things are worth…");
      const mints = groupAccounts(accounts).tokens.map((a) => a.mint);
      const info = await fetchTokenInfo(accounts.length ? [SOL_MINT, ...mints] : []);
      if (!stale) setScan({ accounts, info });
    })().catch((e) => !stale && setError(message(e)));
    return () => { stale = true; };
  }, [connection, ownerId, attempt]);

  useEffect(() => {
    setReviewing(false);
    setReceipt(null);
  }, [ownerId]);

  const [quotes, setQuotes] = useState(new Map<string, Quote>());
  useEffect(() => {
    let stopped = false;
    setQuotes(new Map());
    if (!scan) return;
    quoteAll(
      summarise(scan.accounts, scan.info, new Map()).toQuote,
      (address, quote) => !stopped && setQuotes((old) => new Map(old).set(address, quote)),
      () => stopped,
    );
    return () => { stopped = true; };
  }, [scan]);

  // Closing is only offered for the connected wallet, never in look-only mode.
  const canSign = !preview && publicKey !== null;
  const toClose = scan && ownerId ? closable(scan.accounts, ownerId) : [];

  async function confirmClose(chosen: TokenAccount[]) {
    if (!publicKey || busy) return;
    setBusy(true);
    const result = await closeAccounts(connection, publicKey, chosen, sendTransaction);
    setBusy(false);
    setReviewing(false);
    setReceipt(result);
  }

  function look(e: FormEvent) {
    e.preventDefault();
    try {
      setPreview(new PublicKey(typed.trim()));
      setFormError("");
    } catch {
      setFormError("That isn't a Solana wallet address. Copy it from your wallet and paste it again.");
    }
  }

  return (
    <main>
      <header>
        <span className="brand"><Logo />Tidiq</span>
        {owner && <WalletMultiButton />}
      </header>

      {!owner && (
        <section className="welcome">
          <div className="tidy" aria-hidden="true">
            {Array.from({ length: 6 }, (_, i) => <span key={i} />)}
          </div>
          <h1>Tidy your wallet. Get back what's yours.</h1>
          <p>Old tokens and empty accounts pile up. Tidiq shows which ones may be worth something.</p>
          <WalletMultiButton>Connect wallet</WalletMultiButton>
          <form onSubmit={look}>
            <label htmlFor="address">Or look at any wallet without connecting</label>
            <div className="field">
              <input id="address" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Paste a wallet address" autoComplete="off" spellCheck={false} />
              <button disabled={!typed.trim()}>Look</button>
            </div>
            {formError && <p role="alert">{formError}</p>}
          </form>
        </section>
      )}

      {preview && (
        <p className="notice">
          Viewing {short(preview.toBase58())}. Look only.{" "}
          <button className="link" onClick={() => setPreview(null)}>Stop viewing</button>
        </p>
      )}

      {owner && !scan && !error && (
        <section className="scanning" aria-live="polite">
          <div className="spinner"><Logo size={72} /></div>
          <div className="sweep" />
          <p>{step}</p>
          <p className="muted">Nothing moves without your approval.</p>
        </section>
      )}

      {error && (
        <section className="scanning" role="alert">
          <p>The scan didn't finish: {error}</p>
          <button className="link" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </section>
      )}

      {scan && receipt && (
        <Done receipt={receipt} onDone={() => { setReceipt(null); setAttempt((n) => n + 1); }} />
      )}
      {scan && !receipt && reviewing && canSign && (
        <Review accounts={toClose.slice(0, ROUND)} total={toClose.length} busy={busy} onBack={() => setReviewing(false)} onConfirm={confirmClose} />
      )}
      {scan && !receipt && !reviewing && (
        <Result {...scan} quotes={quotes}>
          {toClose.length > 0 &&
            (canSign ? (
              <button className="primary" onClick={() => setReviewing(true)}>Review empty accounts</button>
            ) : (
              <p className="muted">Connect this wallet to close its empty accounts.</p>
            ))}
        </Result>
      )}

      <footer>
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API</a>
      </footer>
    </main>
  );
}

function Result({ accounts, info, quotes, children }: Scan & { quotes: Map<string, Quote>; children: ReactNode }) {
  const s = summarise(accounts, info, quotes);
  const checking = s.pending.length > 0;
  const nothing = !checking && !s.sellable.length && !s.empty.length;
  const shelves = [
    { key: "sell", title: "Small tokens you could sell", count: s.sellable.length },
    { key: "empty", title: "Empty accounts", count: s.empty.length },
    { key: "keep", title: "Worth keeping", count: s.keep.length },
    { key: "stuck", title: "Can't sell right now", count: s.stuck.length },
    { key: "left", title: "Left alone", count: s.skipped.length },
  ];

  return (
    <>
      <section className={nothing ? "total quiet" : "total"}>
        {nothing ? (
          <>
            <h1>Nothing small to clean up.</h1>
            <p className="muted">Nothing to get back right now. To try another wallet, disconnect or stop viewing, then paste its address.</p>
          </>
        ) : (
          <>
            <h1>{checking ? "So far you could get back" : "You could get back about"}</h1>
            <p className="amount">
              {s.totalUsd === null ? `${s.depositSol.toFixed(4)} SOL` : <CountUp value={s.totalUsd} format={usd} />}
            </p>
            <p className="muted">{checking
                ? `Getting real quotes: ${s.toQuote.length - s.pending.length} of ${s.toQuote.length} checked.`
                : "Token amounts are Jupiter quotes and can change. Selling isn't switched on yet."}</p>
          </>
        )}
      </section>

      {children}

      {accounts.length > 0 && (
        <div className="bar" role="img" aria-label={shelves.map((x) => `${x.title}: ${x.count}`).join(", ")}>
          {shelves.filter((x) => x.count).map((x) => <span key={x.key} className={x.key} style={{ flexGrow: x.count }} />)}
        </div>
      )}

      {shelves.filter((x) => x.count).map((x) => (
        <details key={x.key} style={{ animationDelay: `${shelves.indexOf(x) * 90}ms` }} className="shelf" open={x.key === "sell"}>
          <summary>
            <span className={`dot ${x.key}`} />
            {x.title}
            <span className="count">{x.count}</span>
          </summary>
          {x.key === "keep" && <p>Stablecoins, and anything that sells for over {usd(KEEP_ABOVE_USD)}. Not counted above.</p>}
          {(x.key === "sell" || x.key === "keep" || x.key === "stuck") && (
            <ul>
              {(x.key === "sell" ? s.sellable : x.key === "keep" ? s.keep : s.stuck).map((r) => (
                <li key={r.account.address}>
                  <span>
                    {r.info?.symbol || short(r.account.mint)}
                    {isCopycat(r.info) && <small> not the real one</small>}
                  </span>
                  <span>{r.usd === null ? r.note : usd(r.usd)}</span>
                </li>
              ))}
            </ul>
          )}
          {x.key === "empty" && (
            <p>{plural(x.count, "account")} holding nothing. Closing may return up to {s.depositSol.toFixed(5)} SOL in deposits.</p>
          )}
          {x.key === "left" && <p>Frozen items and likely collectibles. Tidiq won't touch them.</p>}
        </details>
      ))}
    </>
  );
}
