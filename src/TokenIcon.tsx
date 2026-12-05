import { useState } from "react";

// A token's logo from CoinGecko. Decorative: the symbol is always written beside it.
export default function TokenIcon({ src }: { src?: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return <img className="logo" src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}
