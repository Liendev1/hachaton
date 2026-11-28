import React, { useEffect, useRef, useState } from 'react';
import { Radio, Shield } from 'lucide-react';
import { ARENA_HEIGHT, ARENA_WIDTH } from '../config/arena';
import { CanvasRenderer } from '../engine/CanvasRenderer';
import { GameState, LogEntry } from '../types/game';
import { formatClock } from '../utils/formatters';
import { AgentHudPanel } from './AgentHudPanel';
import { ByteLiveLog } from './ByteLiveLog';

interface Props {
  runId: string;
}

export const WatchRunPage: React.FC<Props> = ({ runId }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new CanvasRenderer();
  }

  const stateRef = useRef<GameState | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Polling incondicional (Requisitos1.txt §6: nunca pausar por document.hidden dentro del iframe)
  useEffect(() => {
    let active = true;

    const fetchWatchState = async () => {
      try {
        const res = await fetch(`/api/watch?runId=${encodeURIComponent(runId)}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          if (active) {
            setErrorMsg(errJson.error || `Esperando partida ${runId}...`);
          }
          return;
        }
        const data = (await res.json()) as {
          gameState: GameState;
          logs: LogEntry[];
        };
        if (active && data.gameState) {
          stateRef.current = data.gameState;
          setGameState(data.gameState);
          setLogs(data.logs || []);
          setErrorMsg(null);
        }
      } catch {
        if (active) {
          setErrorMsg('Conectando con la transmisión en vivo...');
        }
      }
    };

    fetchWatchState();
    const timer = window.setInterval(fetchWatchState, 1200);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [runId]);

  // Renderizado Canvas continuo a 60 FPS para animaciones del río y efectos
  useEffect(() => {
    let rafId = 0;
    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      const snapshot = stateRef.current;
      if (canvas && snapshot) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          rendererRef.current!.render(ctx, snapshot, now);
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="min-h-screen bg-[#090d16] p-3 text-slate-100">
      <div className="mx-auto flex max-w-[1380px] flex-col gap-3">
        {/* Banner compacto read-only de espectador para iframe de Byte Arena */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-blue-600 text-xs font-black text-white">
              BR
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white">
                  BYTE ROYALE — STREAM ESPECTADOR
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <Shield className="h-3 w-3" /> Sol Devnet Ready
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-400">Run: {runId}</p>
            </div>
          </div>

          {gameState && (
            <div className="flex items-center gap-4 rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-1.5">
              <span className="font-mono text-lg font-black text-rose-400">
                {gameState.agents.red.towersDestroyed}
              </span>
              <div className="flex items-center gap-1.5 border-x border-slate-800 px-3 font-mono text-lg font-bold text-white">
                <Radio
                  className={`h-3.5 w-3.5 ${
                    gameState.status === 'running' ? 'text-rose-400 animate-pulse' : 'text-amber-400'
                  }`}
                />
                {formatClock(gameState.timeRemainingSec)}
              </div>
              <span className="font-mono text-lg font-black text-blue-400">
                {gameState.agents.blue.towersDestroyed}
              </span>
            </div>
          )}
        </header>

        {errorMsg && !gameState && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-6 text-center text-sm text-amber-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <div className="flex flex-col gap-3 xl:col-span-8">
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-2xl">
              <canvas
                ref={canvasRef}
                width={ARENA_WIDTH}
                height={ARENA_HEIGHT}
                className="block h-auto w-full"
              />
            </div>
            {gameState && <AgentHudPanel gameState={gameState} />}
          </div>

          <aside className="xl:col-span-4">
            <ByteLiveLog logs={logs} />
          </aside>
        </div>
      </div>
    </div>
  );
};
