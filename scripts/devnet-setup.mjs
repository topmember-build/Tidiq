// Usage: npm run devnet:setup -- YOUR_WALLET_ADDRESS
// Gives that address 15 empty token accounts on devnet (test network, no real money).
// It never needs your private key. A temporary payer key is kept in scripts/.devnet-payer.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { emptyAccount, TOKEN, TOKEN_2022 } from "./devnet-lib.mjs";

const COUNT = 15; // more than 12, so closing takes two approvals
const NEEDED = 0.1e9;

const arg = process.argv[2];
if (!arg) {
  console.log("Add your wallet address: npm run devnet:setup -- YOUR_WALLET_ADDRESS");
  process.exit(1);
}
const owner = new PublicKey(arg);
const file = new URL(".devnet-payer.json", import.meta.url);
if (!existsSync(file)) writeFileSync(file, JSON.stringify([...Keypair.generate().secretKey]));
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
const connection = new Connection("https://api.devnet.solana.com", "confirmed");

if ((await connection.getBalance(payer.publicKey)) < NEEDED) {
  console.log("The test payer needs free devnet SOL.");
  console.log("1. Open https://faucet.solana.com and choose devnet.");
  console.log(`2. Send 0.5 SOL to: ${payer.publicKey.toBase58()}`);
  console.log("3. Run this command again.");
  process.exit(0);
}

// Confirms by polling, so it also works where websockets are blocked.
async function send(tx, signers) {
  const signature = await connection.sendTransaction(tx, signers);
  for (let tries = 0; tries < 60; tries++) {
    const status = (await connection.getSignatureStatuses([signature])).value[0];
    if (status?.err) throw new Error(`Transaction failed: ${JSON.stringify(status.err)}`);
    if (status && status.confirmationStatus !== "processed") return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Devnet did not confirm in time. Run the command again.");
}

// Closing costs a tiny network fee, so the wallet needs a little devnet SOL of its own.
if ((await connection.getBalance(owner)) < 0.01e9) {
  await send(new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: owner, lamports: 0.01e9 })), [payer]);
  console.log("Sent 0.01 devnet SOL to your wallet for fees");
}

const mintRent = await connection.getMinimumBalanceForRentExemption(82);
for (let i = 0; i < COUNT; i++) {
  const { tx, signers } = emptyAccount(payer, owner, mintRent, i < 12 ? TOKEN : TOKEN_2022);
  await send(tx, signers);
  console.log(`Created empty account ${i + 1} of ${COUNT}`);
}
console.log("Done. Scan your wallet in Tidiq with the app pointed at devnet.");
