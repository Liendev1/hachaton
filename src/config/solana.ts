export const SOLANA_NETWORK = 'devnet' as const;
export const SOLANA_DEVNET_RPC = 'https://api.devnet.solana.com';
export const SOLANA_FAUCET_URL = 'https://faucet.solana.com/';
export const SOLANA_EXPLORER_BASE = 'https://explorer.solana.com';

// Programa oficial SPL Memo en Solana (Mainnet y Devnet)
export const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

// Monto simbólico de predicción en Solana Devnet
export const PREDICTION_AMOUNT_SOL = 0.001;

// Dirección pública Devnet del Pool de Predicciones de Byte Royale (cuenta de prueba exclusiva para Devnet)
// Generada con Keypair.generate().publicKey en @solana/web3.js (Ed25519 válida en Devnet).
export const ARENA_DEVNET_VAULT = '7hctiRobSqGen16ESLdniub3kwCaRUMmnAxiGMurikru';

export function getDevnetTxExplorerUrl(signature: string): string {
  return `${SOLANA_EXPLORER_BASE}/tx/${signature}?cluster=devnet`;
}

export function getDevnetAddressExplorerUrl(address: string): string {
  return `${SOLANA_EXPLORER_BASE}/address/${address}?cluster=devnet`;
}
