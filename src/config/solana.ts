export const SOLANA_NETWORK = 'devnet' as const;
export const SOLANA_DEVNET_RPC = 'https://api.devnet.solana.com';
export const SOLANA_FAUCET_URL = 'https://faucet.solana.com/';
export const SOLANA_EXPLORER_BASE = 'https://explorer.solana.com';
export const SOLANA_PLAYGROUND_URL = 'https://beta.solpg.io/';

// Programa oficial SPL Memo en Solana (Mainnet y Devnet)
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

// Program ID del contrato Anchor Rust (`programs/byte_royale_arena/src/lib.rs`) desplegado en Devnet.
// Configura VITE_SOLANA_PROGRAM_ID en Vercel (o reemplaza este valor tras desplegar en beta.solpg.io).
export const BYTE_ROYALE_PROGRAM_ID: string =
  import.meta.env.VITE_SOLANA_PROGRAM_ID?.trim() || '';

// Monto simbólico de predicción en Solana Devnet
export const PREDICTION_AMOUNT_SOL = 0.001;

// Dirección pública Devnet del Pool de respaldo cuando el programa Anchor aún no está configurado
export const ARENA_DEVNET_VAULT = '7hctiRobSqGen16ESLdniub3kwCaRUMmnAxiGMurikru';

export function getDevnetTxExplorerUrl(signature: string): string {
  return `${SOLANA_EXPLORER_BASE}/tx/${signature}?cluster=devnet`;
}

export function getDevnetAddressExplorerUrl(address: string): string {
  return `${SOLANA_EXPLORER_BASE}/address/${address}?cluster=devnet`;
}
