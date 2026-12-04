const API = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/multi/";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

// What a token amount would sell for in USDC, according to Jupiter. Quote only: no wallet is sent.
async function quote(url, env) {
  const mint = url.searchParams.get("mint") ?? "";
  const amount = url.searchParams.get("amount") ?? "";
  if (!MINT.test(mint) || !/^[1-9]\d{0,19}$/.test(amount)) return Response.json({ error: "Bad request." }, { status: 400 });

  const query = new URLSearchParams({ inputMint: mint, outputMint: USDC, amount });
  const headers = env.JUPITER_API_KEY ? { "x-api-key": env.JUPITER_API_KEY } : {};
  const keyed = Boolean(env.JUPITER_API_KEY);
  const res = await fetch(`https://api.jup.ag/swap/v2/order?${query}`, { headers }).catch(() => null);
  if (!res) return Response.json({ keyed }, { status: 502 });
  if (res.status === 429) return Response.json({ keyed }, { status: 429 });
  if (!res.ok && res.status !== 400 && res.status !== 404) return Response.json({ keyed }, { status: 502 });

  const body = await res.json().catch(() => ({}));
  const out = Number(body.outAmount);
  return Response.json({ keyed, usd: res.ok && out > 0 ? out / 1e6 : null });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/quote") return quote(url, env);
    if (request.method !== "GET" || url.pathname !== "/api/tokens") return new Response("Not found", { status: 404 });

    const mints = (url.searchParams.get("mints") ?? "").split(",");
    if (mints.length > 50 || !mints.every((m) => MINT.test(m))) {
      return Response.json({ error: "Send 1 to 50 valid token addresses." }, { status: 400 });
    }
    if (!env.COINGECKO_API_KEY) return Response.json({ error: "CoinGecko key is not set." }, { status: 500 });

    const res = await fetch(API + mints.join(","), { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY } }).catch(() => null);
    if (!res) return Response.json({ error: "Couldn't reach CoinGecko. Check your connection and try again." }, { status: 502 });
    if (!res.ok) return Response.json({ error: `CoinGecko returned ${res.status}.` }, { status: 502 });

    const body = await res.json();
    const tokens = (body.data ?? []).map(({ attributes: a }) => ({
      mint: a.address,
      name: a.name,
      symbol: a.symbol,
      priceUsd: num(a.price_usd),
      liquidityUsd: num(a.total_reserve_in_usd),
    }));
    return Response.json({ tokens });
  },
};
