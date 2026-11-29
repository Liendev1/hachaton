import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BRIDGE_HALF_HEIGHT,
  BRIDGE_Y,
  RIVER_HALF_WIDTH,
  RIVER_X,
} from '../config/arena';
import { GameState, TowerState, UnitState } from '../types/game';
import { AssetKey, assetLoader } from './AssetLoader';

/**
 * Renderizador HTML5 Canvas desacoplado de la lógica de simulación.
 * Carga sprites 2D generados en /public/assets/*.png con fallback geométrico automático.
 */
export class CanvasRenderer {
  constructor() {
    assetLoader.preloadAll();
  }

  public render(ctx: CanvasRenderingContext2D, state: GameState, timeMs: number): void {
    ctx.save();
    ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    this.drawBackdrop(ctx);
    this.drawLanesAndRiver(ctx, timeMs, Boolean(assetLoader.get('arena_bg')));
    this.drawTowers(ctx, state);
    this.drawUnits(ctx, state);
    this.drawProjectiles(ctx, state);
    this.drawSpellEffects(ctx, state);
    this.drawDamagePopups(ctx, state);
    this.drawWinnerOverlay(ctx, state);

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const bgSprite = assetLoader.get('arena_bg');
    if (bgSprite) {
      ctx.drawImage(bgSprite, 0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      // Viñeta oscura sutil para garantizar alto contraste de sprites y barras de HP
      ctx.fillStyle = 'rgba(9, 13, 22, 0.28)';
      ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
      return;
    }

    const bgGrad = ctx.createLinearGradient(0, 0, ARENA_WIDTH, 0);
    bgGrad.addColorStop(0, '#190f18');
    bgGrad.addColorStop(0.47, '#111827');
    bgGrad.addColorStop(0.53, '#111827');
    bgGrad.addColorStop(1, '#0e172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 40; x < ARENA_WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = 40; y < ARENA_HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }
  }

  private drawLanesAndRiver(ctx: CanvasRenderingContext2D, timeMs: number, hasBgSprite: boolean): void {
    // Guías sutiles de carriles para mantener lectura exacta de colisiones/rutas
    (['top', 'bottom'] as const).forEach((lane) => {
      const y = BRIDGE_Y[lane];
      ctx.fillStyle = hasBgSprite ? 'rgba(15, 23, 42, 0.14)' : 'rgba(30, 41, 59, 0.55)';
      ctx.fillRect(92, y - 30, ARENA_WIDTH - 184, 60);

      ctx.strokeStyle = hasBgSprite ? 'rgba(226, 232, 240, 0.14)' : 'rgba(148, 163, 184, 0.18)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(92, y);
      ctx.lineTo(ARENA_WIDTH - 92, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.font = '700 10.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        lane === 'top' ? 'CARRIL SUPERIOR (TOP)' : 'CARRIL INFERIOR (BOTTOM)',
        RIVER_X,
        lane === 'top' ? y - 42 : y + 52
      );
    });

    // Conectores tácticos hacia Torre Principal
    ctx.strokeStyle = hasBgSprite ? 'rgba(148, 163, 184, 0.08)' : 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(92, ARENA_HEIGHT / 2);
    ctx.lineTo(225, BRIDGE_Y.top);
    ctx.moveTo(92, ARENA_HEIGHT / 2);
    ctx.lineTo(225, BRIDGE_Y.bottom);
    ctx.moveTo(ARENA_WIDTH - 92, ARENA_HEIGHT / 2);
    ctx.lineTo(ARENA_WIDTH - 225, BRIDGE_Y.top);
    ctx.moveTo(ARENA_WIDTH - 92, ARENA_HEIGHT / 2);
    ctx.lineTo(ARENA_WIDTH - 225, BRIDGE_Y.bottom);
    ctx.stroke();
    ctx.lineWidth = 1;

    if (!hasBgSprite) {
      // Río y puentes de fallback cuando aún no carga arena_bg.png
      const riverX = RIVER_X - RIVER_HALF_WIDTH;
      const riverGrad = ctx.createLinearGradient(riverX, 0, riverX + RIVER_HALF_WIDTH * 2, 0);
      riverGrad.addColorStop(0, '#0284c7');
      riverGrad.addColorStop(0.5, '#0ea5e9');
      riverGrad.addColorStop(1, '#0284c7');
      ctx.fillStyle = riverGrad;
      ctx.fillRect(riverX, 0, RIVER_HALF_WIDTH * 2, ARENA_HEIGHT);

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.4)';
      ctx.lineWidth = 2;
      const waveOffset = (timeMs * 0.04) % 36;
      for (let y = -36 + waveOffset; y < ARENA_HEIGHT + 36; y += 36) {
        ctx.beginPath();
        ctx.moveTo(RIVER_X - 10, y);
        ctx.quadraticCurveTo(RIVER_X, y + 10, RIVER_X + 10, y + 2);
        ctx.stroke();
      }
    }

    // Puentes / rieles luminosos alineados con BRIDGE_Y
    (['top', 'bottom'] as const).forEach((lane) => {
      const cy = BRIDGE_Y[lane];
      const bx = RIVER_X - RIVER_HALF_WIDTH - 8;
      const bw = RIVER_HALF_WIDTH * 2 + 16;
      const by = cy - BRIDGE_HALF_HEIGHT;
      const bh = BRIDGE_HALF_HEIGHT * 2;

      if (!hasBgSprite) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx, by, bw, bh);

        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2;
        for (let px = bx + 8; px < bx + bw - 4; px += 10) {
          ctx.beginPath();
          ctx.moveTo(px, by + 3);
          ctx.lineTo(px, by + bh - 3);
          ctx.stroke();
        }
      }

      ctx.strokeStyle = hasBgSprite ? 'rgba(251, 191, 36, 0.48)' : '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bw, by);
      ctx.moveTo(bx, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.stroke();
    });
  }

