import React, { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, Coins, ExternalLink, FileCheck2, Loader2, Sparkles } from 'lucide-react';
import {
  BYTE_ROYALE_PROGRAM_ID,
  PREDICTION_AMOUNT_SOL,
  SOLANA_FAUCET_URL,
  getDevnetAddressExplorerUrl,
  getDevnetTxExplorerUrl,
} from '../config/solana';
import {
  fetchDevnetBalanceSol,
  sendMatchResultTransaction,
  sendPredictionTransaction,
} from '../solana/devnetService';
import { AgentId, GameState, LogEntry } from '../types/game';
import { OnChainResultReceipt, PredictionTxRecord } from '../types/solana';
import { shortenHash } from '../utils/formatters';

interface Props {
  gameState: GameState;
  receipt: OnChainResultReceipt | null;
  setReceipt: React.Dispatch<React.SetStateAction<OnChainResultReceipt | null>>;
  onLog: (entry: LogEntry) => void;
}

export const PredictionPanel: React.FC<Props> = ({
  gameState,
  receipt,
  setReceipt,
  onLog,
}) => {
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();

  const [balanceSol, setBalanceSol] = useState<number | null>(null);
  const [submittingPick, setSubmittingPick] = useState<AgentId | null>(null);
  const [predictions, setPredictions] = useState<PredictionTxRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshBalance = useCallback(async () => {
    if (!publicKey) {
      setBalanceSol(null);
      return;
    }
    try {
      const bal = await fetchDevnetBalanceSol(connection, publicKey);
      setBalanceSol(bal);
    } catch {
      setBalanceSol(null);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    refreshBalance();
  }, [refreshBalance]);

  const handlePredict = async (pick: AgentId) => {
    if (!connected || !publicKey) {
      setErrorMsg('Conecta tu wallet Phantom o Solflare en Solana Devnet primero.');
      return;
    }
    if (gameState.status !== 'running') {
      setErrorMsg('La partida ya terminó; inicia una nueva partida para votar.');
      return;
    }

    setErrorMsg(null);
    setSubmittingPick(pick);

    const pickLabel = pick === 'red' ? 'Agente Rojo' : 'Agente Azul';
    onLog({
      id: `sol-pending-${Date.now()}`,
      timeLabel: 'SOL',
      category: 'solana',
      message: `Enviando predicción simbólica (${PREDICTION_AMOUNT_SOL} SOL) por ${pickLabel} en Devnet...`,
    });

    try {
      const { signature, explorerUrl, usedAnchorProgram } = await sendPredictionTransaction({
        connection,
        publicKey,
        sendTransaction,
        matchId: gameState.matchId,
        pick,
      });

      const record: PredictionTxRecord = {
        id: `pred-${Date.now()}`,
        matchId: gameState.matchId,
        pick,
        amountSol: PREDICTION_AMOUNT_SOL,
        walletAddress: publicKey.toBase58(),
        signature,
        explorerUrl,
        timestamp: new Date().toLocaleTimeString(),
        status: 'confirmed',
      };

      setPredictions((prev) => [record, ...prev]);
      onLog({
        id: `sol-ok-${Date.now()}`,
        timeLabel: 'SOL',
        category: 'solana',
        message: `Predicción confirmada en Devnet (${usedAnchorProgram ? 'Anchor PDA' : 'SPL Memo'}) por ${pickLabel} (${PREDICTION_AMOUNT_SOL} SOL).`,
        txSignature: signature,
        explorerUrl,
      });
      await refreshBalance();
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Transacción cancelada o fallida';
      setErrorMsg(detail);
      onLog({
        id: `sol-err-${Date.now()}`,
        timeLabel: 'SOL',
        category: 'solana',
        message: `Error en predicción Devnet: ${detail}`,
      });
    } finally {
      setSubmittingPick(null);
    }
  };

  const handleRecordResultOnChain = async () => {
    if (!receipt) return;
    if (!connected || !publicKey) {
      setErrorMsg('Conecta tu wallet para firmar el comprobante on-chain en Devnet.');
      return;
    }

    setErrorMsg(null);
    setReceipt((prev) => (prev ? { ...prev, status: 'signing', errorMessage: undefined } : prev));

    try {
      const { signature, explorerUrl } = await sendMatchResultTransaction({
        connection,
        publicKey,
        sendTransaction,
        receipt,
      });

      setReceipt((prev) =>
        prev
          ? {
              ...prev,
              status: 'confirmed',
              signature,
              explorerUrl,
            }
          : prev
      );

      onLog({
        id: `sol-res-${Date.now()}`,
        timeLabel: 'SOL',
        category: 'solana',
        message: `Resultado de ${receipt.matchId} registrado on-chain en Solana Devnet.`,
        txSignature: signature,
        explorerUrl,
      });
      await refreshBalance();
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'No se pudo firmar el comprobante';
      setReceipt((prev) =>
        prev ? { ...prev, status: 'error', errorMessage: detail } : prev
      );
      setErrorMsg(detail);
    }
  };

  const currentMatchPredictions = predictions.filter((p) => p.matchId === gameState.matchId);

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/85 p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">
            Predicción de Espectadores (Devnet)
          </h2>
        </div>
        <a
          href={SOLANA_FAUCET_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 hover:underline"
        >
          Faucet SOL <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Estado del Programa Rust / Anchor en Devnet */}
      <div className="mb-2.5 flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-[10px]">
        <span className="text-slate-400">Contrato Solana:</span>
        {BYTE_ROYALE_PROGRAM_ID ? (
          <a
            href={getDevnetAddressExplorerUrl(BYTE_ROYALE_PROGRAM_ID)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:underline"
          >
            Anchor PDA ({shortenHash(BYTE_ROYALE_PROGRAM_ID, 5, 4)})
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        ) : (
          <span className="font-mono text-amber-300">
            Modo Memo Devnet (falta VITE_SOLANA_PROGRAM_ID)
          </span>
        )}
      </div>

      {/* Estado de Wallet */}
      <div className="mb-3 rounded-lg border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs">
        {connected && publicKey ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-slate-300">
              {shortenHash(publicKey.toBase58(), 5, 5)}
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {balanceSol !== null ? `${balanceSol.toFixed(4)} SOL (Devnet)` : 'Cargando...'}
            </span>
          </div>
        ) : (
          <p className="text-[11px] text-slate-400">
            Conecta Phantom o Solflare arriba para enviar predicciones simbólicas de{' '}
            <strong className="text-emerald-300">{PREDICTION_AMOUNT_SOL} SOL</strong> en Devnet.
          </p>
        )}
      </div>

      {/* Botones de Predicción */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!connected || gameState.status !== 'running' || submittingPick !== null}
          onClick={() => handlePredict('red')}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submittingPick === 'red' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-rose-400" />
          )}
          Votar Rojo ({PREDICTION_AMOUNT_SOL} SOL)
        </button>

        <button
          type="button"
          disabled={!connected || gameState.status !== 'running' || submittingPick !== null}
          onClick={() => handlePredict('blue')}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-500/15 px-3 py-2 text-xs font-bold text-blue-200 transition hover:bg-blue-500/25 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {submittingPick === 'blue' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 text-blue-400" />
          )}
          Votar Azul ({PREDICTION_AMOUNT_SOL} SOL)
        </button>
      </div>

      {errorMsg && (
        <p className="mt-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          {errorMsg}
        </p>
      )}

      {/* Transacciones de predicción de esta partida */}
      {currentMatchPredictions.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Tus predicciones en esta partida
          </div>
          {currentMatchPredictions.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-[11px]"
            >
              <span className={tx.pick === 'red' ? 'font-semibold text-rose-400' : 'font-semibold text-blue-400'}>
                {tx.pick === 'red' ? 'Rojo' : 'Azul'} ({tx.amountSol} SOL)
              </span>
              <a
                href={tx.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-emerald-400 hover:underline"
              >
                {shortenHash(tx.signature, 6, 4)}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </div>
      )}

      {/* Comprobante On-Chain al Finalizar */}
      {receipt && (
        <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <FileCheck2 className="h-4 w-4" />
              Comprobante de Resultado
            </span>
            <span className="font-mono text-[10px] text-slate-300">
              {receipt.redTowersDestroyed} - {receipt.blueTowersDestroyed}
            </span>
          </div>

          <p className="text-[11px] text-slate-300">
            Ganador:{' '}
            <strong className="uppercase text-white">
              {receipt.winner === 'red'
                ? 'Agente Rojo'
                : receipt.winner === 'blue'
                  ? 'Agente Azul'
                  : 'Empate'}
            </strong>
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-slate-400">
            SHA-256: {shortenHash(receipt.digestHex, 10, 8)}
          </p>

          {receipt.status === 'confirmed' && receipt.signature ? (
            <div className="mt-2 flex items-center justify-between rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tx Devnet: {shortenHash(receipt.signature, 6, 4)}
              </span>
              <a
                href={receipt.explorerUrl ?? getDevnetTxExplorerUrl(receipt.signature)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-200 hover:underline"
              >
                Ver en Explorer <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ) : (
            <button
              type="button"
              disabled={!connected || receipt.status === 'signing'}
              onClick={handleRecordResultOnChain}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {receipt.status === 'signing' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Firmando en Devnet...
                </>
              ) : (
                'Registrar Resultado On-Chain (Devnet)'
              )}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
