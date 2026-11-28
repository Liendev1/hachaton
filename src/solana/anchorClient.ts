import {
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from '@solana/web3.js';
import { BYTE_ROYALE_PROGRAM_ID } from '../config/solana';
import { AgentId } from '../types/game';

/**
 * Calcula el discriminador de 8 bytes de Anchor: sha256("global:<name>")[0..8]
 */
async function anchorDiscriminator(ixName: string): Promise<Uint8Array> {
  const bytes = new TextEncoder().encode(`global:${ixName}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return new Uint8Array(digest).slice(0, 8);
}

function encodeBorshString(value: string): Uint8Array {
  const utf8 = new TextEncoder().encode(value);
  const out = new Uint8Array(4 + utf8.length);
  new DataView(out.buffer).setUint32(0, utf8.length, true);
  out.set(utf8, 4);
  return out;
}

function encodeU64LE(value: number): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, BigInt(value), true);
  return out;
}

function concatBytes(...chunks: Uint8Array[]): Buffer {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const res = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    res.set(c, offset);
    offset += c.length;
  }
  return Buffer.from(res);
}

export function getConfiguredProgramId(): PublicKey | null {
  if (!BYTE_ROYALE_PROGRAM_ID) return null;
  try {
    return new PublicKey(BYTE_ROYALE_PROGRAM_ID);
  } catch {
    return null;
  }
}

export async function isAnchorProgramDeployed(connection: Connection): Promise<boolean> {
  const programId = getConfiguredProgramId();
  if (!programId) return false;
  try {
    const info = await connection.getAccountInfo(programId, 'confirmed');
    return Boolean(info && info.executable);
  } catch {
    return false;
  }
}

export function deriveMatchPda(programId: PublicKey, matchId: string): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('match'), Buffer.from(matchId, 'utf-8')],
    programId
  );
  return pda;
}

export function deriveTicketPda(
  programId: PublicKey,
  matchPda: PublicKey,
  spectator: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('ticket'), matchPda.toBuffer(), spectator.toBuffer()],
    programId
  );
  return pda;
}

export async function buildInitializeMatchIx(
  programId: PublicKey,
  host: PublicKey,
  matchId: string
): Promise<TransactionInstruction> {
  const disc = await anchorDiscriminator('initialize_match');
  const matchPda = deriveMatchPda(programId, matchId);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: matchPda, isSigner: false, isWritable: true },
      { pubkey: host, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: concatBytes(disc, encodeBorshString(matchId)),
  });
}

export async function buildPlacePredictionIx(params: {
  programId: PublicKey;
  spectator: PublicKey;
  matchId: string;
  pick: AgentId;
  amountLamports: number;
}): Promise<TransactionInstruction> {
  const { programId, spectator, matchId, pick, amountLamports } = params;
  const disc = await anchorDiscriminator('place_prediction');
  const matchPda = deriveMatchPda(programId, matchId);
  const ticketPda = deriveTicketPda(programId, matchPda, spectator);
  const sideByte = new Uint8Array([pick === 'red' ? 1 : 2]);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: matchPda, isSigner: false, isWritable: true },
      { pubkey: ticketPda, isSigner: false, isWritable: true },
      { pubkey: spectator, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: concatBytes(
      disc,
      encodeBorshString(matchId),
      sideByte,
      encodeU64LE(amountLamports)
    ),
  });
}

export async function buildRecordMatchResultIx(params: {
  programId: PublicKey;
  host: PublicKey;
  matchId: string;
  winner: AgentId | 'draw';
  redTowersDestroyed: number;
  blueTowersDestroyed: number;
  digestHex: string;
}): Promise<TransactionInstruction> {
  const {
    programId,
    host,
    matchId,
    winner,
    redTowersDestroyed,
    blueTowersDestroyed,
    digestHex,
  } = params;
  const disc = await anchorDiscriminator('record_match_result');
  const matchPda = deriveMatchPda(programId, matchId);
  const winnerCode = winner === 'red' ? 1 : winner === 'blue' ? 2 : 3;

  const hashBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    const byteHex = digestHex.slice(i * 2, i * 2 + 2);
    hashBytes[i] = byteHex ? parseInt(byteHex, 16) : 0;
  }

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: matchPda, isSigner: false, isWritable: true },
      { pubkey: host, isSigner: true, isWritable: false },
    ],
    data: concatBytes(
      disc,
      encodeBorshString(matchId),
      new Uint8Array([winnerCode, redTowersDestroyed, blueTowersDestroyed]),
      hashBytes
    ),
  });
}
