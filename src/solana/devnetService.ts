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
import {
  buildInitializeMatchIx,
  buildPlacePredictionIx,
  buildRecordMatchResultIx,
  deriveMatchPda,
  getConfiguredProgramId,
  isAnchorProgramDeployed,
} from './anchorClient';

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
}): Promise<{ signature: string; explorerUrl: string; usedAnchorProgram: boolean }> {
  const { connection, publicKey, sendTransaction, matchId, pick } = params;

  const lamports = Math.round(PREDICTION_AMOUNT_SOL * LAMPORTS_PER_SOL);
  const memoPayload = `BYTE_ROYALE|PREDICT|match=${matchId}|pick=${pick}|amount=${PREDICTION_AMOUNT_SOL}SOL`;
  const tx = new Transaction();
  let usedAnchorProgram = false;

  const programId = getConfiguredProgramId();
  if (programId && (await isAnchorProgramDeployed(connection))) {
    const matchPda = deriveMatchPda(programId, matchId);
    const matchInfo = await connection.getAccountInfo(matchPda, 'confirmed');
    if (!matchInfo) {
      tx.add(await buildInitializeMatchIx(programId, publicKey, matchId));
    }
    tx.add(
      await buildPlacePredictionIx({
        programId,
        spectator: publicKey,
        matchId,
        pick,
        amountLamports: lamports,
      })
    );
    usedAnchorProgram = true;
  } else {
    tx.add(
      SystemProgram.transfer({
        fromPubkey: publicKey,
        toPubkey: new PublicKey(ARENA_DEVNET_VAULT),
        lamports,
      })
    );
  }

  tx.add(createMemoInstruction(memoPayload, publicKey));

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
    usedAnchorProgram,
  };
}

export async function sendMatchResultTransaction(params: {
  connection: Connection;
  publicKey: PublicKey;
  sendTransaction: WalletContextState['sendTransaction'];
  receipt: OnChainResultReceipt;
}): Promise<{ signature: string; explorerUrl: string; usedAnchorProgram: boolean }> {
  const { connection, publicKey, sendTransaction, receipt } = params;

  const memoPayload = `BYTE_ROYALE|RESULT|match=${receipt.matchId}|winner=${receipt.winner}|score=${receipt.redTowersDestroyed}-${receipt.blueTowersDestroyed}|sha256=${receipt.digestHex.slice(0, 16)}`;
  const tx = new Transaction();
  let usedAnchorProgram = false;

  const programId = getConfiguredProgramId();
  if (programId && (await isAnchorProgramDeployed(connection))) {
    const matchPda = deriveMatchPda(programId, receipt.matchId);
    const matchInfo = await connection.getAccountInfo(matchPda, 'confirmed');
    const isSameHost =
      matchInfo &&
      matchInfo.data.length >= 40 &&
      Buffer.from(matchInfo.data.subarray(8, 40)).equals(publicKey.toBuffer());

    if (!matchInfo) {
      tx.add(await buildInitializeMatchIx(programId, publicKey, receipt.matchId));
      tx.add(
        await buildRecordMatchResultIx({
          programId,
          host: publicKey,
          matchId: receipt.matchId,
          winner: receipt.winner,
          redTowersDestroyed: receipt.redTowersDestroyed,
          blueTowersDestroyed: receipt.blueTowersDestroyed,
          digestHex: receipt.digestHex,
        })
      );
      usedAnchorProgram = true;
    } else if (isSameHost) {
      tx.add(
        await buildRecordMatchResultIx({
          programId,
          host: publicKey,
          matchId: receipt.matchId,
          winner: receipt.winner,
          redTowersDestroyed: receipt.redTowersDestroyed,
          blueTowersDestroyed: receipt.blueTowersDestroyed,
          digestHex: receipt.digestHex,
        })
      );
      usedAnchorProgram = true;
    }
  }

  if (!usedAnchorProgram) {
    tx.add(
      SystemProgram.transfer({
        fromPubkey: publicKey,
        toPubkey: publicKey,
        lamports: 1,
      })
    );
  }

  tx.add(createMemoInstruction(memoPayload, publicKey));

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
    usedAnchorProgram,
  };
}
