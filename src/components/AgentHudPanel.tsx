import React from 'react';
import { Flame, Shield, Zap } from 'lucide-react';
import { AgentSnapshot, GameState } from '../types/game';

interface Props {
  gameState: GameState;
}

const AgentStatCard: React.FC<{
  agent: AgentSnapshot;
  activeUnitsTop: number;
  activeUnitsBottom: number;
  accent: 'red' | 'blue';
}> = ({ agent, activeUnitsTop, activeUnitsBottom, accent }) => {
  const isRed = accent === 'red';
  const borderClass = isRed ? 'border-rose-500/30' : 'border-blue-500/30';
  const titleClass = isRed ? 'text-rose-400' : 'text-blue-400';
  const barClass = isRed ? 'bg-rose-500' : 'bg-blue-500';
  const elixirPct = Math.min(100, (agent.elixir / agent.maxElixir) * 100);

  return (
    <div className={`rounded-xl border ${borderClass} bg-slate-900/80 p-3`}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${isRed ? 'bg-rose-500' : 'bg-blue-500'}`}
          />
          <span className={`text-xs font-bold uppercase tracking-wider ${titleClass}`}>
            {agent.name}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          CD: {agent.actionCooldownRemainingSec.toFixed(1)}s
        </span>
      </div>

      {/* Barra de Elixir */}
      <div className="mb-2.5">
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 font-medium text-fuchsia-300">
            <Zap className="h-3.5 w-3.5 text-fuchsia-400" />
            Elixir
          </span>
          <span className="font-mono font-bold text-white">
            {agent.elixir.toFixed(1)} / {agent.maxElixir}
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950">
          <div
            className="h-full rounded-full bg-gradient-to-r from-fuchsia-600 to-purple-400 transition-all duration-100"
            style={{ width: `${elixirPct}%` }}
          />
        </div>
      </div>

      {/* Vida de Torres y Tropas Activas */}
      <div className="grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
        <div className="rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-1">
          <div className="text-[9px] text-slate-400">DEF SUP</div>
          <div className={`font-bold ${agent.towers.topDefense.alive ? 'text-slate-100' : 'text-slate-600 line-through'}`}>
            {Math.ceil(agent.towers.topDefense.hp)}
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-1">
          <div className="flex items-center justify-center gap-0.5 text-[9px] text-amber-400">
            <Shield className="h-2.5 w-2.5" /> CORE
          </div>
          <div className={`font-bold ${agent.towers.main.alive ? 'text-amber-300' : 'text-slate-600 line-through'}`}>
            {Math.ceil(agent.towers.main.hp)}
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-slate-950/70 px-1.5 py-1">
          <div className="text-[9px] text-slate-400">DEF INF</div>
          <div className={`font-bold ${agent.towers.bottomDefense.alive ? 'text-slate-100' : 'text-slate-600 line-through'}`}>
            {Math.ceil(agent.towers.bottomDefense.hp)}
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
        <span>Unidades Sup: <strong className="font-mono text-slate-200">{activeUnitsTop}</strong></span>
        <span>Unidades Inf: <strong className="font-mono text-slate-200">{activeUnitsBottom}</strong></span>
        <span className="inline-flex items-center gap-1">
          <span className={`h-1.5 w-1.5 rounded-full ${barClass}`} />
          Torres destruidas: <strong className="font-mono text-white">{agent.towersDestroyed}</strong>
        </span>
      </div>
    </div>
  );
};

export const AgentHudPanel: React.FC<Props> = ({ gameState }) => {
  const redTop = gameState.units.filter((u) => u.owner === 'red' && u.lane === 'top').length;
  const redBottom = gameState.units.filter((u) => u.owner === 'red' && u.lane === 'bottom').length;
  const blueTop = gameState.units.filter((u) => u.owner === 'blue' && u.lane === 'top').length;
  const blueBottom = gameState.units.filter((u) => u.owner === 'blue' && u.lane === 'bottom').length;

  return (
    <section aria-label="Estado Observable para Agentes">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <Flame className="h-3.5 w-3.5 text-amber-400" />
          Telemetría Observable (window.getGameState)
        </span>
        <span className="font-mono text-[11px] text-slate-500">
          Regen Elixir: +1 cada 2s • Cadencia jugada: 2.5s
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <AgentStatCard
          agent={gameState.agents.red}
          activeUnitsTop={redTop}
          activeUnitsBottom={redBottom}
          accent="red"
        />
        <AgentStatCard
          agent={gameState.agents.blue}
          activeUnitsTop={blueTop}
          activeUnitsBottom={blueBottom}
          accent="blue"
        />
      </div>
    </section>
  );
};
