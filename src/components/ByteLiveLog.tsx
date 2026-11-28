import React from 'react';
import { Activity, ExternalLink } from 'lucide-react';
import { LogEntry } from '../types/game';
import { shortenHash } from '../utils/formatters';

interface Props {
  logs: LogEntry[];
}

const BADGE_STYLES: Record<LogEntry['category'], string> = {
  'agent-red': 'border-l-rose-500 bg-rose-500/5 text-rose-100',
  'agent-blue': 'border-l-blue-500 bg-blue-500/5 text-blue-100',
  combat: 'border-l-amber-500 bg-amber-500/5 text-amber-100',
  solana: 'border-l-emerald-400 bg-emerald-500/10 text-emerald-100',
  system: 'border-l-slate-500 bg-slate-800/40 text-slate-300',
};

export const ByteLiveLog: React.FC<Props> = ({ logs }) => {
  return (
    <section className="flex h-[420px] flex-col rounded-xl border border-slate-800 bg-slate-900/85 p-3.5 lg:h-[510px]">
      <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-fuchsia-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-white">
            Byte Live Log
          </h2>
        </div>
        <span className="font-mono text-[10px] text-slate-400">
          {logs.length} eventos
        </span>
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {logs.length === 0 ? (
          <p className="text-xs text-slate-500">Esperando eventos de la arena...</p>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className={`rounded-r-md border-l-2 px-2.5 py-1.5 text-[11px] leading-relaxed ${BADGE_STYLES[entry.category]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span>
                  <span className="mr-1.5 font-mono text-[10px] opacity-60">
                    [{entry.timeLabel}]
                  </span>
                  {entry.message}
                </span>
              </div>
              {entry.txSignature && entry.explorerUrl && (
                <a
                  href={entry.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300 hover:underline"
                >
                  Explorer Devnet: {shortenHash(entry.txSignature, 8, 6)}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};
