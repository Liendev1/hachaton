import {
  AGENT_ACTION_COOLDOWN_SEC,
  ARENA_HEIGHT,
  BRIDGE_HALF_HEIGHT,
  BRIDGE_Y,
  ELIXIR_REGEN_PER_SEC,
  MATCH_DURATION_SEC,
  MAX_ELIXIR,
  RIVER_HALF_WIDTH,
  RIVER_X,
  STARTING_ELIXIR,
  TOWER_BLUEPRINTS,
  getSpawnPosition,
} from '../config/arena';
import { CARDS, CARD_LIST, normalizeCardName, normalizeLane } from '../config/cards';
import {
  ActionRecord,
  AgentId,
  AgentSnapshot,
  CardName,
  DamagePopupState,
  ExecuteActionResult,
  GameState,
  Lane,
  LogEntry,
  MatchStatus,
  ProjectileState,
  SpellEffectState,
  TowerState,
  UnitState,
  WinReason,
} from '../types/game';
import { formatClock } from '../utils/formatters';
import { DemoBotController } from './DemoBotController';

interface InternalAgent {
  id: AgentId;
  name: string;
  elixir: number;
  actionCooldownRemainingSec: number;
  towers: {
    topDefense: TowerState;
    bottomDefense: TowerState;
    main: TowerState;
  };
}

export class GameEngine {
  private matchId = '';
  private status: MatchStatus = 'running';
  private winner: AgentId | 'draw' | null = null;
  private winReason: WinReason = null;
  private elapsedSec = 0;
  private demoBotsEnabled = true;

  private agents!: Record<AgentId, InternalAgent>;
  private units: UnitState[] = [];
  private projectiles: ProjectileState[] = [];
  private spellEffects: SpellEffectState[] = [];
  private damagePopups: DamagePopupState[] = [];
  private recentActions: ActionRecord[] = [];
  private idCounter = 1;

  private readonly demoController = new DemoBotController();
  private readonly onLog?: (entry: LogEntry) => void;
  private readonly onMatchFinish?: (finalState: GameState) => void;

  constructor(options?: {
    onLog?: (entry: LogEntry) => void;
    onMatchFinish?: (finalState: GameState) => void;
  }) {
    this.onLog = options?.onLog;
    this.onMatchFinish = options?.onMatchFinish;
    this.resetMatch(true);
  }

  public resetMatch(demoBotsEnabled = this.demoBotsEnabled): void {
    this.idCounter = 1;
    this.matchId = `BR-${Date.now().toString(36).toUpperCase()}`;
    this.status = 'running';
    this.winner = null;
    this.winReason = null;
    this.elapsedSec = 0;
    this.demoBotsEnabled = demoBotsEnabled;

    this.units = [];
    this.projectiles = [];
    this.spellEffects = [];
    this.damagePopups = [];
    this.recentActions = [];
    this.demoController.reset();

    this.agents = {
      red: this.createInternalAgent('red', 'Agente Rojo (Byte-Aggro)'),
      blue: this.createInternalAgent('blue', 'Agente Azul (Byte-Sentinel)'),
    };

    this.emitLog(
      'system',
      `Nueva partida iniciada [${this.matchId}] — Modo: ${
        this.demoBotsEnabled ? 'Demo Auto-Agentes' : 'Agentes Externos'
      }`
    );
  }

  public setDemoBotsEnabled(enabled: boolean): void {
    this.demoBotsEnabled = enabled;
    this.emitLog(
      'system',
      enabled
        ? 'Modo Demo Auto-Agentes ACTIVADO (Rojo Agresivo vs Azul Defensivo cada 2.5s).'
        : 'Modo Demo Auto-Agentes PAUSADO — esperando jugadas vía window.executeAgentAction().'
    );
  }

  public isDemoBotsEnabled(): boolean {
    return this.demoBotsEnabled;
  }

