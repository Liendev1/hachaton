import { AgentId } from './game';

export interface PredictionTxRecord {
  id: string;
  matchId: string;
  pick: AgentId;
  amountSol: number;
  walletAddress: string;
  signature: string;
  explorerUrl: string;
  timestamp: string;
  status: 'confirmed' | 'pending' | 'failed';
}

export interface OnChainResultReceipt {
  matchId: string;
  winner: AgentId | 'draw';
  redTowersDestroyed: number;
  blueTowersDestroyed: number;
  digestHex: string;
  signature?: string;
  explorerUrl?: string;
  recordedAt: string;
  status: 'unrecorded' | 'signing' | 'confirmed' | 'error';
  errorMessage?: string;
}
