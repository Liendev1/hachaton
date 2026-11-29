import React, { useEffect, useRef, useState } from 'react';
import { Activity, Radio, Zap } from 'lucide-react';
import { ARENA_HEIGHT, ARENA_WIDTH } from '../config/arena';
import { CanvasRenderer } from '../engine/CanvasRenderer';
import { DamagePopupState, GameState, ProjectileState, SpellEffectState, UnitState } from '../types/game';
import { formatClock } from '../utils/formatters';

interface PlaybackKeyframe {
  elapsedSec: number;
  timeRemainingSec: number;
  redElixir: number;
  blueElixir: number;
  towerHp: {
    redTop: number;
    redBottom: number;
    redMain: number;
    blueTop: number;
    blueBottom: number;
    blueMain: number;
  };
  units: Array<{
    id: string;
    owner: 'red' | 'blue';
    card: UnitState['card'];
    lane: UnitState['lane'];
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    radius: number;
    hitFlash: number;
  }>;
  projectiles: ProjectileState[];
  spellEffects: SpellEffectState[];
  damagePopups: DamagePopupState[];
}

interface WatchApiResponse {
  turn: number;
  lastEvent?: string;
  gameState: GameState;
  keyframes?: PlaybackKeyframe[];
}

interface Props {
  runId: string;
}

