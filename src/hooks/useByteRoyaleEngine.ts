import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasRenderer } from '../engine/CanvasRenderer';
import { GameEngine } from '../engine/GameEngine';
import { ExecuteActionResult, GameState, LogEntry } from '../types/game';
import { OnChainResultReceipt } from '../types/solana';
import { sha256Hex } from '../utils/formatters';

declare global {
  interface Window {
    getGameState?: () => GameState;
    executeAgentAction?: (
      agentId: string,
      cardName: string,
      lane: string
    ) => ExecuteActionResult;
  }
}

export function useByteRoyaleEngine(canvasRef: React.RefObject<HTMLCanvasElement>) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [receipt, setReceipt] = useState<OnChainResultReceipt | null>(null);

  const appendLog = useCallback((entry: LogEntry) => {
    setLogs((prev) => [entry, ...prev].slice(0, 80));
  }, []);

  const handleMatchFinish = useCallback(async (finalState: GameState) => {
    const payload = JSON.stringify({
      matchId: finalState.matchId,
      winner: finalState.winner,
      winReason: finalState.winReason,
      redTowersDestroyed: finalState.agents.red.towersDestroyed,
      blueTowersDestroyed: finalState.agents.blue.towersDestroyed,
      elapsedSec: finalState.elapsedSec,
    });
    const digestHex = await sha256Hex(payload);
    setReceipt({
      matchId: finalState.matchId,
      winner: finalState.winner ?? 'draw',
      redTowersDestroyed: finalState.agents.red.towersDestroyed,
      blueTowersDestroyed: finalState.agents.blue.towersDestroyed,
      digestHex,
      recordedAt: new Date().toISOString(),
      status: 'unrecorded',
    });
  }, []);

  const engineRef = useRef<GameEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new GameEngine({
      onLog: appendLog,
      onMatchFinish: handleMatchFinish,
    });
  }

  const rendererRef = useRef<CanvasRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new CanvasRenderer();
  }

  const [gameState, setGameState] = useState<GameState>(() =>
    engineRef.current!.getGameState()
  );

  const executeAction = useCallback(
    (
      agentId: string,
      cardName: string,
      lane: string,
      source: 'external-agent' | 'manual-ui' = 'external-agent'
    ): ExecuteActionResult => {
      const result = engineRef.current!.executeAgentAction(
        agentId,
        cardName,
        lane,
        source
      );
      setGameState(result.state);
      return result;
    },
    []
  );

  const resetMatch = useCallback(() => {
    setReceipt(null);
    engineRef.current!.resetMatch(engineRef.current!.isDemoBotsEnabled());
    setGameState(engineRef.current!.getGameState());
  }, []);

  const toggleDemoBots = useCallback((enabled: boolean) => {
    engineRef.current!.setDemoBotsEnabled(enabled);
    setGameState(engineRef.current!.getGameState());
  }, []);

  // Exponer interfaz global para Agentes de Byte Arena
  useEffect(() => {
    window.getGameState = () => engineRef.current!.getGameState();
    window.executeAgentAction = (agentId: string, cardName: string, lane: string) =>
      executeAction(agentId, cardName, lane, 'external-agent');

    return () => {
      delete window.getGameState;
      delete window.executeAgentAction;
    };
  }, [executeAction]);

  // Bucle de renderizado 60 FPS + sincronización limpia a UI (~15 Hz para no saturar React)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      engineRef.current!.step(dt);
      const snapshot = engineRef.current!.getGameState();

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          rendererRef.current!.render(ctx, snapshot, now);
        }
      }

      if (now - lastUiSync >= 66 || snapshot.status === 'finished') {
        lastUiSync = now;
        setGameState(snapshot);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [canvasRef]);

  return {
    gameState,
    logs,
    receipt,
    setReceipt,
    appendLog,
    executeAction,
    resetMatch,
    toggleDemoBots,
  };
}
