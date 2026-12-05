# Tidiq

**Your wallet owes you.** Tidiq scans a Solana wallet, sorts what's in it, and helps you get back the deposits held by empty token accounts and sell small leftover tokens.

On Solana, each token sits in its own account with a small deposit. Empty accounts can still be holding it, and some old tokens still sell. Tidiq shows which is which before you sign anything.

**Live app:** https://try-tidiq.vercel.app

**Demo video:** https://youtu.be/egcRq_FrXvI (app screens use illustrative data)

Built for the [Long Tail hackathon](https://superteam.fun/earn/hackathon/long-tail) (Consumer Apps track).

![Tidiq home page](docs/home.png)

![A scanned wallet sorted into compartments (sample data)](docs/results.png)

![Choosing what to sell, with token facts and warnings (sample data)](docs/sell.png)

*The wallet screenshots use sample data.*

## What it does

- **Check any wallet.** Connect your own, paste an address for a read-only look, or try the example wallet.
- **See it sorted.** Every token account lands in one group:

| Group | Meaning |
|---|---|
| Tokens to sell | Has a buyer, and a quote of $0.10 to $20 |
| No sale | No price, very little liquidity, no quote, or worth under $0.10 |
| Empty accounts | Holds no tokens, but still holds a deposit |
| Yours to keep | SOL, USDC, USDT, or anything quoted above $20 |
| Not touched | Frozen accounts and likely collectibles |

- **Claim deposits.** Review the empty accounts, untick any you want to keep, approve in your wallet and get a receipt.
- **Sell small tokens.** Tick the ones you want, approve each trade, and receive USDC through [Jupiter](https://developers.jup.ag).
- **Understand each token.** Logos, recent trading and plain reasons, with warnings before you sell.
- **Spot copycats.** Tokens named USDC or USDT with a different mint address are flagged.

- **Works on phones.** Open it inside Phantom or Solflare to connect.

## Safety

- Scanning is read-only. Look-only mode cannot request a signature.
- No token is ticked for sale in advance. A trade is skipped if it now pays under 90% of the price shown.
- A trade with an unclear result is reported as unconfirmed, and no further trades are sent.
- Tidiq adds no fee of its own to trades.
- Closing is offered only for the connected wallet, and only for empty accounts it has authority to close.
- Each transaction is simulated before you are asked to sign.
- The returned deposit always goes to the wallet owner.
- Accounts are closed up to 12 per transaction and 48 per round.
- API keys and the RPC address stay on the server and are never sent to the browser.
- The server forwards only the Solana calls the app makes.

## How CoinGecko API is used

CoinGecko data decides which group a token lands in, and helps you decide what to do with it.

**Tokens in the wallet:** `/api/v3/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools`, up to 50 tokens per request.

| Data | What you see |
|---|---|
| Name, symbol, logo | Tokens you can recognise |
| Price and total liquidity | No price, or under $1,000 of liquidity, sets a token aside as unsellable |
| 24-hour volume, last trade | "$40 traded in 24h", or "No trades in 12 days" |
| Sellers and price change in the top pool | "3 sellers", or "price down 34%" |
| Price beside the sale quote | "Price says $12, a sale pays less" |
| SOL price | The dollar value of your deposits |

**Before selling:** `/api/v3/onchain/networks/solana/tokens/{address}/info`, one request for each token on the sell screen (up to 10).

Tidiq reports a flagged honeypot, an active freeze or mint authority, a developer holding 10% or more, and top 10 holders with 70% or more. Anything CoinGecko doesn't know is shown as unknown. No token is ever called safe.

Data by [CoinGecko API](https://www.coingecko.com/en/api).

Price multiplied by balance can badly overstate what a token is worth, so the amounts counted for tokens come from [Jupiter](https://developers.jup.ag) quotes into USDC.

## How Solana is used

- Wallet connection through the Solana wallet adapter (Wallet Standard)
- Reads accounts from both the Token and Token-2022 programs
- Signs Jupiter's versioned swap transactions with the connected wallet, after a dry run
- Builds `CloseAccount` instructions, simulates them, sends them through the connected wallet and confirms them on mainnet

No custom on-chain program is deployed.

## Architecture

```
Browser (React + Vite)
 └── Server function (Vercel, or a Cloudflare Worker)
      ├── /api/rpc ......... Solana RPC: scan, simulate, send, confirm
      ├── /api/tokens ...... CoinGecko API: token and pool data
      ├── /api/safety ...... CoinGecko API: token risk data
      ├── /api/quote ....... Jupiter quote
      └── /api/order, /api/execute ... Jupiter swap
```

## Run it locally

**You need:** Node.js 22.12 or newer, a Solana mainnet RPC URL, a CoinGecko API key and a Solana wallet. A Jupiter API key is optional and makes quotes faster.

1. Install packages: `npm install`
2. Copy `worker/.dev.vars.example` to `worker/.dev.vars`
3. Set `SOLANA_RPC_URL` and `COINGECKO_API_KEY` in it (and optionally `JUPITER_API_KEY`)
4. Start the Worker: `npm run worker`
5. In a second terminal, start the app: `npm run dev`
6. Open the address Vite prints, usually `http://localhost:5173`

On Windows Command Prompt, use `copy worker\.dev.vars.example worker\.dev.vars`.

> Keys stay inside the Worker and are never built into the page. Never commit `worker/.dev.vars`.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Type-checks and builds for production |

## Test closing on devnet

Devnet is Solana's free test network. This gives your wallet 15 empty accounts to close, with no real money involved.

1. `npm run devnet:setup -- YOUR_WALLET_ADDRESS` and follow the faucet instructions it prints.
2. `npm run worker` in one window and `npm run dev:devnet` in another.
3. Switch your wallet to devnet, connect, and choose "Claim deposits".

## Deploy

**Vercel**

1. Import the GitHub repository at vercel.com. The Vite settings are detected automatically.
2. Add `SOLANA_RPC_URL`, `COINGECKO_API_KEY` and optionally `JUPITER_API_KEY` as environment variables.
3. Deploy.
4. In the project's Firewall settings, add a rate limit rule for paths starting with `/api/`.

**Cloudflare**

1. `npx wrangler login`
2. `npm run deploy`
3. `npm run secrets` uploads the values in `worker/.dev.vars`

The server refuses unlisted Solana calls and requests from other websites' pages. Rate limits reduce abuse but do not stop it, so watch your provider's usage.

## Project layout

| Path | Contents |
|---|---|
| `src/scan.ts`, `src/classify.ts` | Reading and grouping token accounts |
| `src/prices.ts`, `src/quotes.ts`, `src/summary.ts` | CoinGecko data, Jupiter quotes and totals |
| `src/facts.ts`, `src/safety.ts` | Plain-language token facts and warnings |
| `src/sell.ts`, `src/Selling.tsx` | Selling tokens, review and results |
| `src/close.ts`, `src/Closing.tsx` | Closing accounts, review and receipt |
| `src/Trays.tsx` | The sorted wallet view |
| `worker/` | Server code that holds the API keys |
| `api/`, `vercel.json` | Runs that code on Vercel |
| `scripts/` | Creates test accounts on devnet |

## Testing

`npm test` runs 32 automated tests. They cover grouping and valuing tokens, token facts and warnings, closing accounts, selling and its safety stops, and the server's checks.

| Flow | How it has been tested |
|---|---|
| Connecting a wallet and viewing its tokens | By hand, in the app |
| Closing empty accounts | Automated tests, and by hand on devnet |
| Selling small tokens | Automated tests, and confirmed with a real trade on mainnet |
| Token facts and safety warnings | Automated tests and stand-in data |

## Limitations

- Safety warnings reflect what CoinGecko reports. Data can be missing or wrong, and holder figures are in beta.
- Selling works on mainnet only, 10 tokens per round, and needs a little SOL for fees.
- Quotes change, and are shown before fees.
- Large wallets take a while, as quotes are fetched one at a time to respect rate limits.
- Some Token-2022 accounts cannot be closed. These fail the simulation and are skipped.

## License

[MIT](LICENSE)
