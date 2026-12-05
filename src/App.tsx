import { useEffect, useState, type FormEvent } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { groupAccounts, type TokenAccount } from "./classify";
import { scanWallet } from "./scan";
import OpenInWallet from "./OpenInWallet";
import { fetchTokenInfo, isCopycat, type TokenInfo } from "./prices";
import { SOL_MINT, summarise } from "./summary";
import { quoteAll, type Quote } from "./quotes";
import Logo from "./Logo";
import Trays from "./Trays";
import { closable, closeAccounts, ROUND, type Receipt } from "./close";
import { Done, Review } from "./Closing";
import { SELL_ROUND, sellTokens, type SellItem, type SellResult } from "./sell";
import { SellReview, Sold } from "./Selling";

// A public address for visitors who don't have one to hand. Always opened read-only.
const EXAMPLE = "AH75Bn6QHSt5K2Ad4p1otns3JTwpSJWZTwiwKWNhmnKx";

const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

type Scan = { accounts: TokenAccount[]; info: Map<string, TokenInfo> };

export default function App() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, signTransaction } = useWallet();
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [selling, setSelling] = useState(false);
  const [sellStep, setSellStep] = useState(0);
  const [sales, setSales] = useState<SellResult[] | null>(null);
  const [typed, setTyped] = useState("");
  const [preview, setPreview] = useState<PublicKey | null>(null);
  const [formError, setFormError] = useState("");
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState("");
  const owner = preview ?? publicKey;
  const ownerId = owner?.toBase58();
  const isExample = preview?.toBase58() === EXAMPLE;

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
    setSelling(false);
    setSales(null);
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

  // Selling is offered once every quote is in. Jupiter only trades on mainnet.
  const sorted = scan ? summarise(scan.accounts, scan.info, quotes) : null;
  const toSell: SellItem[] =
    sorted && !sorted.pending.length && import.meta.env.MODE !== "devnet"
      ? sorted.sellable.map((r) => ({ account: r.account, name: (r.info?.symbol || short(r.account.mint)) + (isCopycat(r.info) ? " (copy)" : ""), usd: r.usd ?? 0, detail: r.detail, image: r.info?.image }))
      : [];

  async function confirmSell(chosen: SellItem[]) {
    if (!publicKey || !signTransaction || busy) return;
    setBusy(true);
    setSellStep(0);
    const results = await sellTokens(connection, publicKey, chosen, signTransaction, setSellStep);
    setBusy(false);
    setSelling(false);
    setSales(results);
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
        <div className="welcome">
          <section>
            <h1>Your wallet owes you.</h1>
            <p>On Solana, each token sits in its own account with a small deposit. Empty accounts can still be holding it, and some old tokens still sell. Check what's yours before you sign anything.</p>
            <WalletMultiButton>Check my wallet</WalletMultiButton>
            <OpenInWallet />
            <form onSubmit={look}>
              <label htmlFor="address">Or check any address. Nothing to connect.</label>
              <div className="field">
                <input id="address" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Wallet address" autoComplete="off" spellCheck={false} />
                <button disabled={!typed.trim()}>Check</button>
              </div>
              {formError && <p role="alert">{formError}</p>}
            </form>
            <button className="link example" onClick={() => { setFormError(""); setPreview(new PublicKey(EXAMPLE)); }}>Try an example wallet</button>
          </section>
          <div className="tray show" aria-hidden="true">
            {["#ffcf33", "#ff6b4a", "#7ad7f0", "#b8e986", "#d3b5ff", "#ffcf33", "#7ad7f0"].map((c, i) => <i key={i} style={{ background: c }} />)}
          </div>
        </div>
      )}

      {preview && (
        <p className="notice">
          {isExample ? "Example wallet" : "Checking"} {short(preview.toBase58())}, read only.{" "}
          <button className="link" onClick={() => setPreview(null)}>{isExample ? "Check your own" : "Check another"}</button>
        </p>
      )}

      {owner && !scan && !error && (
        <section className="scanning" aria-live="polite">
          <div className="drop" aria-hidden="true"><i /><i /><i /></div>
          <p>{step}</p>
          <p className="muted">Reading only. Nothing is signed.</p>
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
      {scan && sales && (
        <Sold results={sales} onDone={() => { setSales(null); setAttempt((n) => n + 1); }} />
      )}
      {scan && !receipt && !sales && reviewing && canSign && (
        <Review accounts={toClose.slice(0, ROUND)} total={toClose.length} busy={busy} onBack={() => setReviewing(false)} onConfirm={confirmClose} />
      )}
      {scan && selling && canSign && (
        <SellReview items={toSell.slice(0, SELL_ROUND)} more={Math.max(0, toSell.length - SELL_ROUND)} busy={busy} step={sellStep} onBack={() => setSelling(false)} onConfirm={confirmSell} />
      )}
      {scan && !receipt && !reviewing && !selling && !sales && (
        <Trays {...scan} quotes={quotes}>
          {canSign ? (
            <>
              {toClose.length > 0 && <button className="primary" onClick={() => setReviewing(true)}>Claim deposits</button>}
              {toSell.length > 0 && signTransaction && <button className="secondary" onClick={() => setSelling(true)}>Sell small tokens</button>}
            </>
          ) : (
            (toClose.length > 0 || toSell.length > 0) && <p className="muted">{isExample ? "This is an example. Check your own wallet to claim or sell." : "Is this yours? Connect it to claim or sell."}</p>
          )}
        </Trays>
      )}

      <footer>
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API</a>
      </footer>
    </main>
  );
}
