export type AgentId = 'red' | 'blue';

export type CardName = 'Golem' | 'Arquero' | 'Enjambre' | 'Bola de Fuego';

export type Lane = 'top' | 'bottom';

export type TowerRole = 'defense_top' | 'defense_bottom' | 'main';

export type MatchStatus = 'running' | 'finished';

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

export interface AgentSnapshot {
  id: AgentId;
  name: string;
  elixir: number;
  maxElixir: number;
  actionCooldownRemainingSec: number;
  towersDestroyed: number;
  totalTowerHp: number;
  towers: {
    topDefense: TowerState;
    bottomDefense: TowerState;
    main: TowerState;
  };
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

export interface GameState {
  matchId: string;
  status: MatchStatus;
  winner: AgentId | 'draw' | null;
  winReason: WinReason;
  matchDurationSec: number;
  elapsedSec: number;
  timeRemainingSec: number;
  demoBotsEnabled: boolean;
  agents: {
    red: AgentSnapshot;
    blue: AgentSnapshot;
  };
  units: UnitState[];
  projectiles: ProjectileState[];
  spellEffects: SpellEffectState[];
  damagePopups?: DamagePopupState[];
  recentActions: ActionRecord[];
  cards: CardDefinition[];
}

export interface ExecuteActionResult {
  ok: boolean;
  message: string;
  retryAfterMs?: number;
  state: GameState;
}

export interface LogEntry {
  id: string;
  timeLabel: string;
  category: 'agent-red' | 'agent-blue' | 'combat' | 'solana' | 'system';
  message: string;
  txSignature?: string;
  explorerUrl?: string;
}
