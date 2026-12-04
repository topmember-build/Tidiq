import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/700.css";
import "./style.css";
import App from "./App";

// Mainnet goes through our Worker, which holds the RPC key. Devnet is public and used only for testing.
const rpc = import.meta.env.MODE === "devnet" ? "https://api.devnet.solana.com" : `${location.origin}/api/rpc`;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConnectionProvider endpoint={rpc}>
      {/* Empty list: installed wallets are detected through Wallet Standard */}
      <WalletProvider wallets={[]} autoConnect>
        <WalletModalProvider>
          <App />
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  </StrictMode>,
);
