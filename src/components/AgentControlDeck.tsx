import React, { useState } from 'react';
import { Terminal } from 'lucide-react';
import { CARD_LIST } from '../config/cards';
import { assetLoader } from '../engine/AssetLoader';
import { AgentId, CardName, ExecuteActionResult, GameState, Lane } from '../types/game';

interface Props {
  gameState: GameState;
  onExecuteAction: (agentId: AgentId, cardName: CardName, lane: Lane) => ExecuteActionResult;
}

export const AgentControlDeck: React.FC<Props> = ({ gameState, onExecuteAction }) => {
  const [selectedAgent, setSelectedAgent] = useState<AgentId>('red');
  const [selectedLane, setSelectedLane] = useState<Lane>('top');
  const [feedback, setFeedback] = useState<string>(
    'Usa estos botones o window.executeAgentAction(agentId, cardName, lane) en consola.'
  );

  const activeAgent = gameState.agents[selectedAgent];

  const handlePlay = (cardName: CardName) => {
    const res = onExecuteAction(selectedAgent, cardName, selectedLane);
    setFeedback(res.message);
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Consola de Agente Byte (executeAgentAction)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedAgent('red')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                selectedAgent === 'red'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Agente Rojo
            </button>
            <button
              type="button"
              onClick={() => setSelectedAgent('blue')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                selectedAgent === 'blue'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Agente Azul
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSelectedLane('top')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                selectedLane === 'top'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Carril Superior
            </button>
            <button
              type="button"
              onClick={() => setSelectedLane('bottom')}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                selectedLane === 'bottom'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Carril Inferior
            </button>
          </div>
        </div>
      </div>

      {/* Mazo de 4 cartas con icono de sprite */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CARD_LIST.map((card) => {
          const canAfford = activeAgent.elixir >= card.cost;
          const offCooldown = activeAgent.actionCooldownRemainingSec <= 0.01;
          const isDisabled = gameState.status !== 'running' || !canAfford || !offCooldown;
          const iconSrc = assetLoader.getCardAssetPath(card.name, selectedAgent);

          return (
            <button
              key={card.name}
              type="button"
              disabled={isDisabled}
              onClick={() => handlePlay(card.name)}
              className={`group flex flex-col justify-between rounded-lg border p-2.5 text-left transition ${
                isDisabled
                  ? 'cursor-not-allowed border-slate-800 bg-slate-950/60 opacity-50'
                  : 'border-slate-700 bg-slate-950 hover:border-emerald-400/60 hover:bg-slate-800'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <img
                    src={iconSrc}
                    alt={card.name}
                    className="h-8 w-8 rounded-md border border-slate-800 bg-slate-900 object-contain p-0.5"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                  <span className="text-xs font-bold text-white">{card.name}</span>
                </div>
                <span className="rounded-full bg-fuchsia-600/30 px-2 py-0.5 font-mono text-[11px] font-bold text-fuchsia-300">
                  {card.cost}⚡
                </span>
              </div>
              <p className="mt-1.5 text-[10px] leading-snug text-slate-400">
                {card.roleSummary}
              </p>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="font-mono text-emerald-300/90">{feedback}</span>
        <span className="hidden font-mono text-slate-500 lg:inline">
          window.executeAgentAction(&quot;{selectedAgent}&quot;, &quot;Golem&quot;, &quot;{selectedLane}&quot;)
        </span>
      </div>
    </section>
  );
};
