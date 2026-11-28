import { AgentId, CardName, GameState, Lane } from '../types/game';

export interface BotDecision {
  cardName: CardName;
  lane: Lane;
  reason: string;
}

/**
 * Controlador de bots de demostración ("Demo Auto-Agentes").
 * - Agente Rojo ("Aggro Blitz"): estilo ofensivo, presiona el carril más débil y busca combos rápidos.
 * - Agente Azul ("Iron Sentinel"): estilo defensivo/contraataque, responde a amenazas primero y lanza Golem con ventaja.
 */
export class DemoBotController {
  private lastDecisionAt: Record<AgentId, number> = {
    red: 0,
    blue: -1.25, // Desfase de 1.25s para alternar ritmo de jugadas en transmisión
  };

  public reset(): void {
    this.lastDecisionAt = {
      red: 0,
      blue: -1.25,
    };
  }

  public pickAction(agentId: AgentId, state: GameState): BotDecision | null {
    if (state.status !== 'running') return null;

    const agent = state.agents[agentId];
    if (agent.actionCooldownRemainingSec > 0.02) return null;

    // Respetar cadencia mínima de 2.5s por agente
    if (state.elapsedSec - this.lastDecisionAt[agentId] < 2.5) {
      return null;
    }

    const decision =
      agentId === 'red'
        ? this.decideAggressive(state)
        : this.decideDefensive(state);

    if (decision) {
      this.lastDecisionAt[agentId] = state.elapsedSec;
    }

    return decision;
  }

  private decideAggressive(state: GameState): BotDecision | null {
    const red = state.agents.red;
    const blue = state.agents.blue;
    const elixir = red.elixir;

    const blueTopUnits = state.units.filter((u) => u.owner === 'blue' && u.lane === 'top');
    const blueBottomUnits = state.units.filter((u) => u.owner === 'blue' && u.lane === 'bottom');
    const redTopUnits = state.units.filter((u) => u.owner === 'red' && u.lane === 'top');
    const redBottomUnits = state.units.filter((u) => u.owner === 'red' && u.lane === 'bottom');

    // 1. Bola de Fuego oportuna si hay cúmulo enemigo o torre rival baja de vida
    if (elixir >= 4) {
      if (blueTopUnits.length >= 2 || (blue.towers.topDefense.alive && blue.towers.topDefense.hp <= 170)) {
        return {
          cardName: 'Bola de Fuego',
          lane: 'top',
          reason: 'Hechizo ofensivo para limpiar presión o rematar torre en Carril Superior',
        };
      }
      if (blueBottomUnits.length >= 2 || (blue.towers.bottomDefense.alive && blue.towers.bottomDefense.hp <= 170)) {
        return {
          cardName: 'Bola de Fuego',
          lane: 'bottom',
          reason: 'Hechizo ofensivo para limpiar presión o rematar torre en Carril Inferior',
        };
      }
    }

    // Elegir el carril enemigo más debilitado para presionar
    const topTargetHp = blue.towers.topDefense.alive ? blue.towers.topDefense.hp : blue.towers.main.hp;
    const bottomTargetHp = blue.towers.bottomDefense.alive ? blue.towers.bottomDefense.hp : blue.towers.main.hp;
    const weakLane: Lane = topTargetHp <= bottomTargetHp ? 'top' : 'bottom';

    // 2. Push principal con Golem cuando hay elixir >= 5.5
    if (elixir >= 5.5) {
      return {
        cardName: 'Golem',
        lane: weakLane,
        reason: `Push agresivo con Golem hacia el carril más vulnerable (${weakLane === 'top' ? 'Superior' : 'Inferior'})`,
      };
    }

    // 3. Acompañar a un Golem aliado con Arquero
    const hasRedGolemTop = redTopUnits.some((u) => u.card === 'Golem');
    const hasRedGolemBottom = redBottomUnits.some((u) => u.card === 'Golem');
    if (elixir >= 3 && (hasRedGolemTop || hasRedGolemBottom)) {
      const supportLane: Lane = hasRedGolemTop ? 'top' : 'bottom';
      return {
        cardName: 'Arquero',
        lane: supportLane,
        reason: `Soporte a distancia detrás del Golem en Carril ${supportLane === 'top' ? 'Superior' : 'Inferior'}`,
      };
    }

    // 4. Presión rápida con Enjambre
    if (elixir >= 3.2) {
      return {
        cardName: 'Enjambre',
        lane: weakLane,
        reason: `Presión veloz con Enjambre para forzar gasto de elixir rival`,
      };
    }

    return null;
  }

  private decideDefensive(state: GameState): BotDecision | null {
    const blue = state.agents.blue;
    const elixir = blue.elixir;

    const redTopThreat = state.units.filter((u) => u.owner === 'red' && u.lane === 'top');
    const redBottomThreat = state.units.filter((u) => u.owner === 'red' && u.lane === 'bottom');

    const topDangerScore = redTopThreat.reduce((acc, u) => acc + (u.card === 'Golem' ? 3 : 1) + (u.x > 460 ? 2 : 0), 0);
    const bottomDangerScore = redBottomThreat.reduce((acc, u) => acc + (u.card === 'Golem' ? 3 : 1) + (u.x > 460 ? 2 : 0), 0);

    const threatLane: Lane | null =
      topDangerScore === 0 && bottomDangerScore === 0
        ? null
        : topDangerScore >= bottomDangerScore
          ? 'top'
          : 'bottom';

    // 1. Defensa prioritaria con Bola de Fuego si cruzan varias tropas rojas
    if (threatLane && elixir >= 4) {
      const threats = threatLane === 'top' ? redTopThreat : redBottomThreat;
      const crossed = threats.filter((u) => u.x >= 440);
      if (crossed.length >= 2) {
        return {
          cardName: 'Bola de Fuego',
          lane: threatLane,
          reason: `Defensa de área contra ${crossed.length} unidades invasoras en Carril ${threatLane === 'top' ? 'Superior' : 'Inferior'}`,
        };
      }
    }

    // 2. Frenar tanques (Golem) con Enjambre económico
    if (threatLane && elixir >= 2) {
      const threats = threatLane === 'top' ? redTopThreat : redBottomThreat;
      if (threats.some((u) => u.card === 'Golem')) {
        return {
          cardName: 'Enjambre',
          lane: threatLane,
          reason: `Interceptar Golem enemigo con Enjambre de bajo costo`,
        };
      }
    }

    // 3. Defensa estable con Arquero detrás de la torre bajo presión
    if (threatLane && elixir >= 3) {
      return {
        cardName: 'Arquero',
        lane: threatLane,
        reason: `Cobertura defensiva con Arquero en Carril ${threatLane === 'top' ? 'Superior' : 'Inferior'}`,
      };
    }

    // 4. Contraataque sólido con Golem solo cuando el elixir está alto (>= 7.5)
    if (elixir >= 7.5) {
      const counterLane: Lane =
        state.agents.red.towers.topDefense.hp <= state.agents.red.towers.bottomDefense.hp ? 'top' : 'bottom';
      return {
        cardName: 'Golem',
        lane: counterLane,
        reason: `Contraataque pesado con Golem aprovechando ventaja de elixir (${elixir.toFixed(1)})`,
      };
    }

    return null;
  }
}
