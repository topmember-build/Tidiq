export type Safety = {
  honeypot: boolean | null;
  mintAuthority: boolean | null;
  freezeAuthority: boolean | null;
  developerPercent: number | null;
  top10Percent: number | null;
};
export type Check = Safety | "error";

// Cut-offs for mentioning how concentrated a token is.
const DEVELOPER_PERCENT = 10;
const TOP10_PERCENT = 70;

// Reports what CoinGecko flags. It never calls a token safe, and says what it couldn't check.
export function describe(s: Safety): { warnings: string[]; note: string } {
  const warnings: string[] = [];
  if (s.honeypot) warnings.push("Reported as a honeypot, so a sale may fail");
  if (s.freezeAuthority) warnings.push("Someone can still freeze accounts");
  if (s.mintAuthority) warnings.push("More supply can still be created");
  if ((s.developerPercent ?? 0) >= DEVELOPER_PERCENT) warnings.push(`Developer holds ${Math.round(s.developerPercent!)}%`);
  if ((s.top10Percent ?? 0) >= TOP10_PERCENT) warnings.push(`Top 10 holders have ${Math.round(s.top10Percent!)}%`);

  const unknown = [
    s.honeypot === null && "honeypot",
    s.freezeAuthority === null && "freeze control",
    s.mintAuthority === null && "supply control",
  ].filter(Boolean) as string[];
  const nothing = Object.values(s).every((v) => v === null);
  const note = nothing
    ? "CoinGecko has no safety data for this token."
    : [warnings.length ? "" : "No warnings reported.", unknown.length ? `Unknown: ${unknown.join(", ")}.` : ""].filter(Boolean).join(" ");
  return { warnings, note };
}

const known = new Map<string, Safety>();

// One token at a time, remembered for the visit. Failures are not remembered, so they can be retried.
export async function checkAll(mints: string[], onCheck: (mint: string, check: Check) => void, stopped: () => boolean) {
  for (const mint of mints) {
    if (stopped()) return;
    let check: Check = known.get(mint) ?? "error";
    if (check === "error") {
      try {
        const res = await fetch(`/api/safety?mint=${mint}`);
        if (res.ok) {
          check = (await res.json()) as Safety;
          known.set(mint, check);
        }
      } catch {
        // stays "error"
      }
    }
    if (!stopped()) onCheck(mint, check);
  }
}
