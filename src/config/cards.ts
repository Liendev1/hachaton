import { CardDefinition, CardName, Lane } from '../types/game';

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

export function normalizeCardName(raw: string): CardName | null {
  const key = raw.trim().toLowerCase();
  return CARD_ALIASES[key] ?? null;
}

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

export function normalizeLane(raw: string): Lane | null {
  const key = raw.trim().toLowerCase();
  return LANE_ALIASES[key] ?? null;
}