const PLAYBACK_DURATION_MS = 4600;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function interpolateFrameState(
  baseState: GameState,
  keyframes: PlaybackKeyframe[],
  progress: number
): GameState {
  if (keyframes.length === 0) return baseState;
  if (keyframes.length === 1 || progress >= 1) {
    const last = keyframes[keyframes.length - 1];
    return applyKeyframeToState(baseState, last, last, 1);
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const scaled = clamped * (keyframes.length - 1);
  const idx = Math.min(keyframes.length - 2, Math.floor(scaled));
  const alpha = scaled - idx;
  return applyKeyframeToState(baseState, keyframes[idx], keyframes[idx + 1], alpha);
}

function applyKeyframeToState(
  base: GameState,
  a: PlaybackKeyframe,
  b: PlaybackKeyframe,
  alpha: number
): GameState {
  const bUnitsById = new Map(b.units.map((u) => [u.id, u]));
  const interpUnits: UnitState[] = a.units.map((ua) => {
    const ub = bUnitsById.get(ua.id);
    const x = ub ? lerp(ua.x, ub.x, alpha) : ua.x;
    const y = ub ? lerp(ua.y, ub.y, alpha) : ua.y;
    const hp = ub ? Math.round(lerp(ua.hp, ub.hp, alpha)) : ua.hp;
    return {
      id: ua.id,
      owner: ua.owner,
      card: ua.card,
      lane: ua.lane,
      x,
      y,
      hp,
      maxHp: ua.maxHp,
      damage: 0,
      range: 0,
      speed: 0,
      attackCooldown: 0,
      cooldownRemaining: 0,
      radius: ua.radius,
      targetsOnlyBuildings: ua.card === 'Golem',
      crossedBridge: false,
      hitFlash: ub ? Math.max(ua.hitFlash, ub.hitFlash) : ua.hitFlash,
    };
  });

  // Incluir unidades recién aparecidas en b
  const aIds = new Set(a.units.map((u) => u.id));
  if (alpha > 0.1) {
    for (const ub of b.units) {
      if (!aIds.has(ub.id)) {
        interpUnits.push({
          id: ub.id,
          owner: ub.owner,
          card: ub.card,
          lane: ub.lane,
          x: ub.x,
          y: ub.y,
          hp: ub.hp,
          maxHp: ub.maxHp,
          damage: 0,
          range: 0,
          speed: 0,
          attackCooldown: 0,
          cooldownRemaining: 0,
          radius: ub.radius,
          targetsOnlyBuildings: ub.card === 'Golem',
          crossedBridge: false,
          hitFlash: ub.hitFlash,
        });
      }
    }
  }

  const bProjById = new Map(b.projectiles.map((p) => [p.id, p]));
  const interpProjectiles = a.projectiles.map((pa) => {
    const pb = bProjById.get(pa.id);
    return pb
      ? { ...pa, x: lerp(pa.x, pb.x, alpha), y: lerp(pa.y, pb.y, alpha) }
      : pa;
  });

  const activeFrame = alpha >= 0.5 ? b : a;
  const redTopHp = Math.round(lerp(a.towerHp.redTop, b.towerHp.redTop, alpha));
  const redBottomHp = Math.round(lerp(a.towerHp.redBottom, b.towerHp.redBottom, alpha));
  const redMainHp = Math.round(lerp(a.towerHp.redMain, b.towerHp.redMain, alpha));
  const blueTopHp = Math.round(lerp(a.towerHp.blueTop, b.towerHp.blueTop, alpha));
  const blueBottomHp = Math.round(lerp(a.towerHp.blueBottom, b.towerHp.blueBottom, alpha));
  const blueMainHp = Math.round(lerp(a.towerHp.blueMain, b.towerHp.blueMain, alpha));

  const isFinished = base.status === 'finished' && alpha >= 0.99;

  return {
    ...base,
    status: isFinished ? 'finished' : 'running',
    timeRemainingSec: lerp(a.timeRemainingSec, b.timeRemainingSec, alpha),
    elapsedSec: lerp(a.elapsedSec, b.elapsedSec, alpha),
    agents: {
      red: {
        ...base.agents.red,
        elixir: lerp(a.redElixir, b.redElixir, alpha),
        towers: {
          topDefense: { ...base.agents.red.towers.topDefense, hp: redTopHp, alive: redTopHp > 0 },
          bottomDefense: { ...base.agents.red.towers.bottomDefense, hp: redBottomHp, alive: redBottomHp > 0 },
          main: { ...base.agents.red.towers.main, hp: redMainHp, alive: redMainHp > 0 },
        },
      },
      blue: {
        ...base.agents.blue,
        elixir: lerp(a.blueElixir, b.blueElixir, alpha),
        towers: {
          topDefense: { ...base.agents.blue.towers.topDefense, hp: blueTopHp, alive: blueTopHp > 0 },
          bottomDefense: { ...base.agents.blue.towers.bottomDefense, hp: blueBottomHp, alive: blueBottomHp > 0 },
          main: { ...base.agents.blue.towers.main, hp: blueMainHp, alive: blueMainHp > 0 },
        },
      },
    },
    units: interpUnits,
    projectiles: interpProjectiles,
    spellEffects: activeFrame.spellEffects,
    damagePopups: activeFrame.damagePopups,
  };
}

export const WatchRunPage: React.FC<Props> = ({ runId }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<CanvasRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new CanvasRenderer();
  }

  const baseStateRef = useRef<GameState | null>(null);
  const keyframesRef = useRef<PlaybackKeyframe[]>([]);
  const playbackStartMsRef = useRef<number>(0);
  const lastTurnRef = useRef<number>(-1);

  const [hudState, setHudState] = useState<GameState | null>(null);
  const [turn, setTurn] = useState<number>(0);
  const [lastEvent, setLastEvent] = useState<string>('Esperando jugada del agente de Byte...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Polling incondicional cada 900ms (nunca pausado por document.hidden dentro del iframe)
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
        const data = (await res.json()) as WatchApiResponse;
        if (!active || !data.gameState) return;

        baseStateRef.current = data.gameState;
        setTurn(data.turn ?? 0);
        if (data.lastEvent) setLastEvent(data.lastEvent);
        setErrorMsg(null);

        if (data.turn !== lastTurnRef.current) {
          lastTurnRef.current = data.turn;
          keyframesRef.current = data.keyframes ?? [];
          playbackStartMsRef.current = performance.now();
          if (keyframesRef.current.length <= 1) {
            setHudState(data.gameState);
          }
        } else if (!hudState) {
          setHudState(data.gameState);
        }
      } catch {
        if (active) {
          setErrorMsg('Conectando con la transmisión en vivo...');
        }
      }
    };

    fetchWatchState();
    const timer = window.setInterval(fetchWatchState, 900);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [runId]);

  // Renderizado fluido a 60 FPS interpolando los keyframes del último turno
  useEffect(() => {
    let rafId = 0;
    let lastHudSync = 0;

    const renderLoop = (now: number) => {
      const canvas = canvasRef.current;
      const base = baseStateRef.current;
      if (canvas && base) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const kfs = keyframesRef.current;
          const progress =
            kfs.length > 1
              ? Math.min(1, (now - playbackStartMsRef.current) / PLAYBACK_DURATION_MS)
              : 1;
          const frameState = interpolateFrameState(base, kfs, progress);
          rendererRef.current!.render(ctx, frameState, now);

          if (now - lastHudSync >= 100 || progress >= 1) {
            lastHudSync = now;
            setHudState(frameState);
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const redElixirPct = hudState
    ? Math.min(100, (hudState.agents.red.elixir / hudState.agents.red.maxElixir) * 100)
    : 50;
  const blueElixirPct = hudState
    ? Math.min(100, (hudState.agents.blue.elixir / hudState.agents.blue.maxElixir) * 100)
    : 50;

  return (
    <div className="min-h-screen bg-[#090d16] p-2.5 text-slate-100 sm:p-3">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-2">
        {/* HUD Superior Compacto (libre del avatar 3D abajo a la izquierda) */}
        <header className="rounded-xl border border-slate-800 bg-slate-900/95 px-3 py-2 shadow-lg">
          <div className="grid grid-cols-1 items-center gap-2 md:grid-cols-12">
            {/* Agente Rojo + Elixir */}
            <div className="flex flex-col gap-1 md:col-span-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-rose-400">
                  {hudState?.agents.red.name ?? 'Agente Rojo (Byte AI)'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-bold text-fuchsia-300">
                  <Zap className="h-3 w-3 text-fuchsia-400" />
                  {hudState ? hudState.agents.red.elixir.toFixed(1) : '5.0'}/10
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-400 transition-all duration-75"
                  style={{ width: `${redElixirPct}%` }}
                />
              </div>
            </div>

            {/* Marcador Central + Reloj */}
            <div className="flex items-center justify-center gap-4 md:col-span-4">
              <span className="font-mono text-2xl font-black text-rose-500">
                {hudState?.agents.red.towersDestroyed ?? 0}
              </span>
              <div className="flex flex-col items-center border-x border-slate-800 px-3">
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
                  <Radio
                    className={`h-2.5 w-2.5 ${
                      hudState?.status === 'running' ? 'text-rose-400 animate-pulse' : 'text-amber-400'
                    }`}
                  />
                  Turno {turn}
                </span>
                <span className="font-mono text-xl font-black text-white">
                  {hudState ? formatClock(hudState.timeRemainingSec) : '02:00'}
                </span>
              </div>
              <span className="font-mono text-2xl font-black text-blue-500">
                {hudState?.agents.blue.towersDestroyed ?? 0}
              </span>
            </div>

            {/* Agente Azul + Elixir */}
            <div className="flex flex-col gap-1 md:col-span-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 font-mono font-bold text-fuchsia-300">
                  <Zap className="h-3 w-3 text-fuchsia-400" />
                  {hudState ? hudState.agents.blue.elixir.toFixed(1) : '5.0'}/10
                </span>
                <span className="font-bold text-blue-400">
                  {hudState?.agents.blue.name ?? 'Byte-Sentinel'}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-75"
                  style={{ width: `${blueElixirPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Ticker de última jugada */}
          <div className="mt-1.5 flex items-center justify-between border-t border-slate-800/80 pt-1 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-300">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              {lastEvent}
            </span>
            <span className="hidden font-mono text-[10px] text-slate-500 sm:inline">
              {runId} • 5.0s/turno
            </span>
          </div>
        </header>

        {errorMsg && !hudState && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-6 text-center text-sm text-amber-200">
            {errorMsg}
          </div>
        )}

        {/* Arena 100% limpia y a pantalla completa (sin paneles laterales que tapen o achiquen) */}
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-2xl">
          <canvas
            ref={canvasRef}
            width={ARENA_WIDTH}
            height={ARENA_HEIGHT}
            className="block h-auto w-full"
          />
        </div>
      </div>
    </div>
  );
};