  public step(rawDt: number): void {
    if (this.status !== 'running') return;

    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.elapsedSec += dt;

    // 1. Regeneración de Elixir (+1 cada 2 segundos = 0.5/s) y reducción de cooldowns
    (['red', 'blue'] as const).forEach((id) => {
      const agent = this.agents[id];
      agent.elixir = Math.min(MAX_ELIXIR, agent.elixir + ELIXIR_REGEN_PER_SEC * dt);
      agent.actionCooldownRemainingSec = Math.max(0, agent.actionCooldownRemainingSec - dt);
    });

    // 2. Demo Auto-Agentes
    if (this.demoBotsEnabled) {
      const snapshot = this.getGameState();
      (['red', 'blue'] as const).forEach((id) => {
        const decision = this.demoController.pickAction(id, snapshot);
        if (decision) {
          this.executeAgentAction(id, decision.cardName, decision.lane, 'demo-bot', decision.reason);
        }
      });
    }

    // 3. Disparo defensivo de Torres
    this.updateTowers(dt);

    // 4. Movimiento, colisión/separación y ataque de Unidades
    this.updateUnits(dt);

    // 5. Proyectiles en vuelo
    this.updateProjectiles(dt);

    // 6. Efectos visuales de hechizos
    this.updateSpellEffects(dt);

    // 7. Verificar fin de partida
    this.evaluateMatchEnd();
  }

  public executeAgentAction(
    agentIdRaw: string,
    cardNameRaw: string,
    laneRaw: string,
    source: 'demo-bot' | 'external-agent' | 'manual-ui' = 'external-agent',
    reason?: string
  ): ExecuteActionResult {
    if (this.status !== 'running') {
      return {
        ok: false,
        message: 'La partida ya finalizó. Reinicia la arena para jugar otra.',
        state: this.getGameState(),
      };
    }

    const agentId = agentIdRaw.trim().toLowerCase() as AgentId;
    if (agentId !== 'red' && agentId !== 'blue') {
      return {
        ok: false,
        message: `agentId inválido "${agentIdRaw}". Valores válidos: "red" | "blue".`,
        state: this.getGameState(),
      };
    }

    const cardName = normalizeCardName(cardNameRaw);
    if (!cardName) {
      return {
        ok: false,
        message: `Carta inválida "${cardNameRaw}". Válidas: Golem, Arquero, Enjambre, Bola de Fuego.`,
        state: this.getGameState(),
      };
    }

    const lane = normalizeLane(laneRaw);
    if (!lane) {
      return {
        ok: false,
        message: `Carril inválido "${laneRaw}". Valores válidos: "top" | "bottom" (o "left"/"right").`,
        state: this.getGameState(),
      };
    }

    const agent = this.agents[agentId];
    if (agent.actionCooldownRemainingSec > 0.01) {
      const retryAfterMs = Math.ceil(agent.actionCooldownRemainingSec * 1000);
      return {
        ok: false,
        message: `Agente ${agentId} en cooldown (${agent.actionCooldownRemainingSec.toFixed(1)}s). Espera la ventana de 2.5s.`,
        retryAfterMs,
        state: this.getGameState(),
      };
    }

    const card = CARDS[cardName];
    if (agent.elixir < card.cost) {
      return {
        ok: false,
        message: `Elixir insuficiente para ${card.name} (costo ${card.cost}, disponible ${agent.elixir.toFixed(1)}).`,
        state: this.getGameState(),
      };
    }

    // Ejecutar jugada válida
    agent.elixir -= card.cost;
    agent.actionCooldownRemainingSec = AGENT_ACTION_COOLDOWN_SEC;

    if (card.type === 'spell') {
      this.castFireball(agentId, lane);
    } else {
      this.spawnCardUnits(agentId, cardName, lane);
    }

    const record: ActionRecord = {
      id: `act-${this.idCounter++}`,
      timestampSec: Number(this.elapsedSec.toFixed(2)),
      agentId,
      cardName,
      lane,
      source,
      reason,
    };

    this.recentActions = [record, ...this.recentActions].slice(0, 20);

    const laneLabel = lane === 'top' ? 'Carril Superior' : 'Carril Inferior';
    const actorTag = agentId === 'red' ? 'AGENTE ROJO' : 'AGENTE AZUL';
    const note = reason ? ` — ${reason}` : '';
    this.emitLog(
      agentId === 'red' ? 'agent-red' : 'agent-blue',
      `[${actorTag}] desplegó ${cardName} (${card.cost}⚡) en ${laneLabel}${note}`
    );

    return {
      ok: true,
      message: `${actorTag} ejecutó ${cardName} en ${lane}.`,
      state: this.getGameState(),
    };
  }

