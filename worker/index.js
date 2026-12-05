const ONCHAIN = "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

// The only Solana calls the app makes. Anything else is refused.
const RPC_METHODS = new Set([
  "getTokenAccountsByOwner", "getLatestBlockhash", "simulateTransaction",
  "sendTransaction", "getSignatureStatuses", "getBlockHeight",
]);
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);
const MAX_RPC_BODY = 4000;

// Forwards allowed calls to the RPC provider, so its address and key never reach the browser.
async function rpc(request, env) {
  if (request.method !== "POST") return new Response("Not found", { status: 404 });
  if (!env.SOLANA_RPC_URL) return Response.json({ error: "SOLANA_RPC_URL is not set." }, { status: 500 });

  const text = await request.text();
  if (text.length > MAX_RPC_BODY) return Response.json({ error: "Request too large." }, { status: 413 });
  let call;
  try {
    call = JSON.parse(text);
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  // A single call only: no batches. Account lookups are limited to the two token programs.
  if (!call || !RPC_METHODS.has(call.method) ||
      (call.method === "getTokenAccountsByOwner" && !TOKEN_PROGRAMS.has(call.params?.[1]?.programId))) {
    return Response.json({ error: "That call is not allowed." }, { status: 403 });
  }

  const res = await fetch(env.SOLANA_RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: text }).catch(() => null);
  if (!res) return Response.json({ error: "Couldn't reach Solana. Try again." }, { status: 502 });
  return new Response(res.body, { status: res.status, headers: { "content-type": "application/json" } });
}

// Per-visitor limits. The bindings only exist where wrangler.toml declares them.
async function limited(request, limiter) {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  return !success;
}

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

const JUPITER = "https://api.jup.ag/swap/v2";
const MAX_TX_BODY = 4000;
const jupiterHeaders = (env, extra = {}) => (env.JUPITER_API_KEY ? { ...extra, "x-api-key": env.JUPITER_API_KEY } : extra);

// An unsigned trade into USDC for the owner to sign. No referral or platform fee is added by Tidiq.
async function order(url, env) {
  const mint = url.searchParams.get("mint") ?? "";
  const amount = url.searchParams.get("amount") ?? "";
  const taker = url.searchParams.get("taker") ?? "";
  if (!MINT.test(mint) || !MINT.test(taker) || !/^[1-9]\d{0,19}$/.test(amount)) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const query = new URLSearchParams({ inputMint: mint, outputMint: USDC, amount, taker });
  const res = await fetch(`${JUPITER}/order?${query}`, { headers: jupiterHeaders(env) }).catch(() => null);
  if (res?.status === 429) return Response.json({ error: "Jupiter is busy. Try again in a minute." }, { status: 429 });
  const body = await res?.json().catch(() => null);
  if (!res?.ok || !body) return Response.json({ error: "No trade is available for this token right now." }, { status: 502 });
  if (!body.transaction || !body.requestId) {
    return Response.json({ error: body.errorMessage ?? "No trade is available for this token right now." }, { status: 409 });
  }
  return Response.json({ transaction: body.transaction, requestId: body.requestId, usd: Number(body.outAmount) / 1e6 });
}

// Hands the signed trade to Jupiter, which sends it. "Unknown" means it may or may not have happened.
async function execute(request, env) {
  const text = await request.text();
  if (text.length > MAX_TX_BODY) return Response.json({ error: "Request too large." }, { status: 413 });
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    input = null;
  }
  const { signedTransaction, requestId } = input ?? {};
  if (typeof signedTransaction !== "string" || typeof requestId !== "string") {
    return Response.json({ status: "Failed", error: "Bad request." }, { status: 400 });
  }
  const res = await fetch(`${JUPITER}/execute`, {
    method: "POST",
    headers: jupiterHeaders(env, { "content-type": "application/json" }),
    body: JSON.stringify({ signedTransaction, requestId }),
  }).catch(() => null);
  const body = await res?.json().catch(() => null);
  const unclear = !body || !["Success", "Failed"].includes(body.status) || body.code === -1001 || body.code === -2001;
  if (unclear) return Response.json({ status: "Unknown", signature: body?.signature });
  return Response.json({ status: body.status, signature: body.signature, usd: Number(body.totalOutputAmount ?? 0) / 1e6 });
}

