// Builds throwaway empty token accounts for testing "Claim deposits" on devnet.
import { Buffer } from "buffer";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";

export const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const TOKEN_2022 = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
const ATA = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

// One transaction: a new test mint, plus the owner's account for it, which holds nothing.
export function emptyAccount(payer, owner, mintRent, program) {
  const mint = Keypair.generate();
  const [address] = PublicKey.findProgramAddressSync([owner.toBuffer(), program.toBuffer(), mint.publicKey.toBuffer()], ATA);
  const key = (pubkey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner });
  const tx = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: mint.publicKey, space: 82, lamports: mintRent, programId: program }),
    // InitializeMint2: 6 decimals, payer is mint authority, no freeze authority.
    new TransactionInstruction({ programId: program, keys: [key(mint.publicKey, true)], data: Buffer.concat([Buffer.from([20, 6]), payer.publicKey.toBuffer(), Buffer.from([0])]) }),
    // Create the owner's associated token account. The owner does not sign.
    new TransactionInstruction({
      programId: ATA,
      keys: [key(payer.publicKey, true, true), key(address, true), key(owner), key(mint.publicKey), key(SystemProgram.programId), key(program)],
      data: Buffer.from([1]),
    }),
  );
  return { tx, signers: [payer, mint], address };
}
