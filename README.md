# Tidiq

Tidy your wallet. Get back what's yours.

Built for the Long Tail hackathon (Consumer Apps track).

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and set `VITE_SOLANA_RPC_URL`
3. Copy `worker/.dev.vars.example` to `worker/.dev.vars` and set `COINGECKO_API_KEY`
4. `npm run worker` in one terminal, `npm run dev` in another

## How Solana is used
Connects a wallet, or takes a pasted address for a look-only preview, and reads its Token and Token-2022 accounts. For the connected wallet, empty accounts can be closed after a dry run and a review; the deposit returns to the owner.

## How CoinGecko API is used
A Cloudflare Worker calls the onchain multi-token endpoint for each token's name, price and total liquidity, which decide how tokens are grouped. Data by CoinGecko API.

## Quotes
Tokens that pass the CoinGecko check are quoted into USDC with Jupiter, through the same Worker.
