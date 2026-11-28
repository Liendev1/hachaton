import React, { useRef } from 'react';
import { ARENA_HEIGHT, ARENA_WIDTH } from '../config/arena';
import { useByteRoyaleEngine } from '../hooks/useByteRoyaleEngine';
import { AgentControlDeck } from './AgentControlDeck';
import { AgentHudPanel } from './AgentHudPanel';
import { ByteLiveLog } from './ByteLiveLog';
import { PredictionPanel } from './PredictionPanel';
import { TopBroadcastBanner } from './TopBroadcastBanner';

export const ArenaPage: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const {
    gameState,
    logs,
    receipt,
    setReceipt,
    appendLog,
    executeAction,
    resetMatch,
    toggleDemoBots,
  } = useByteRoyaleEngine(canvasRef);

  return (
    <div className="min-h-screen bg-[#090d16] p-3 text-slate-100 sm:p-4 lg:p-5">
      <div className="mx-auto flex max-w-[1460px] flex-col gap-3.5">
        {/* Banner superior estilo eSports */}
        <TopBroadcastBanner
          gameState={gameState}
          onResetMatch={resetMatch}
          onToggleDemoBots={toggleDemoBots}
        />

        {/* Layout principal: Arena Central + Panel Lateral Espectador / Solana */}
        <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-12">
          {/* Columna izquierda/central: Canvas + Telemetría + Consola de Agente */}
          <div className="flex flex-col gap-3.5 xl:col-span-8">
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-2xl">
              <canvas
                ref={canvasRef}
                width={ARENA_WIDTH}
                height={ARENA_HEIGHT}
                className="block h-auto w-full"
              />
            </div>

            <AgentHudPanel gameState={gameState} />

            <AgentControlDeck
              gameState={gameState}
              onExecuteAction={(agentId, cardName, lane) =>
                executeAction(agentId, cardName, lane, 'manual-ui')
              }
            />
          </div>

          {/* Columna lateral derecha: Predicción Solana Devnet + Byte Live Log */}
          <aside className="flex flex-col gap-3.5 xl:col-span-4">
            <PredictionPanel
              gameState={gameState}
              receipt={receipt}
              setReceipt={setReceipt}
              onLog={appendLog}
            />
            <ByteLiveLog logs={logs} />
          </aside>
        </div>
      </div>
    </div>
  );
};
