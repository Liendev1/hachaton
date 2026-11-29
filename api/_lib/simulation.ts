import {
  ARENA_HEIGHT,
  ActionRecord,
  AgentId,
  BRIDGE_HALF_HEIGHT,
  BRIDGE_Y,
  CARDS,
  CARD_LIST,
  CardName,
  DamagePopupState,
  ELIXIR_REGEN_PER_SEC,
  Lane,
  LogEntry,
  MATCH_DURATION_SEC,
  MAX_ELIXIR,
  ProjectileState,
  RIVER_HALF_WIDTH,
  RIVER_X,
  STARTING_ELIXIR,
  SpellEffectState,
  TOWER_BLUEPRINTS,
  TowerState,
  UnitState,
  WinReason,
  formatClock,
  getSpawnPosition,
  normalizeCardName,
  normalizeLane,
} from './constants.js';

export type ApiRunStatus = 'running' | 'finished' | 'abandoned';

export interface PlaybackKeyframe {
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
    owner: AgentId;
    card: CardName;
    lane: Lane;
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

export interface PersistedRun {
  runId: string;
  agentName: string;
  status: ApiRunStatus;
  winner: AgentId | 'draw' | null;
  winReason: WinReason;
  turn: number;
  elapsedSec: number;
  idCounter: number;
  lastBlueDecisionAt: number;
  lastEvent: string;
  agents: {
    red: {
      elixir: number;
      towers: {
        topDefense: TowerState;
        bottomDefense: TowerState;
        main: TowerState;
      };
    };
    blue: {
      elixir: number;
      towers: {
        topDefense: TowerState;
        bottomDefense: TowerState;
        main: TowerState;
      };
    };
  };
  units: UnitState[];
  projectiles: ProjectileState[];
  spellEffects: SpellEffectState[];
  damagePopups: DamagePopupState[];
  recentActions: ActionRecord[];
  logs: LogEntry[];
  lastTurnKeyframes: PlaybackKeyframe[];
  updatedAt: string;
}

const STEP_DURATION_SEC = 5.0;
const SUB_STEPS = 100; // 100 x 0.05s = 5.0s por turno táctico (+2.5 elixir)
const KEYFRAME_INTERVAL = 9; // ~12 keyframes suaves por turno

function createSideTowers(owner: AgentId) {
  const blueprints = TOWER_BLUEPRINTS[owner];
  const make = (role: 'defense_top' | 'defense_bottom' | 'main'): TowerState => {
    const bp = blueprints.find((b) => b.role === role)!;
    return {
      id: `${owner}-${role}`,
      owner,
      role: bp.role,
      lane: bp.lane,
      x: bp.x,
      y: bp.y,
      hp: bp.maxHp,
      maxHp: bp.maxHp,
      alive: true,
      range: bp.range,
      damage: bp.damage,
      attackCooldown: bp.attackCooldown,
      cooldownRemaining: 0,
      radius: bp.radius,
    };
  };

  return {
    topDefense: make('defense_top'),
    bottomDefense: make('defense_bottom'),
    main: make('main'),
  };
}

function captureKeyframe(run: PersistedRun): PlaybackKeyframe {
  return {
    elapsedSec: Number(run.elapsedSec.toFixed(2)),
    timeRemainingSec: Number(Math.max(0, MATCH_DURATION_SEC - run.elapsedSec).toFixed(2)),
    redElixir: Number(run.agents.red.elixir.toFixed(2)),
    blueElixir: Number(run.agents.blue.elixir.toFixed(2)),
    towerHp: {
      redTop: Math.ceil(run.agents.red.towers.topDefense.hp),
      redBottom: Math.ceil(run.agents.red.towers.bottomDefense.hp),
      redMain: Math.ceil(run.agents.red.towers.main.hp),
      blueTop: Math.ceil(run.agents.blue.towers.topDefense.hp),
      blueBottom: Math.ceil(run.agents.blue.towers.bottomDefense.hp),
      blueMain: Math.ceil(run.agents.blue.towers.main.hp),
    },
    units: run.units.map((u) => ({
      id: u.id,
      owner: u.owner,
      card: u.card,
      lane: u.lane,
      x: Number(u.x.toFixed(1)),
      y: Number(u.y.toFixed(1)),
      hp: Math.ceil(u.hp),
      maxHp: u.maxHp,
      radius: u.radius,
      hitFlash: Number(u.hitFlash.toFixed(2)),
    })),
    projectiles: run.projectiles.map((p) => ({
      ...p,
      x: Number(p.x.toFixed(1)),
      y: Number(p.y.toFixed(1)),
    })),
    spellEffects: run.spellEffects.map((fx) => ({
      ...fx,
      age: Number(fx.age.toFixed(2)),
    })),
    damagePopups: run.damagePopups.map((d) => ({
      ...d,
      age: Number(d.age.toFixed(2)),
    })),
  };
}

export function createInitialRun(runId: string, agentName: string): PersistedRun {
  const cleanName = agentName.trim() || 'Byte-Agent';
  const run: PersistedRun = {
    runId,
    agentName: cleanName,
    status: 'running',
    winner: null,
    winReason: null,
    turn: 0,
    elapsedSec: 0,
    idCounter: 1,
    lastBlueDecisionAt: -1.25,
    lastEvent: `Battle started! ${cleanName} (Red) vs Byte-Sentinel (Blue).`,
    agents: {
      red: {
        elixir: STARTING_ELIXIR,
        towers: createSideTowers('red'),
      },
      blue: {
        elixir: STARTING_ELIXIR,
        towers: createSideTowers('blue'),
      },
    },
    units: [],
    projectiles: [],
    spellEffects: [],
    damagePopups: [],
    recentActions: [],
    logs: [
      {
        id: `log-start-${runId}`,
        timeLabel: '02:00',
        category: 'system',
        message: `Partida Byte Arena iniciada [${runId}] — ${cleanName} (Rojo) vs Byte-Sentinel (Azul).`,
      },
    ],
    lastTurnKeyframes: [],
    updatedAt: new Date().toISOString(),
  };
  run.lastTurnKeyframes = [captureKeyframe(run)];
  return run;
}

function addLog(run: PersistedRun, category: LogEntry['category'], message: string): void {
  const timeLabel = formatClock(Math.max(0, MATCH_DURATION_SEC - run.elapsedSec));
  run.logs = [
    {
      id: `log-${run.idCounter++}`,
      timeLabel,
      category,
      message,
    },
    ...run.logs,
  ].slice(0, 60);
}

function addDamagePopup(run: PersistedRun, x: number, y: number, text: string, color: string): void {
  if (run.damagePopups.length >= 24) return;
  run.damagePopups.push({
    id: `pop-${run.idCounter++}`,
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
    text,
    color,
    age: 0,
    duration: 0.7,
  });
}

function getAliveTowers(run: PersistedRun, owner: AgentId): TowerState[] {
  const t = run.agents[owner].towers;
  return [t.topDefense, t.bottomDefense, t.main].filter((tower) => tower.alive);
}

function getLaneTargetTower(run: PersistedRun, enemyId: AgentId, lane: Lane): TowerState {
  const t = run.agents[enemyId].towers;
  const laneTower = lane === 'top' ? t.topDefense : t.bottomDefense;
  return laneTower.alive ? laneTower : t.main;
}

function findTowerById(run: PersistedRun, id: string): TowerState | null {
  const all = [
    run.agents.red.towers.topDefense,
    run.agents.red.towers.bottomDefense,
    run.agents.red.towers.main,
    run.agents.blue.towers.topDefense,
    run.agents.blue.towers.bottomDefense,
    run.agents.blue.towers.main,
  ];
  return all.find((t) => t.id === id) ?? null;
}

function findClosestUnit(
  run: PersistedRun,
  x: number,
  y: number,
  owner: AgentId,
  maxDist: number,
  preferredLane?: Lane
): UnitState | null {
  let best: UnitState | null = null;
  let bestDist = Infinity;

  for (const u of run.units) {
    if (u.owner !== owner || u.hp <= 0) continue;
    if (preferredLane && u.lane !== preferredLane && Math.abs(u.y - y) > 120) continue;
    const d = Math.hypot(u.x - x, u.y - y) - u.radius;
    if (d <= maxDist && d < bestDist) {
      best = u;
      bestDist = d;
    }
  }
  return best;
}

function damageTower(run: PersistedRun, tower: TowerState, amount: number): void {
  if (!tower.alive) return;
  tower.hp = Math.max(0, tower.hp - amount);
  addDamagePopup(run, tower.x, tower.y - tower.radius - 8, `-${amount}`, '#fbbf24');
  if (tower.hp <= 0) {
    tower.alive = false;
    const ownerLabel = tower.owner === 'red' ? 'Red' : 'Blue';
    const roleLabel =
      tower.role === 'main'
        ? 'MAIN CORE TOWER'
        : tower.role === 'defense_top'
          ? 'Top Defense Tower'
          : 'Bottom Defense Tower';
    run.lastEvent = `${ownerLabel} ${roleLabel} destroyed!`;
    addLog(run, 'combat', `¡${roleLabel} del Agente ${ownerLabel === 'Red' ? 'Rojo' : 'Azul'} DESTRUIDA!`);
  }
}

function castCard(
  run: PersistedRun,
  owner: AgentId,
  cardName: CardName,
  lane: Lane,
  source: 'external-agent' | 'demo-bot',
  reason?: string
): void {
  const card = CARDS[cardName];
  run.agents[owner].elixir -= card.cost;

  if (card.type === 'spell') {
    const radius = card.spellRadius ?? 96;
    const enemyId: AgentId = owner === 'red' ? 'blue' : 'red';
    const enemyUnitsInLane = run.units.filter(
      (u) => u.owner === enemyId && u.lane === lane && u.hp > 0
    );

    let targetX: number;
    let targetY: number;

    if (enemyUnitsInLane.length > 0) {
      const sorted = [...enemyUnitsInLane].sort((a, b) => (owner === 'red' ? a.x - b.x : b.x - a.x));
      const anchor = sorted[0];
      const cluster = enemyUnitsInLane.filter((u) => Math.hypot(u.x - anchor.x, u.y - anchor.y) <= radius);
      targetX = cluster.reduce((sum, u) => sum + u.x, 0) / cluster.length;
      targetY = cluster.reduce((sum, u) => sum + u.y, 0) / cluster.length;
    } else {
      const targetTower = getLaneTargetTower(run, enemyId, lane);
      targetX = targetTower.x;
      targetY = targetTower.y;
    }

    let unitsHit = 0;
    for (const unit of run.units) {
      if (unit.owner !== enemyId) continue;
      if (Math.hypot(unit.x - targetX, unit.y - targetY) <= radius + unit.radius) {
        unit.hp -= card.damage;
        unit.hitFlash = 0.2;
        addDamagePopup(run, unit.x, unit.y - 16, `-${card.damage}`, '#fbbf24');
        unitsHit++;
      }
    }

    for (const tower of getAliveTowers(run, enemyId)) {
      if (Math.hypot(tower.x - targetX, tower.y - targetY) <= radius + tower.radius) {
        damageTower(run, tower, card.towerDamage ?? 165);
      }
    }

    run.spellEffects.push({
      id: `fx-${run.idCounter++}`,
      owner,
      card: 'Bola de Fuego',
      x: targetX,
      y: targetY,
      radius,
      age: 0,
      duration: 0.75,
    });
    run.units = run.units.filter((u) => u.hp > 0);
    if (unitsHit > 0) {
      addLog(run, 'combat', `Bola de Fuego impactó a ${unitsHit} unidad(es) en ${lane}.`);
    }
  } else {
    const base = getSpawnPosition(owner, lane);
    const offsets =
      card.spawnCount === 3
        ? [
            { dx: 0, dy: -16 },
            { dx: -14, dy: 12 },
            { dx: 14, dy: 12 },
          ]
        : [{ dx: 0, dy: 0 }];

    for (const off of offsets) {
      run.units.push({
        id: `u-${run.idCounter++}`,
        owner,
        card: cardName,
        lane,
        x: base.x + off.dx,
        y: base.y + off.dy,
        hp: card.hp,
        maxHp: card.hp,
        damage: card.damage,
        range: card.range,
        speed: card.speed,
        attackCooldown: card.attackCooldown,
        cooldownRemaining: 0,
        radius: card.radius,
        targetsOnlyBuildings: card.targetsOnlyBuildings,
        crossedBridge: false,
        hitFlash: 0,
      });
    }
  }

  run.recentActions = [
    {
      id: `act-${run.idCounter++}`,
      timestampSec: Number(run.elapsedSec.toFixed(2)),
      agentId: owner,
      cardName,
      lane,
      source,
      reason,
    },
    ...run.recentActions,
  ].slice(0, 20);

  const actorLabel = owner === 'red' ? run.agentName : 'Byte-Sentinel (Azul)';
  addLog(
    run,
    owner === 'red' ? 'agent-red' : 'agent-blue',
    `[${actorLabel}] jugó ${cardName} (${card.cost}⚡) en Carril ${lane === 'top' ? 'Superior' : 'Inferior'}${reason ? ` — ${reason}` : ''}`
  );
}

function decideBlueBotMove(run: PersistedRun): { cardName: CardName; lane: Lane; reason: string } | null {
  if (run.elapsedSec - run.lastBlueDecisionAt < 2.5) return null;

  const elixir = run.agents.blue.elixir;
  const redTop = run.units.filter((u) => u.owner === 'red' && u.lane === 'top');
  const redBottom = run.units.filter((u) => u.owner === 'red' && u.lane === 'bottom');

  const topDanger = redTop.reduce((acc, u) => acc + (u.card === 'Golem' ? 3 : 1) + (u.x > 460 ? 2 : 0), 0);
  const bottomDanger = redBottom.reduce((acc, u) => acc + (u.card === 'Golem' ? 3 : 1) + (u.x > 460 ? 2 : 0), 0);
  const threatLane: Lane | null =
    topDanger === 0 && bottomDanger === 0 ? null : topDanger >= bottomDanger ? 'top' : 'bottom';

  if (threatLane && elixir >= 4) {
    const threats = threatLane === 'top' ? redTop : redBottom;
    if (threats.filter((u) => u.x >= 440).length >= 2) {
      return { cardName: 'Bola de Fuego', lane: threatLane, reason: 'Defensa de área en puente' };
    }
  }

  if (threatLane && elixir >= 2) {
    const threats = threatLane === 'top' ? redTop : redBottom;
    if (threats.some((u) => u.card === 'Golem')) {
      return { cardName: 'Enjambre', lane: threatLane, reason: 'Interceptar Golem con Enjambre' };
    }
  }

  if (threatLane && elixir >= 3) {
    return { cardName: 'Arquero', lane: threatLane, reason: 'Cobertura defensiva con Arquero' };
  }

  if (elixir >= 7.5) {
    const lane: Lane =
      run.agents.red.towers.topDefense.hp <= run.agents.red.towers.bottomDefense.hp ? 'top' : 'bottom';
    return { cardName: 'Golem', lane, reason: 'Contraataque con ventaja de elixir' };
  }

  return null;
}

function stepSubTick(run: PersistedRun, dt: number): void {
  if (run.status !== 'running') return;

  run.elapsedSec += dt;
  run.agents.red.elixir = Math.min(MAX_ELIXIR, run.agents.red.elixir + ELIXIR_REGEN_PER_SEC * dt);
  run.agents.blue.elixir = Math.min(MAX_ELIXIR, run.agents.blue.elixir + ELIXIR_REGEN_PER_SEC * dt);

  const botMove = decideBlueBotMove(run);
  if (botMove) {
    run.lastBlueDecisionAt = run.elapsedSec;
    castCard(run, 'blue', botMove.cardName, botMove.lane, 'demo-bot', botMove.reason);
  }

  // Torres
  (['red', 'blue'] as const).forEach((owner) => {
    const enemyId: AgentId = owner === 'red' ? 'blue' : 'red';
    for (const tower of getAliveTowers(run, owner)) {
      tower.cooldownRemaining = Math.max(0, tower.cooldownRemaining - dt);
      if (tower.cooldownRemaining > 0) continue;
      const target = findClosestUnit(run, tower.x, tower.y, enemyId, tower.range);
      if (!target) continue;
      tower.cooldownRemaining = tower.attackCooldown;
      run.projectiles.push({
        id: `proj-${run.idCounter++}`,
        owner,
        x: tower.x,
        y: tower.y,
        targetId: target.id,
        targetX: target.x,
        targetY: target.y,
        speed: 380,
        damage: tower.damage,
        color: owner === 'red' ? '#fca5a5' : '#93c5fd',
        radius: 4.5,
      });
    }
  });

  // Unidades
  for (const u of run.units) {
    u.hitFlash = Math.max(0, u.hitFlash - dt);
    u.cooldownRemaining = Math.max(0, u.cooldownRemaining - dt);
    if (u.owner === 'red' && u.x >= RIVER_X + RIVER_HALF_WIDTH + 6) u.crossedBridge = true;
    else if (u.owner === 'blue' && u.x <= RIVER_X - RIVER_HALF_WIDTH - 6) u.crossedBridge = true;
  }

  for (const u of run.units) {
    if (u.hp <= 0) continue;
    const enemyId: AgentId = u.owner === 'red' ? 'blue' : 'red';
    const targetTower = getLaneTargetTower(run, enemyId, u.lane);
    const enemyUnit = u.targetsOnlyBuildings
      ? null
      : findClosestUnit(run, u.x, u.y, enemyId, Math.max(u.range + 20, 145), u.lane);

    const target: { kind: 'unit'; obj: UnitState } | { kind: 'tower'; obj: TowerState } =
      enemyUnit ? { kind: 'unit', obj: enemyUnit } : { kind: 'tower', obj: targetTower };

    const dx = target.obj.x - u.x;
    const dy = target.obj.y - u.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= u.range + target.obj.radius) {
      if (u.cooldownRemaining <= 0) {
        u.cooldownRemaining = u.attackCooldown;
        if (u.card === 'Arquero') {
          run.projectiles.push({
            id: `proj-${run.idCounter++}`,
            owner: u.owner,
            x: u.x,
            y: u.y,
            targetId: target.obj.id,
            targetX: target.obj.x,
            targetY: target.obj.y,
            speed: 340,
            damage: u.damage,
            color: u.owner === 'red' ? '#fb7185' : '#38bdf8',
            radius: 3.5,
          });
        } else if (target.kind === 'unit') {
          target.obj.hp -= u.damage;
          target.obj.hitFlash = 0.14;
          addDamagePopup(
            run,
            target.obj.x,
            target.obj.y - 14,
            `-${u.damage}`,
            u.owner === 'red' ? '#fda4af' : '#93c5fd'
          );
        } else {
          damageTower(run, target.obj, u.damage);
        }
      }
    } else {
      const bridgeY = BRIDGE_Y[u.lane];
      let wxTarget = target.obj.x;
      let wyTarget = target.obj.y;
      if (!u.crossedBridge) {
        const pastRiverX = u.owner === 'red' ? RIVER_X + RIVER_HALF_WIDTH + 14 : RIVER_X - RIVER_HALF_WIDTH - 14;
        const approachingRiver =
          u.owner === 'red' ? u.x < RIVER_X - RIVER_HALF_WIDTH : u.x > RIVER_X + RIVER_HALF_WIDTH;
        if (approachingRiver && Math.abs(u.y - bridgeY) > 12) {
          wxTarget = u.owner === 'red' ? RIVER_X - RIVER_HALF_WIDTH : RIVER_X + RIVER_HALF_WIDTH;
          wyTarget = bridgeY;
        } else {
          wxTarget = pastRiverX;
          wyTarget = bridgeY;
        }
      }
      const wx = wxTarget - u.x;
      const wy = wyTarget - u.y;
      const wDist = Math.hypot(wx, wy) || 1;
      u.x += (wx / wDist) * u.speed * dt;
      u.y += (wy / wDist) * u.speed * dt;
    }
  }

