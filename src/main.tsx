import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./style.css";
import App from "./App";

const rpc = import.meta.env.VITE_SOLANA_RPC_URL;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {rpc ? (
      <ConnectionProvider endpoint={rpc}>
        {/* Empty list: installed wallets are detected through Wallet Standard */}
        <WalletProvider wallets={[]} autoConnect>
          <WalletModalProvider>
            <App />
          </WalletModalProvider>
        </WalletProvider>
      </ConnectionProvider>
    ) : (
      <main>Add VITE_SOLANA_RPC_URL to your .env file, then restart the app.</main>
    )}
  </StrictMode>,
);
