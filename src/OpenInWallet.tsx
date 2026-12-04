// Phone browsers can't run wallet extensions, so offer to reopen the page inside a wallet app.
const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const inWallet = "phantom" in window || "solflare" in window;

export default function OpenInWallet() {
  if (!mobile || inWallet) return null;
  const page = encodeURIComponent(location.href);
  const ref = encodeURIComponent(location.origin);
  return (
    <p className="inapp">
      On a phone? Open Tidiq in <a href={`https://phantom.com/ul/browse/${page}?ref=${ref}`}>Phantom</a> or{" "}
      <a href={`https://solflare.com/ul/v1/browse/${page}?ref=${ref}`}>Solflare</a>.
    </p>
  );
}
