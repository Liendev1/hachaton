import React from 'react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Bot, RotateCcw, Radio, ShieldAlert } from 'lucide-react';
import { GameState } from '../types/game';
import { formatClock } from '../utils/formatters';

interface Props {
  gameState: GameState;
  onResetMatch: () => void;
  onToggleDemoBots: (enabled: boolean) => void;
}

export const TopBroadcastBanner: React.FC<Props> = ({
  gameState,
  onResetMatch,
  onToggleDemoBots,
}) => {
  const isRunning = gameState.status === 'running';

  return (
    <header className="rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-3 shadow-lg backdrop-blur">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Branding */}
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 via-fuchsia-600 to-blue-600 font-black text-white shadow">
            BR
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                BYTE ROYALE: ARENA ON-CHAIN
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Solana Devnet
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Dev3Pack × Byte Arena • Match <span className="font-mono text-slate-300">{gameState.matchId}</span>
            </p>
          </div>
        </div>

        {/* Marcador Central eSports */}
        <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/90 px-4 py-2">
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
              Agente Rojo
            </div>
            <div className="font-mono text-2xl font-black text-rose-500">
              {gameState.agents.red.towersDestroyed}
            </div>
          </div>

          <div className="flex flex-col items-center border-x border-slate-800 px-4">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
              <Radio className={`h-3 w-3 ${isRunning ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
              {isRunning ? 'EN VIVO' : 'FINALIZADA'}
            </div>
            <div className="font-mono text-2xl font-extrabold tracking-wider text-white">
              {formatClock(gameState.timeRemainingSec)}
            </div>
          </div>

          <div className="text-left">
            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-400">
              Agente Azul
            </div>
            <div className="font-mono text-2xl font-black text-blue-500">
              {gameState.agents.blue.towersDestroyed}
            </div>
          </div>
        </div>

        {/* Controles de Transmisión & Wallet */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleDemoBots(!gameState.demoBotsEnabled)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              gameState.demoBotsEnabled
                ? 'border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
            title="Alternar bots automáticos (Agresivo vs Defensivo)"
          >
            {gameState.demoBotsEnabled ? (
              <Bot className="h-4 w-4 text-fuchsia-400" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-amber-400" />
            )}
            Demo Auto-Agentes: {gameState.demoBotsEnabled ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onResetMatch}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Nueva Partida
          </button>

          <div className="wallet-adapter-wrapper">
            <WalletMultiButton />
          </div>
        </div>
      </div>
    </header>
  );
};