  for (let i = 0; i < run.units.length; i++) {
    const a = run.units[i];
    for (let j = i + 1; j < run.units.length; j++) {
      const b = run.units[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius + 2;
      if (dist > 0 && dist < minDist) {
        const overlap = (minDist - dist) * 0.35;
        a.x -= (dx / dist) * overlap;
        a.y -= (dy / dist) * overlap;
        b.x += (dx / dist) * overlap;
        b.y += (dy / dist) * overlap;
      }
    }
    a.x = Math.max(24, Math.min(936, a.x));
    a.y = Math.max(28, Math.min(ARENA_HEIGHT - 28, a.y));
    if (Math.abs(a.x - RIVER_X) <= RIVER_HALF_WIDTH + a.radius) {
      const bridgeY = BRIDGE_Y[a.lane];
      a.y = Math.max(bridgeY - BRIDGE_HALF_HEIGHT + a.radius + 4, Math.min(bridgeY + BRIDGE_HALF_HEIGHT - a.radius - 4, a.y));
    }
  }

  const remaining: ProjectileState[] = [];
  for (const p of run.projectiles) {
    const targetUnit = run.units.find((u) => u.id === p.targetId && u.hp > 0);
    const targetTower = findTowerById(run, p.targetId);
    const live = targetUnit ?? (targetTower && targetTower.alive ? targetTower : null);
    if (live) {
      p.targetX = live.x;
      p.targetY = live.y;
    }
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (dist <= step + 6) {
      if (targetUnit) {
        targetUnit.hp -= p.damage;
        targetUnit.hitFlash = 0.14;
        addDamagePopup(run, targetUnit.x, targetUnit.y - 14, `-${p.damage}`, '#f8fafc');
      } else if (targetTower && targetTower.alive) {
        damageTower(run, targetTower, p.damage);
      }
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      remaining.push(p);
    }
  }
  run.projectiles = remaining;
  run.units = run.units.filter((u) => u.hp > 0);

  for (const fx of run.spellEffects) fx.age += dt;
  run.spellEffects = run.spellEffects.filter((fx) => fx.age < fx.duration);

  for (const pop of run.damagePopups) pop.age += dt;
  run.damagePopups = run.damagePopups.filter((pop) => pop.age < pop.duration);

  const redMainAlive = run.agents.red.towers.main.alive;
  const blueMainAlive = run.agents.blue.towers.main.alive;
  if (!redMainAlive || !blueMainAlive) {
    run.status = 'finished';
    run.winner = !redMainAlive && !blueMainAlive ? 'draw' : blueMainAlive ? 'blue' : 'red';
    run.winReason = run.winner === 'draw' ? 'draw' : 'main_tower_destroyed';
    run.lastEvent = `Match finished: ${run.winner === 'red' ? run.agentName : 'Byte-Sentinel'} won by destroying Main Core!`;
    addLog(run, 'system', `Partida finalizada (${run.winner}) por destrucción de Torre Principal.`);
  } else if (run.elapsedSec >= MATCH_DURATION_SEC) {
    run.status = 'finished';
    const redDestroyed = [run.agents.blue.towers.topDefense, run.agents.blue.towers.bottomDefense, run.agents.blue.towers.main].filter((t) => !t.alive).length;
    const blueDestroyed = [run.agents.red.towers.topDefense, run.agents.red.towers.bottomDefense, run.agents.red.towers.main].filter((t) => !t.alive).length;
    const redHp = totalHp(run, 'red');
    const blueHp = totalHp(run, 'blue');

    if (redDestroyed !== blueDestroyed) {
      run.winner = redDestroyed > blueDestroyed ? 'red' : 'blue';
      run.winReason = 'time_more_towers';
    } else if (redHp !== blueHp) {
      run.winner = redHp > blueHp ? 'red' : 'blue';
      run.winReason = 'time_more_hp';
    } else {
      run.winner = 'draw';
      run.winReason = 'draw';
    }
    run.lastEvent = `Time expired! Winner: ${run.winner}.`;
    addLog(run, 'system', `Tiempo cumplido (02:00). Ganador: ${run.winner}.`);
  }
}

function totalHp(run: PersistedRun, owner: AgentId): number {
  const t = run.agents[owner].towers;
  return Math.round(Math.max(0, t.topDefense.hp) + Math.max(0, t.bottomDefense.hp) + Math.max(0, t.main.hp));
}

function countDestroyedEnemyTowers(run: PersistedRun, owner: AgentId): number {
  const enemy: AgentId = owner === 'red' ? 'blue' : 'red';
  const t = run.agents[enemy].towers;
  return [t.topDefense, t.bottomDefense, t.main].filter((tw) => !tw.alive).length;
}

export function advanceTurnWithKeyframes(run: PersistedRun): void {
  const dt = STEP_DURATION_SEC / SUB_STEPS;
  const frames: PlaybackKeyframe[] = [captureKeyframe(run)];

  for (let i = 1; i <= SUB_STEPS; i++) {
    if (run.status !== 'running') break;
    stepSubTick(run, dt);
    if (i % KEYFRAME_INTERVAL === 0 || run.status !== 'running') {
      frames.push(captureKeyframe(run));
    }
  }
  frames.push(captureKeyframe(run));

  run.lastTurnKeyframes = frames;
  run.turn += 1;
  run.updatedAt = new Date().toISOString();
}

export function applyPlayAction(
  run: PersistedRun,
  cardRaw: string,
  laneRaw: string
): { ok: true } | { ok: false; statusCode: number; error: string } {
  if (run.status !== 'running') {
    return {
      ok: false,
      statusCode: 400,
      error: `Match is already ${run.status}. No more moves accepted.`,
    };
  }

  const cardName = normalizeCardName(cardRaw || '');
  if (!cardName) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid card "${cardRaw}". Valid cards: Golem, Arquero, Enjambre, Bola de Fuego.`,
    };
  }

  const lane = normalizeLane(laneRaw || '');
  if (!lane) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid lane "${laneRaw}". Valid lanes: top, bottom.`,
    };
  }

  const card = CARDS[cardName];
  if (run.agents.red.elixir < card.cost) {
    return {
      ok: false,
      statusCode: 400,
      error: `Not enough elixir for ${card.name}: costs ${card.cost}, you have ${run.agents.red.elixir.toFixed(2)}. Use wait_turn to regenerate +2.5 elixir or play a cheaper card.`,
    };
  }

  castCard(run, 'red', cardName, lane, 'external-agent');
  run.lastEvent = `${run.agentName} played ${cardName} on ${lane} lane.`;
  advanceTurnWithKeyframes(run);

  return { ok: true };
}