  public getGameState(): GameState {
    return {
      matchId: this.matchId,
      status: this.status,
      winner: this.winner,
      winReason: this.winReason,
      matchDurationSec: MATCH_DURATION_SEC,
      elapsedSec: Number(this.elapsedSec.toFixed(2)),
      timeRemainingSec: Number(Math.max(0, MATCH_DURATION_SEC - this.elapsedSec).toFixed(2)),
      demoBotsEnabled: this.demoBotsEnabled,
      agents: {
        red: this.buildAgentSnapshot('red'),
        blue: this.buildAgentSnapshot('blue'),
      },
      units: this.units.map((u) => ({ ...u })),
      projectiles: this.projectiles.map((p) => ({ ...p })),
      spellEffects: this.spellEffects.map((fx) => ({ ...fx })),
      damagePopups: this.damagePopups.map((d) => ({ ...d })),
      recentActions: this.recentActions.map((a) => ({ ...a })),
      cards: CARD_LIST,
    };
  }

  private createInternalAgent(id: AgentId, name: string): InternalAgent {
    const blueprints = TOWER_BLUEPRINTS[id];
    const makeTower = (role: 'defense_top' | 'defense_bottom' | 'main'): TowerState => {
      const bp = blueprints.find((b) => b.role === role)!;
      return {
        id: `${id}-${role}`,
        owner: id,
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
      id,
      name,
      elixir: STARTING_ELIXIR,
      actionCooldownRemainingSec: 0,
      towers: {
        topDefense: makeTower('defense_top'),
        bottomDefense: makeTower('defense_bottom'),
        main: makeTower('main'),
      },
    };
  }

  private buildAgentSnapshot(id: AgentId): AgentSnapshot {
    const agent = this.agents[id];
    const enemy = this.agents[id === 'red' ? 'blue' : 'red'];
    const enemyTowers = [
      enemy.towers.topDefense,
      enemy.towers.bottomDefense,
      enemy.towers.main,
    ];
    const ownTowers = [
      agent.towers.topDefense,
      agent.towers.bottomDefense,
      agent.towers.main,
    ];

    return {
      id: agent.id,
      name: agent.name,
      elixir: Number(agent.elixir.toFixed(2)),
      maxElixir: MAX_ELIXIR,
      actionCooldownRemainingSec: Number(agent.actionCooldownRemainingSec.toFixed(2)),
      towersDestroyed: enemyTowers.filter((t) => !t.alive).length,
      totalTowerHp: Math.round(ownTowers.reduce((sum, t) => sum + Math.max(0, t.hp), 0)),
      towers: {
        topDefense: { ...agent.towers.topDefense },
        bottomDefense: { ...agent.towers.bottomDefense },
        main: { ...agent.towers.main },
      },
    };
  }

  private spawnCardUnits(owner: AgentId, cardName: CardName, lane: Lane): void {
    const card = CARDS[cardName];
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
      this.units.push({
        id: `u-${this.idCounter++}`,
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

  private castFireball(owner: AgentId, lane: Lane): void {
    const card = CARDS['Bola de Fuego'];
    const radius = card.spellRadius ?? 96;
    const enemyId: AgentId = owner === 'red' ? 'blue' : 'red';
    const enemyUnitsInLane = this.units.filter((u) => u.owner === enemyId && u.lane === lane && u.hp > 0);

    let targetX: number;
    let targetY: number;

    if (enemyUnitsInLane.length > 0) {
      // Apuntar al grupo enemigo más adelantado hacia nuestro territorio
      const sorted = [...enemyUnitsInLane].sort((a, b) => (owner === 'red' ? a.x - b.x : b.x - a.x));
      const anchor = sorted[0];
      const cluster = enemyUnitsInLane.filter((u) => Math.hypot(u.x - anchor.x, u.y - anchor.y) <= radius);
      targetX = cluster.reduce((sum, u) => sum + u.x, 0) / cluster.length;
      targetY = cluster.reduce((sum, u) => sum + u.y, 0) / cluster.length;
    } else {
      const targetTower = this.getLaneTargetTower(enemyId, lane);
      targetX = targetTower.x;
      targetY = targetTower.y;
    }

    // Daño en área instantáneo a unidades enemigas
    let unitsHit = 0;
    for (const unit of this.units) {
      if (unit.owner !== enemyId) continue;
      if (Math.hypot(unit.x - targetX, unit.y - targetY) <= radius + unit.radius) {
        unit.hp -= card.damage;
        unit.hitFlash = 0.2;
        this.spawnDamagePopup(unit.x, unit.y - 16, `-${card.damage}`, '#fbbf24');
        unitsHit++;
      }
    }

    // Daño en área a torres enemigas dentro del radio
    const enemyTowers = this.getAliveTowers(enemyId);
    for (const tower of enemyTowers) {
      if (Math.hypot(tower.x - targetX, tower.y - targetY) <= radius + tower.radius) {
        this.damageTower(tower, card.towerDamage ?? 160);
      }
    }

    this.spellEffects.push({
      id: `fx-${this.idCounter++}`,
      owner,
      card: 'Bola de Fuego',
      x: targetX,
      y: targetY,
      radius,
      age: 0,
      duration: 0.55,
    });

    if (unitsHit > 0) {
      this.emitLog('combat', `Bola de Fuego impactó a ${unitsHit} unidad(es) enemiga(s).`);
    }

    this.units = this.units.filter((u) => u.hp > 0);
  }

  private updateTowers(dt: number): void {
    (['red', 'blue'] as const).forEach((owner) => {
      const enemyId: AgentId = owner === 'red' ? 'blue' : 'red';
      const towers = this.getAliveTowers(owner);

      for (const tower of towers) {
        tower.cooldownRemaining = Math.max(0, tower.cooldownRemaining - dt);
        if (tower.cooldownRemaining > 0) continue;

        const target = this.findClosestUnit(tower.x, tower.y, enemyId, tower.range);
        if (!target) continue;

        tower.cooldownRemaining = tower.attackCooldown;
        this.projectiles.push({
          id: `proj-${this.idCounter++}`,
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
  }

  private updateUnits(dt: number): void {
    // Actualizar estado de cruce del puente
    for (const unit of this.units) {
      unit.hitFlash = Math.max(0, unit.hitFlash - dt);
      unit.cooldownRemaining = Math.max(0, unit.cooldownRemaining - dt);
      if (unit.owner === 'red' && unit.x >= RIVER_X + RIVER_HALF_WIDTH + 6) {
        unit.crossedBridge = true;
      } else if (unit.owner === 'blue' && unit.x <= RIVER_X - RIVER_HALF_WIDTH - 6) {
        unit.crossedBridge = true;
      }
    }

    for (const unit of this.units) {
      if (unit.hp <= 0) continue;

      const enemyId: AgentId = unit.owner === 'red' ? 'blue' : 'red';
      const targetTower = this.getLaneTargetTower(enemyId, unit.lane);
      const enemyUnit = unit.targetsOnlyBuildings
        ? null
        : this.findClosestUnit(unit.x, unit.y, enemyId, Math.max(unit.range + 20, 145), unit.lane);

      const combatTarget: { kind: 'unit'; obj: UnitState } | { kind: 'tower'; obj: TowerState } =
        enemyUnit ? { kind: 'unit', obj: enemyUnit } : { kind: 'tower', obj: targetTower };

      const dx = combatTarget.obj.x - unit.x;
      const dy = combatTarget.obj.y - unit.y;
      const dist = Math.hypot(dx, dy);
      const effectiveRange = unit.range + combatTarget.obj.radius;

      if (dist <= effectiveRange) {
        // En rango de ataque
        if (unit.cooldownRemaining <= 0) {
          unit.cooldownRemaining = unit.attackCooldown;
          if (unit.card === 'Arquero') {
            this.projectiles.push({
              id: `proj-${this.idCounter++}`,
              owner: unit.owner,
              x: unit.x,
              y: unit.y,
              targetId: combatTarget.obj.id,
              targetX: combatTarget.obj.x,
              targetY: combatTarget.obj.y,
              speed: 340,
              damage: unit.damage,
              color: unit.owner === 'red' ? '#fb7185' : '#38bdf8',
              radius: 3.5,
            });
          } else if (combatTarget.kind === 'unit') {
            combatTarget.obj.hp -= unit.damage;
            combatTarget.obj.hitFlash = 0.14;
            this.spawnDamagePopup(
              combatTarget.obj.x,
              combatTarget.obj.y - 14,
              `-${unit.damage}`,
              unit.owner === 'red' ? '#fda4af' : '#93c5fd'
            );
          } else {
            this.damageTower(combatTarget.obj, unit.damage);
          }
        }
      } else {
        // Caminar por carril + puente
        const waypoint = this.getMovementWaypoint(unit, combatTarget.obj);
        const wx = waypoint.x - unit.x;
        const wy = waypoint.y - unit.y;
        const wDist = Math.hypot(wx, wy) || 1;
        unit.x += (wx / wDist) * unit.speed * dt;
        unit.y += (wy / wDist) * unit.speed * dt;
      }
    }

    // Separación suave entre unidades vivas + restricción de río fuera de los puentes
    this.resolveUnitSeparation();

    // Limpiar unidades muertas
    this.units = this.units.filter((u) => u.hp > 0);
  }

  private getMovementWaypoint(
    unit: UnitState,
    target: UnitState | TowerState
  ): { x: number; y: number } {
    const bridgeY = BRIDGE_Y[unit.lane];
    if (!unit.crossedBridge) {
      // Antes de cruzar, asegurar alineación hacia el puente del carril
      const pastRiverX = unit.owner === 'red' ? RIVER_X + RIVER_HALF_WIDTH + 14 : RIVER_X - RIVER_HALF_WIDTH - 14;
      const approachingRiver =
        unit.owner === 'red' ? unit.x < RIVER_X - RIVER_HALF_WIDTH : unit.x > RIVER_X + RIVER_HALF_WIDTH;

      if (approachingRiver && Math.abs(unit.y - bridgeY) > 12) {
        return {
          x: unit.owner === 'red' ? RIVER_X - RIVER_HALF_WIDTH : RIVER_X + RIVER_HALF_WIDTH,
          y: bridgeY,
        };
      }

      return { x: pastRiverX, y: bridgeY };
    }

    return { x: target.x, y: target.y };
  }

  private resolveUnitSeparation(): void {
    const count = this.units.length;
    for (let i = 0; i < count; i++) {
      const a = this.units[i];
      for (let j = i + 1; j < count; j++) {
        const b = this.units[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius + 2;
        if (dist > 0 && dist < minDist) {
          const overlap = (minDist - dist) * 0.35;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }

      // Mantener unidades dentro del mapa y sobre puentes al cruzar el río
      a.x = Math.max(24, Math.min(936, a.x));
      a.y = Math.max(28, Math.min(ARENA_HEIGHT - 28, a.y));

      if (Math.abs(a.x - RIVER_X) <= RIVER_HALF_WIDTH + a.radius) {
        const bridgeY = BRIDGE_Y[a.lane];
        const minY = bridgeY - BRIDGE_HALF_HEIGHT + a.radius + 4;
        const maxY = bridgeY + BRIDGE_HALF_HEIGHT - a.radius - 4;
        a.y = Math.max(minY, Math.min(maxY, a.y));
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const remaining: ProjectileState[] = [];

    for (const p of this.projectiles) {
      const targetUnit = this.units.find((u) => u.id === p.targetId && u.hp > 0);
      const targetTower = this.findTowerById(p.targetId);
      const liveTarget = targetUnit ?? (targetTower && targetTower.alive ? targetTower : null);

      if (liveTarget) {
        p.targetX = liveTarget.x;
        p.targetY = liveTarget.y;
      }

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      const stepDist = p.speed * dt;

      if (dist <= stepDist + 6) {
        if (targetUnit) {
          targetUnit.hp -= p.damage;
          targetUnit.hitFlash = 0.14;
          this.spawnDamagePopup(targetUnit.x, targetUnit.y - 14, `-${p.damage}`, '#f8fafc');
        } else if (targetTower && targetTower.alive) {
          this.damageTower(targetTower, p.damage);
        }
      } else {
        p.x += (dx / dist) * stepDist;
        p.y += (dy / dist) * stepDist;
        remaining.push(p);
      }
    }

    this.projectiles = remaining;
    this.units = this.units.filter((u) => u.hp > 0);
  }

  private updateSpellEffects(dt: number): void {
    for (const fx of this.spellEffects) {
      fx.age += dt;
    }
    this.spellEffects = this.spellEffects.filter((fx) => fx.age < fx.duration);

    for (const pop of this.damagePopups) {
      pop.age += dt;
    }
    this.damagePopups = this.damagePopups.filter((pop) => pop.age < pop.duration);
  }

  private spawnDamagePopup(x: number, y: number, text: string, color: string): void {
    if (this.damagePopups.length >= 24) return;
    this.damagePopups.push({
      id: `pop-${this.idCounter++}`,
      x: x + (Math.random() - 0.5) * 10,
      y,
      text,
      color,
      age: 0,
      duration: 0.65,
    });
  }

  private damageTower(tower: TowerState, amount: number): void {
    if (!tower.alive) return;
    tower.hp = Math.max(0, tower.hp - amount);
    this.spawnDamagePopup(tower.x, tower.y - tower.radius - 8, `-${amount}`, '#fbbf24');
    if (tower.hp <= 0) {
      tower.alive = false;
      const ownerLabel = tower.owner === 'red' ? 'Rojo' : 'Azul';
      const roleLabel =
        tower.role === 'main'
          ? 'TORRE PRINCIPAL'
          : tower.role === 'defense_top'
            ? 'Torre Superior'
            : 'Torre Inferior';
      this.emitLog('combat', `¡${roleLabel} del Agente ${ownerLabel} ha sido DESTRUIDA!`);
    }
  }

  private getAliveTowers(owner: AgentId): TowerState[] {
    const t = this.agents[owner].towers;
    return [t.topDefense, t.bottomDefense, t.main].filter((tower) => tower.alive);
  }

  private getLaneTargetTower(enemyId: AgentId, lane: Lane): TowerState {
    const t = this.agents[enemyId].towers;
    const laneTower = lane === 'top' ? t.topDefense : t.bottomDefense;
    return laneTower.alive ? laneTower : t.main;
  }

  private findTowerById(id: string): TowerState | null {
    const all = [
      this.agents.red.towers.topDefense,
      this.agents.red.towers.bottomDefense,
      this.agents.red.towers.main,
      this.agents.blue.towers.topDefense,
      this.agents.blue.towers.bottomDefense,
      this.agents.blue.towers.main,
    ];
    return all.find((t) => t.id === id) ?? null;
  }

  private findClosestUnit(
    x: number,
    y: number,
    owner: AgentId,
    maxDist: number,
    preferredLane?: Lane
  ): UnitState | null {
    let best: UnitState | null = null;
    let bestDist = Infinity;

    for (const u of this.units) {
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

  private evaluateMatchEnd(): void {
    const redMainAlive = this.agents.red.towers.main.alive;
    const blueMainAlive = this.agents.blue.towers.main.alive;

    if (!redMainAlive || !blueMainAlive) {
      this.status = 'finished';
      if (!redMainAlive && !blueMainAlive) {
        this.winner = 'draw';
        this.winReason = 'draw';
      } else {
        this.winner = blueMainAlive ? 'blue' : 'red';
        this.winReason = 'main_tower_destroyed';
      }
      this.finishMatch();
      return;
    }

    if (this.elapsedSec >= MATCH_DURATION_SEC) {
      this.status = 'finished';
      const redSnap = this.buildAgentSnapshot('red');
      const blueSnap = this.buildAgentSnapshot('blue');

      if (redSnap.towersDestroyed !== blueSnap.towersDestroyed) {
        this.winner = redSnap.towersDestroyed > blueSnap.towersDestroyed ? 'red' : 'blue';
        this.winReason = 'time_more_towers';
      } else if (redSnap.totalTowerHp !== blueSnap.totalTowerHp) {
        this.winner = redSnap.totalTowerHp > blueSnap.totalTowerHp ? 'red' : 'blue';
        this.winReason = 'time_more_hp';
      } else {
        this.winner = 'draw';
        this.winReason = 'draw';
      }
      this.finishMatch();
    }
  }

  private finishMatch(): void {
    const finalState = this.getGameState();
    const winnerText =
      this.winner === 'red'
        ? 'Agente Rojo'
        : this.winner === 'blue'
          ? 'Agente Azul'
          : 'Empate';
    this.emitLog(
      'system',
      `Partida finalizada (${winnerText}) — Marcador ${finalState.agents.red.towersDestroyed} : ${finalState.agents.blue.towersDestroyed}`
    );
    this.onMatchFinish?.(finalState);
  }

  private emitLog(category: LogEntry['category'], message: string): void {
    this.onLog?.({
      id: `log-${Date.now()}-${this.idCounter++}`,
      timeLabel: formatClock(Math.max(0, MATCH_DURATION_SEC - this.elapsedSec)),
      category,
      message,
    });
  }
}