  private drawTowers(ctx: CanvasRenderingContext2D, state: GameState): void {
    const allTowers: TowerState[] = [
      state.agents.red.towers.topDefense,
      state.agents.red.towers.bottomDefense,
      state.agents.red.towers.main,
      state.agents.blue.towers.topDefense,
      state.agents.blue.towers.bottomDefense,
      state.agents.blue.towers.main,
    ];

    for (const tower of allTowers) {
      const isRed = tower.owner === 'red';
      const primary = isRed ? '#ef4444' : '#3b82f6';
      const dark = isRed ? '#7f1d1d' : '#1e3a8a';

      if (!tower.alive) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.arc(tower.x, tower.y, tower.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('DESTRUIDA', tower.x, tower.y + 4);
        continue;
      }

      // Aura de rango sutil
      ctx.strokeStyle = isRed ? 'rgba(239, 68, 68, 0.12)' : 'rgba(59, 130, 246, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(tower.x, tower.y, tower.range, 0, Math.PI * 2);
      ctx.stroke();

      const spriteKey: AssetKey =
        tower.role === 'main'
          ? isRed
            ? 'tower_main_red'
            : 'tower_main_blue'
          : isRed
            ? 'tower_defense_red'
            : 'tower_defense_blue';

      const sprite = assetLoader.get(spriteKey);
      if (sprite) {
        const drawSize = tower.role === 'main' ? 92 : 74;
        ctx.save();
        ctx.shadowColor = isRed ? 'rgba(239,68,68,0.4)' : 'rgba(59,130,246,0.4)';
        ctx.shadowBlur = 12;
        ctx.drawImage(sprite, tower.x - drawSize / 2, tower.y - drawSize / 2, drawSize, drawSize);
        ctx.restore();
      } else {
        ctx.fillStyle = dark;
        ctx.strokeStyle = primary;
        ctx.lineWidth = 3;
        const size = tower.radius * 1.8;
        const half = size / 2;
        ctx.beginPath();
        ctx.roundRect(tower.x - half, tower.y - half, size, size, tower.role === 'main' ? 12 : 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = tower.role === 'main' ? '#fbbf24' : primary;
        ctx.beginPath();
        ctx.arc(tower.x, tower.y, tower.role === 'main' ? 12 : 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Etiqueta
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(tower.role === 'main' ? 'CORE' : 'DEF', tower.x, tower.y + tower.radius + 17);

      // Barra de vida GRANDE y legible sobre cada torre
      const barW = tower.role === 'main' ? 96 : 78;
      const barH = 13;
      const bx = tower.x - barW / 2;
      const by = tower.y - tower.radius - 26;
      const ratio = Math.max(0, tower.hp / tower.maxHp);

      ctx.fillStyle = '#020617';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = primary;
      ctx.fillRect(bx, by, barW * ratio, barH);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, barW, barH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9.5px ui-monospace, monospace';
      ctx.fillText(`${Math.ceil(tower.hp)}`, tower.x, by + 10);
    }
  }

  private drawUnits(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const unit of state.units) {
      this.drawSingleUnit(ctx, unit);
    }
  }

  private drawSingleUnit(ctx: CanvasRenderingContext2D, unit: UnitState): void {
    const isRed = unit.owner === 'red';
    const baseColor = isRed ? '#f87171' : '#60a5fa';
    const fillColor = unit.hitFlash > 0 ? '#ffffff' : isRed ? '#dc2626' : '#2563eb';

    const spriteKey: AssetKey =
      unit.card === 'Golem'
        ? isRed
          ? 'golem_red'
          : 'golem_blue'
        : unit.card === 'Arquero'
          ? isRed
            ? 'arquero_red'
            : 'arquero_blue'
          : isRed
            ? 'enjambre_red'
            : 'enjambre_blue';

    const sprite = assetLoader.get(spriteKey);

    ctx.save();
    ctx.translate(unit.x, unit.y);

    if (sprite) {
      const size = unit.card === 'Golem' ? 54 : unit.card === 'Arquero' ? 42 : 30;

      // Sombra en el suelo + anillo de equipo
      ctx.fillStyle = isRed ? 'rgba(239, 68, 68, 0.25)' : 'rgba(59, 130, 246, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, size * 0.28, size * 0.34, size * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      if (!isRed) ctx.scale(-1, 1); // Equipo azul mira hacia la izquierda
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.restore();

      if (unit.hitFlash > 0) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (unit.card === 'Golem') {
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        const px = Math.cos(angle) * unit.radius;
        const py = Math.sin(angle) * unit.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('G', 0, 3.5);
    } else if (unit.card === 'Arquero') {
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -unit.radius);
      ctx.lineTo(unit.radius, 0);
      ctx.lineTo(0, unit.radius);
      ctx.lineTo(-unit.radius, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('A', 0, 3);
    } else {
      const dir = isRed ? 1 : -1;
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dir * unit.radius, 0);
      ctx.lineTo(-dir * unit.radius, -unit.radius * 0.85);
      ctx.lineTo(-dir * unit.radius, unit.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Mini barra de vida sobre la unidad
    const barW = unit.card === 'Golem' ? 40 : 26;
    const barH = 4.5;
    const offsetY = unit.card === 'Golem' ? -30 : unit.card === 'Arquero' ? -24 : -18;
    const ratio = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = '#020617';
    ctx.fillRect(-barW / 2 - 0.5, offsetY - 0.5, barW + 1, barH + 1);
    ctx.fillStyle = isRed ? '#ef4444' : '#3b82f6';
    ctx.fillRect(-barW / 2, offsetY, barW * ratio, barH);

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const p of state.projectiles) {
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  private drawSpellEffects(ctx: CanvasRenderingContext2D, state: GameState): void {
    const fireballSprite = assetLoader.get('fireball');

    for (const fx of state.spellEffects) {
      const progress = Math.min(1, fx.age / fx.duration);
      const alpha = 1 - progress;
      const currentRadius = fx.radius * (0.35 + 0.65 * progress);

      const grad = ctx.createRadialGradient(fx.x, fx.y, 4, fx.x, fx.y, currentRadius);
      grad.addColorStop(0, `rgba(254, 240, 138, ${alpha})`);
      grad.addColorStop(0.55, `rgba(249, 115, 22, ${alpha * 0.8})`);
      grad.addColorStop(1, `rgba(220, 38, 38, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, currentRadius, 0, Math.PI * 2);
      ctx.fill();

      if (fireballSprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = Math.min(1, alpha * 1.15);
        ctx.translate(fx.x, fx.y);
        ctx.rotate(progress * Math.PI * 1.5);
        const s = currentRadius * 1.45;
        ctx.drawImage(fireballSprite, -s / 2, -s / 2, s, s);
        ctx.restore();
      }

      ctx.strokeStyle = `rgba(251, 146, 60, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, currentRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawDamagePopups(ctx: CanvasRenderingContext2D, state: GameState): void {
    const popups = state.damagePopups;
    if (!popups || popups.length === 0) return;

    for (const pop of popups) {
      const progress = Math.min(1, pop.age / pop.duration);
      const alpha = Math.max(0, 1 - progress);
      const riseY = pop.y - progress * 22;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.strokeText(pop.text, pop.x, riseY);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, riseY);
      ctx.restore();
    }
  }

  private drawWinnerOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
    if (state.status !== 'finished') return;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.58)';
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    const headline =
      state.winner === 'red'
        ? 'VICTORIA: AGENTE ROJO'
        : state.winner === 'blue'
          ? 'VICTORIA: AGENTE AZUL'
          : 'EMPATE EN LA ARENA';

    const accent =
      state.winner === 'red' ? '#ef4444' : state.winner === 'blue' ? '#3b82f6' : '#fbbf24';

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(RIVER_X - 210, ARENA_HEIGHT / 2 - 54, 420, 108, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '800 24px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(headline, RIVER_X, ARENA_HEIGHT / 2 - 8);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 13px ui-monospace, monospace';
    ctx.fillText(
      `Torres destruidas — Rojo ${state.agents.red.towersDestroyed} : ${state.agents.blue.towersDestroyed} Azul`,
      RIVER_X,
      ARENA_HEIGHT / 2 + 24
    );
  }
}