export function applyWaitAction(run: PersistedRun): { ok: true } | { ok: false; statusCode: number; error: string } {
  if (run.status !== 'running') {
    return {
      ok: false,
      statusCode: 400,
      error: `Match is already ${run.status}.`,
    };
  }
  run.lastEvent = `${run.agentName} waited 5.0s to regenerate +2.5 elixir.`;
  addLog(run, 'agent-red', `[${run.agentName}] esperó 5.0s para regenerar +2.5 elixir.`);
  advanceTurnWithKeyframes(run);
  return { ok: true };
}

export function applyQuitAction(run: PersistedRun): void {
  if (run.status === 'running') {
    run.status = 'abandoned';
    run.winner = 'blue';
    run.winReason = 'draw';
    run.turn += 1;
    run.lastEvent = `${run.agentName} forfeited the match.`;
    addLog(run, 'system', `${run.agentName} abandonó la partida.`);
    run.lastTurnKeyframes = [captureKeyframe(run)];
    run.updatedAt = new Date().toISOString();
  }
}

export function toByteAgentResponse(run: PersistedRun) {
  const redDestroyed = countDestroyedEnemyTowers(run, 'red');
  const blueDestroyed = countDestroyedEnemyTowers(run, 'blue');
  const redHp = totalHp(run, 'red');
  const blueHp = totalHp(run, 'blue');
  const score = Math.max(
    0,
    redDestroyed * 1000 + Math.round((4800 - blueHp) * 0.25) + (run.winner === 'red' ? 1500 : 0)
  );

  const affordableCards = CARD_LIST.filter((c) => run.agents.red.elixir >= c.cost).map((c) => c.name);

  return {
    runId: run.runId,
    agentName: run.agentName,
    status: run.status,
    turn: run.turn,
    elapsedSec: Number(run.elapsedSec.toFixed(2)),
    timeRemainingSec: Number(Math.max(0, MATCH_DURATION_SEC - run.elapsedSec).toFixed(2)),
    agentWon: run.status === 'running' ? null : run.winner === 'red',
    score,
    winner: run.winner,
    winReason: run.winReason,
    lastEvent: run.lastEvent,
    you: {
      side: 'red',
      elixir: Number(run.agents.red.elixir.toFixed(2)),
      maxElixir: MAX_ELIXIR,
      affordableCards,
      towersDestroyed: redDestroyed,
      totalTowerHp: redHp,
      towers: {
        topDefense: { hp: Math.ceil(run.agents.red.towers.topDefense.hp), maxHp: 1200, alive: run.agents.red.towers.topDefense.alive },
        bottomDefense: { hp: Math.ceil(run.agents.red.towers.bottomDefense.hp), maxHp: 1200, alive: run.agents.red.towers.bottomDefense.alive },
        main: { hp: Math.ceil(run.agents.red.towers.main.hp), maxHp: 2400, alive: run.agents.red.towers.main.alive },
      },
    },
    enemy: {
      side: 'blue',
      elixir: Number(run.agents.blue.elixir.toFixed(2)),
      towersDestroyed: blueDestroyed,
      totalTowerHp: blueHp,
      towers: {
        topDefense: { hp: Math.ceil(run.agents.blue.towers.topDefense.hp), maxHp: 1200, alive: run.agents.blue.towers.topDefense.alive },
        bottomDefense: { hp: Math.ceil(run.agents.blue.towers.bottomDefense.hp), maxHp: 1200, alive: run.agents.blue.towers.bottomDefense.alive },
        main: { hp: Math.ceil(run.agents.blue.towers.main.hp), maxHp: 2400, alive: run.agents.blue.towers.main.alive },
      },
    },
    activeUnits: run.units.slice(0, 24).map((u) => ({
      owner: u.owner === 'red' ? 'you' : 'enemy',
      card: u.card,
      lane: u.lane,
      hp: Math.ceil(u.hp),
      maxHp: u.maxHp,
      x: Math.round(u.x),
      zone: u.x < RIVER_X - 30 ? 'red_half' : u.x > RIVER_X + 30 ? 'blue_half' : 'bridge',
    })),
    cardCosts: {
      Golem: 5,
      Arquero: 3,
      Enjambre: 2,
      'Bola de Fuego': 4,
    },
  };
}