const https = (v) => (typeof v === "string" && v.startsWith("https://") ? v : null);

// Name, price and trading activity for up to 50 tokens, with each token's top pool, in one call.
function trim({ attributes: a, relationships }, pools) {
  const pool = pools.get(relationships?.top_pools?.data?.[0]?.id);
  // Pool price moves and seller counts describe the pool's first ("base") token only.
  const base = pool?.relationships?.base_token?.data?.id === `solana_${a.address}` ? pool.attributes : null;
  return {
    mint: a.address,
    name: a.name,
    symbol: a.symbol,
    priceUsd: num(a.price_usd),
    liquidityUsd: num(a.total_reserve_in_usd),
    image: https(a.image_url),
    volume24hUsd: num(a.volume_usd?.h24),
    lastTrade: num(a.last_trade_timestamp),
    change24h: num(base?.price_change_percentage?.h24),
    sellers24h: num(base?.transactions?.h24?.sellers),
  };
}

// CoinGecko reports yes/no, true/false, an address or "unknown". null means we don't know.
const flag = (v) => (v === true || v === "yes" ? true : v === false || v === "no" ? false : null);
const authority = (v) => (typeof v === "string" && MINT.test(v) ? true : flag(v));

// What CoinGecko reports about one token's risks.
async function safety(url, env) {
  const mint = url.searchParams.get("mint") ?? "";
  if (!MINT.test(mint)) return Response.json({ error: "Bad request." }, { status: 400 });
  if (!env.COINGECKO_API_KEY) return Response.json({ error: "CoinGecko key is not set." }, { status: 500 });

  const res = await fetch(`${ONCHAIN}${mint}/info`, { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY } }).catch(() => null);
  if (!res || (!res.ok && res.status !== 404)) return Response.json({ error: "Couldn't check this token." }, { status: 502 });
  const a = res.ok ? ((await res.json().catch(() => null))?.data?.attributes ?? {}) : {};
  return Response.json(
    {
      honeypot: flag(a.is_honeypot),
      mintAuthority: authority(a.mint_authority),
      freezeAuthority: authority(a.freeze_authority),
      developerPercent: num(a.developer_holding_percentage),
      top10Percent: num(a.holders?.distribution_percentage?.top_10),
    },
    { headers: { "cache-control": "public, max-age=300, s-maxage=3600" } },
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Stops other websites from using this Worker from their visitors' browsers.
    const site = request.headers.get("sec-fetch-site");
    if (site === "cross-site" || site === "same-site") return new Response("Forbidden", { status: 403 });

    const isRpc = url.pathname === "/api/rpc";
    if (await limited(request, isRpc ? env.RPC_LIMIT : env.DATA_LIMIT)) {
      return Response.json({ keyed: Boolean(env.JUPITER_API_KEY), error: "Too many requests. Wait a minute and try again." }, { status: 429 });
    }
    if (isRpc) return rpc(request, env);
    if (request.method === "GET" && url.pathname === "/api/order") return order(url, env);
    if (request.method === "POST" && url.pathname === "/api/execute") return execute(request, env);
    if (request.method === "GET" && url.pathname === "/api/quote") return quote(url, env);
    if (request.method === "GET" && url.pathname === "/api/safety") return safety(url, env);
    if (request.method !== "GET" || url.pathname !== "/api/tokens") return new Response("Not found", { status: 404 });

    const mints = (url.searchParams.get("mints") ?? "").split(",");
    if (mints.length > 50 || !mints.every((m) => MINT.test(m))) {
      return Response.json({ error: "Send 1 to 50 valid token addresses." }, { status: 400 });
    }
    if (!env.COINGECKO_API_KEY) return Response.json({ error: "CoinGecko key is not set." }, { status: 500 });

    const res = await fetch(`${ONCHAIN}multi/${mints.join(",")}?include=top_pools`, { headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY } }).catch(() => null);
    if (!res) return Response.json({ error: "Couldn't reach CoinGecko. Check your connection and try again." }, { status: 502 });
    if (!res.ok) return Response.json({ error: `CoinGecko returned ${res.status}.` }, { status: 502 });

    const body = await res.json();
    const pools = new Map((body.included ?? []).map((p) => [p.id, p]));
    const tokens = (body.data ?? []).map((t) => trim(t, pools));
    return Response.json({ tokens });
  },
};
