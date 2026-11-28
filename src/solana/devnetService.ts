import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import type { WalletContextState } from '@solana/wallet-adapter-react';
import {
  ARENA_DEVNET_VAULT,
  MEMO_PROGRAM_ID,
  PREDICTION_AMOUNT_SOL,
  getDevnetTxExplorerUrl,
} from '../config/solana';
import { AgentId } from '../types/game';
import { OnChainResultReceipt } from '../types/solana';

export async function fetchDevnetBalanceSol(
  connection: Connection,
  publicKey: PublicKey
): Promise<number> {
  const lamports = await connection.getBalance(publicKey, 'confirmed');
  return lamports / LAMPORTS_PER_SOL;
}

function createMemoInstruction(memoText: string, signer: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    programId: new PublicKey(MEMO_PROGRAM_ID),
    data: Buffer.from(memoText, 'utf-8'),
  });
}

export async function sendPredictionTransaction(params: {
  connection: Connection;
  publicKey: PublicKey;
  sendTransaction: WalletContextState['sendTransaction'];
  matchId: string;
  pick: AgentId;
}): Promise<{ signature: string; explorerUrl: string }> {
  const { connection, publicKey, sendTransaction, matchId, pick } = params;

  const lamports = Math.round(PREDICTION_AMOUNT_SOL * LAMPORTS_PER_SOL);
  const vaultPubkey = new PublicKey(ARENA_DEVNET_VAULT);
  const memoPayload = `BYTE_ROYALE|PREDICT|match=${matchId}|pick=${pick}|amount=${PREDICTION_AMOUNT_SOL}SOL`;

  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: vaultPubkey,
      lamports,
    }),
    createMemoInstruction(memoPayload, publicKey)
  );

  const latestBlockhash = await connection.getLatestBlockhash('confirmed');
  tx.feePayer = publicKey;
  tx.recentBlockhash = latestBlockhash.blockhash;

  const signature = await sendTransaction(tx, connection);
  await connection.confirmTransaction(
    {
      signature,
      blockhash: latestBlockhash.blockhash,
      lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
    },
    'confirmed'
  );

  return {
    signature,
    explorerUrl: getDevnetTxExplorerUrl(signature),
  };
}

export async function sendMatchResultTransaction(params: {
  connection: Connection;
  publicKey: PublicKey;
  sendTransaction: WalletContextState['sendTransaction'];
  receipt: OnChainResultReceipt;
}): Promise<{ signature: string; explorerUrl: string }> {
  const { connection, publicKey, sendTransaction, receipt } = params;

  const memoPayload = `BYTE_ROYALE|RESULT|match=${receipt.matchId}|winner=${receipt.winner}|score=${receipt.redTowersDestroyed}-${receipt.blueTowersDestroyed}|sha256=${receipt.digestHex.slice(0, 16)}`;

  const tx = new Transaction().add(
    createMemoInstruction(memoPayload, publicKey),
    SystemProgram.transfer({
      fromPubkey: publicKey,
      toPubkey: publicKey,
      lamports: 1,
    })
  );

  const latestBlockhash = await connection.getLatestBlockhash('confirmed');
  tx.feePayer = publicKey;
  tx.recentBlockhash = latestBlockhash.blockhash;

  const signature = await sendTransaction(tx, connection);
  await connection.confirmTransaction(
    {
      signature,
      blockhash: latestBlockhash.blockhash,
      lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
    },
    'confirmed'
  );

  return {
    signature,
    explorerUrl: getDevnetTxExplorerUrl(signature),
  };
}
