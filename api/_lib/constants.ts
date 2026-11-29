export type AgentId = 'red' | 'blue';
export type CardName = 'Golem' | 'Arquero' | 'Enjambre' | 'Bola de Fuego';
export type Lane = 'top' | 'bottom';
export type TowerRole = 'defense_top' | 'defense_bottom' | 'main';
export type WinReason =
  | 'main_tower_destroyed'
  | 'time_more_towers'
  | 'time_more_hp'
  | 'draw'
  | null;

export interface CardDefinition {
  name: CardName;
  cost: number;
  type: 'unit' | 'spell';
  spawnCount: number;
  hp: number;
  damage: number;
  range: number;
  speed: number;
  attackCooldown: number;
  radius: number;
  targetsOnlyBuildings: boolean;
  spellRadius?: number;
  towerDamage?: number;
  roleSummary: string;
}

export interface TowerState {
  id: string;
  owner: AgentId;
  role: TowerRole;
  lane: Lane | 'center';
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  range: number;
  damage: number;
  attackCooldown: number;
  cooldownRemaining: number;
  radius: number;
}

export interface UnitState {
  id: string;
  owner: AgentId;
  card: CardName;
  lane: Lane;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  attackCooldown: number;
  cooldownRemaining: number;
  radius: number;
  targetsOnlyBuildings: boolean;
  crossedBridge: boolean;
  hitFlash: number;
}

export interface ProjectileState {
  id: string;
  owner: AgentId;
  x: number;
  y: number;
  targetId: string;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  color: string;
  radius: number;
}

export interface SpellEffectState {
  id: string;
  owner: AgentId;
  card: 'Bola de Fuego';
  x: number;
  y: number;
  radius: number;
  age: number;
  duration: number;
}

export interface DamagePopupState {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface ActionRecord {
  id: string;
  timestampSec: number;
  agentId: AgentId;
  cardName: CardName;
  lane: Lane;
  source: 'demo-bot' | 'external-agent' | 'manual-ui';
  reason?: string;
}

export interface LogEntry {
  id: string;
  timeLabel: string;
  category: 'agent-red' | 'agent-blue' | 'combat' | 'solana' | 'system';
  message: string;
}

export const ARENA_WIDTH = 960;
export const ARENA_HEIGHT = 540;
export const RIVER_X = ARENA_WIDTH / 2;
export const RIVER_HALF_WIDTH = 26;
export const BRIDGE_Y: Record<Lane, number> = { top: 192, bottom: 348 };
export const BRIDGE_HALF_HEIGHT = 36;
export const MATCH_DURATION_SEC = 120;
export const MAX_ELIXIR = 10;
export const STARTING_ELIXIR = 5;
export const ELIXIR_REGEN_PER_SEC = 0.5;

export const TOWER_BLUEPRINTS: Record<
  AgentId,
  Array<{
    role: TowerRole;
    lane: Lane | 'center';
    x: number;
    y: number;
    maxHp: number;
    range: number;
    damage: number;
    attackCooldown: number;
    radius: number;
  }>
> = {
  red: [
    { role: 'defense_top', lane: 'top', x: 225, y: BRIDGE_Y.top, maxHp: 1200, range: 175, damage: 52, attackCooldown: 1.0, radius: 26 },
    { role: 'defense_bottom', lane: 'bottom', x: 225, y: BRIDGE_Y.bottom, maxHp: 1200, range: 175, damage: 52, attackCooldown: 1.0, radius: 26 },
    { role: 'main', lane: 'center', x: 92, y: ARENA_HEIGHT / 2, maxHp: 2400, range: 195, damage: 74, attackCooldown: 0.95, radius: 34 },
  ],
  blue: [
    { role: 'defense_top', lane: 'top', x: ARENA_WIDTH - 225, y: BRIDGE_Y.top, maxHp: 1200, range: 175, damage: 52, attackCooldown: 1.0, radius: 26 },
    { role: 'defense_bottom', lane: 'bottom', x: ARENA_WIDTH - 225, y: BRIDGE_Y.bottom, maxHp: 1200, range: 175, damage: 52, attackCooldown: 1.0, radius: 26 },
    { role: 'main', lane: 'center', x: ARENA_WIDTH - 92, y: ARENA_HEIGHT / 2, maxHp: 2400, range: 195, damage: 74, attackCooldown: 0.95, radius: 34 },
  ],
};

export function getSpawnPosition(owner: AgentId, lane: Lane): { x: number; y: number } {
  return {
    x: owner === 'red' ? 305 : ARENA_WIDTH - 305,
    y: BRIDGE_Y[lane],
  };
}

export const CARDS: Record<CardName, CardDefinition> = {
  Golem: {
    name: 'Golem',
    cost: 5,
    type: 'unit',
    spawnCount: 1,
    hp: 1150,
    damage: 145,
    range: 34,
    speed: 38,
    attackCooldown: 1.5,
    radius: 19,
    targetsOnlyBuildings: true,
    roleSummary: 'Tanque lento con alta vida; ignora tropas y ataca directo a las torres.',
  },
  Arquero: {
    name: 'Arquero',
    cost: 3,
    type: 'unit',
    spawnCount: 1,
    hp: 340,
    damage: 58,
    range: 155,
    speed: 66,
    attackCooldown: 0.9,
    radius: 12,
    targetsOnlyBuildings: false,
    roleSummary: 'Unidad a distancia de rango medio con daño constante.',
  },
  Enjambre: {
    name: 'Enjambre',
    cost: 2,
    type: 'unit',
    spawnCount: 3,
    hp: 115,
    damage: 34,
    range: 24,
    speed: 118,
    attackCooldown: 0.65,
    radius: 9,
    targetsOnlyBuildings: false,
    roleSummary: 'Despliega 3 unidades rápidas con poca vida; ideal para rodear tanques.',
  },
  'Bola de Fuego': {
    name: 'Bola de Fuego',
    cost: 4,
    type: 'spell',
    spawnCount: 0,
    hp: 0,
    damage: 270,
    towerDamage: 165,
    range: 0,
    speed: 0,
    attackCooldown: 0,
    radius: 0,
    spellRadius: 96,
    targetsOnlyBuildings: false,
    roleSummary: 'Hechizo instantáneo de daño en área en el carril seleccionado.',
  },
};

export const CARD_LIST: CardDefinition[] = [
  CARDS.Golem,
  CARDS.Arquero,
  CARDS.Enjambre,
  CARDS['Bola de Fuego'],
];

const CARD_ALIASES: Record<string, CardName> = {
  golem: 'Golem',
  arquero: 'Arquero',
  archer: 'Arquero',
  enjambre: 'Enjambre',
  swarm: 'Enjambre',
  'bola de fuego': 'Bola de Fuego',
  bola_de_fuego: 'Bola de Fuego',
  boladefuego: 'Bola de Fuego',
  fireball: 'Bola de Fuego',
};

const LANE_ALIASES: Record<string, Lane> = {
  top: 'top',
  superior: 'top',
  left: 'top',
  izquierdo: 'top',
  izquierda: 'top',
  arriba: 'top',
  bottom: 'bottom',
  inferior: 'bottom',
  right: 'bottom',
  derecho: 'bottom',
  derecha: 'bottom',
  abajo: 'bottom',
};

export function normalizeCardName(raw: string): CardName | null {
  return CARD_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function normalizeLane(raw: string): Lane | null {
  return LANE_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function formatClock(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
