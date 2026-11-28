import { AgentId, Lane, TowerRole } from '../types/game';

export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;

export const RIVER_X = ARENA_WIDTH / 2; // 480
export const RIVER_HALF_WIDTH = 26;

export const BRIDGE_Y: Record<Lane, number> = {
  top: 192,
  bottom: 348,
};
export const BRIDGE_HALF_HEIGHT = 36;

export const MATCH_DURATION_SEC = 120; // 2 minutos por partida
export const MAX_ELIXIR = 10;
export const STARTING_ELIXIR = 5;
export const ELIXIR_REGEN_PER_SEC = 0.5; // +1 cada 2 segundos
export const AGENT_ACTION_COOLDOWN_SEC = 2.5; // Jugadas cada 2.5 segundos

export interface TowerBlueprint {
  role: TowerRole;
  lane: Lane | 'center';
  x: number;
  y: number;
  maxHp: number;
  range: number;
  damage: number;
  attackCooldown: number;
  radius: number;
}

export const TOWER_BLUEPRINTS: Record<AgentId, TowerBlueprint[]> = {
  red: [
    {
      role: 'defense_top',
      lane: 'top',
      x: 225,
      y: BRIDGE_Y.top,
      maxHp: 1200,
      range: 175,
      damage: 52,
      attackCooldown: 1.0,
      radius: 26,
    },
    {
      role: 'defense_bottom',
      lane: 'bottom',
      x: 225,
      y: BRIDGE_Y.bottom,
      maxHp: 1200,
      range: 175,
      damage: 52,
      attackCooldown: 1.0,
      radius: 26,
    },
    {
      role: 'main',
      lane: 'center',
      x: 92,
      y: ARENA_HEIGHT / 2,
      maxHp: 2400,
      range: 195,
      damage: 74,
      attackCooldown: 0.95,
      radius: 34,
    },
  ],
  blue: [
    {
      role: 'defense_top',
      lane: 'top',
      x: ARENA_WIDTH - 225,
      y: BRIDGE_Y.top,
      maxHp: 1200,
      range: 175,
      damage: 52,
      attackCooldown: 1.0,
      radius: 26,
    },
    {
      role: 'defense_bottom',
      lane: 'bottom',
      x: ARENA_WIDTH - 225,
      y: BRIDGE_Y.bottom,
      maxHp: 1200,
      range: 175,
      damage: 52,
      attackCooldown: 1.0,
      radius: 26,
    },
    {
      role: 'main',
      lane: 'center',
      x: ARENA_WIDTH - 92,
      y: ARENA_HEIGHT / 2,
      maxHp: 2400,
      range: 195,
      damage: 74,
      attackCooldown: 0.95,
      radius: 34,
    },
  ],
};

export function getSpawnPosition(owner: AgentId, lane: Lane): { x: number; y: number } {
  return {
    x: owner === 'red' ? 305 : ARENA_WIDTH - 305,
    y: BRIDGE_Y[lane],
  };
}