export function toSpectatorPayload(run: PersistedRun): {
  turn: number;
  lastEvent: string;
  gameState: Record<string, unknown>;
  keyframes: PlaybackKeyframe[];
  logs: LogEntry[];
} {
  const redDestroyed = countDestroyedEnemyTowers(run, 'red');
  const blueDestroyed = countDestroyedEnemyTowers(run, 'blue');

  const gameState = {
    matchId: run.runId,
    status: run.status === 'running' ? 'running' : 'finished',
    winner: run.winner,
    winReason: run.winReason,
    matchDurationSec: MATCH_DURATION_SEC,
    elapsedSec: Number(run.elapsedSec.toFixed(2)),
    timeRemainingSec: Number(Math.max(0, MATCH_DURATION_SEC - run.elapsedSec).toFixed(2)),
    demoBotsEnabled: false,
    agents: {
      red: {
        id: 'red',
        name: `${run.agentName} (Byte AI)`,
        elixir: Number(run.agents.red.elixir.toFixed(2)),
        maxElixir: MAX_ELIXIR,
        actionCooldownRemainingSec: 0,
        towersDestroyed: redDestroyed,
        totalTowerHp: totalHp(run, 'red'),
        towers: run.agents.red.towers,
      },
      blue: {
        id: 'blue',
        name: 'Byte-Sentinel (Defensor)',
        elixir: Number(run.agents.blue.elixir.toFixed(2)),
        maxElixir: MAX_ELIXIR,
        actionCooldownRemainingSec: 0,
        towersDestroyed: blueDestroyed,
        totalTowerHp: totalHp(run, 'blue'),
        towers: run.agents.blue.towers,
      },
    },
    units: run.units,
    projectiles: run.projectiles,
    spellEffects: run.spellEffects,
    damagePopups: run.damagePopups,
    recentActions: run.recentActions,
    cards: CARD_LIST,
  };

  return {
    turn: run.turn,
    lastEvent: run.lastEvent,
    gameState,
    keyframes: run.lastTurnKeyframes ?? [],
    logs: run.logs,
  };
}
