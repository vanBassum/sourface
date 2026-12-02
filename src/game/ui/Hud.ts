import { VIEW_MODE_NAMES, type ViewMode } from '../render/colorize';
import { BIOME_NAMES } from '../world/Biome';
import { WaterType, type World } from '../world/World';
import type { LocalTile } from '../world/local/LocalTerrain';
import type { VillageLayout } from '../world/local/village';
import { GROUND_NAMES } from '../world/local/ground';
import { OBJECT_SPRITES } from '../world/local/vegetation';

const WATER_NAMES = ['', 'ocean', 'lake', 'river'];

/** Small HTML overlay: seed, view mode, hovered tile info and controls. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly header: HTMLDivElement;
  private readonly tile: HTMLDivElement;
  private readonly local: HTMLDivElement;
  private readonly detail: HTMLDivElement;
  private readonly help: HTMLDivElement;
  private lastTileKey = '';
  private lastLocalKey = '';
  private lastDetailKey = '';

  constructor(parent: HTMLElement = document.body) {
    this.root = document.createElement('div');
    Object.assign(this.root.style, {
      position: 'fixed',
      top: '12px',
      left: '12px',
      padding: '10px 12px',
      background: 'rgba(12, 14, 20, 0.72)',
      color: '#e8e8ea',
      font: '12px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace',
      borderRadius: '6px',
      pointerEvents: 'none',
      userSelect: 'none',
      whiteSpace: 'pre',
      minWidth: '220px',
    } satisfies Partial<CSSStyleDeclaration>);
    this.header = document.createElement('div');
    this.tile = document.createElement('div');
    this.tile.style.marginTop = '6px';
    this.local = document.createElement('div');
    this.detail = document.createElement('div');
    this.detail.style.opacity = '0.75';
    this.help = document.createElement('div');
    Object.assign(this.help.style, { marginTop: '6px', opacity: '0.6' });
    this.help.textContent = [
      'WASD/arrows pan  (Shift = fast)',
      'drag  pan      wheel / Q E  zoom (down to single trees)',
      '1-6   layer    G  grid',
      'R     new seed F  fit world   V  next village',
      'M     back to the lemonade stand',
      'H     hide this panel',
    ].join('\n');
    this.root.append(this.header, this.detail, this.tile, this.local, this.help);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? '' : 'none';
  }

  toggle(): void {
    this.root.style.display = this.root.style.display === 'none' ? '' : 'none';
  }

  setStatus(world: World, mode: ViewMode, totalMs: number): void {
    const modes = VIEW_MODE_NAMES.map((n, i) => (i === mode ? `[${i + 1} ${n}]` : ` ${i + 1} ${n} `)).join('');
    this.header.textContent = `seed ${world.seed}   ${world.width}×${world.height}   ${world.villages.length} villages   ${totalMs.toFixed(0)} ms\n${modes}`;
  }

  setHover(world: World, tile: { x: number; y: number } | null): void {
    const key = tile ? `${world.seed}:${tile.x},${tile.y}` : '';
    if (key === this.lastTileKey) return;
    this.lastTileKey = key;
    if (!tile) {
      this.tile.textContent = '';
      return;
    }
    const i = world.index(tile.x, tile.y);
    const w = world.water[i];
    const lines = [
      `tile ${tile.x},${tile.y}  ${BIOME_NAMES[world.biome[i]]}`,
      `elev ${world.elevation[i].toFixed(3)}  temp ${world.temperature[i].toFixed(2)}  moist ${world.moisture[i].toFixed(2)}`,
      `flow ${world.flow[i].toFixed(0)}${w !== WaterType.None ? `  ${WATER_NAMES[w]} depth ${world.waterDepth[i].toFixed(3)}` : ''}`,
    ];
    this.tile.textContent = lines.join('\n');
  }

  /** Hovered local tile (when zoomed in far enough). */
  setLocal(info: { x: number; y: number; tile: LocalTile; village?: VillageLayout | null } | null): void {
    const key = info ? `${info.x},${info.y}` : '';
    if (key === this.lastLocalKey) return;
    this.lastLocalKey = key;
    if (!info) {
      this.local.textContent = '';
      return;
    }
    const t = info.tile;
    const object = t.object >= 0 ? `  ${OBJECT_SPRITES[t.object]}` : '';
    const village = info.village ? `\nvillage ${info.village.site.name}  (${info.village.houses} houses)` : '';
    this.local.textContent = `local ${info.x},${info.y}  ${BIOME_NAMES[t.biome]} · ${GROUND_NAMES[t.ground]}${object}${village}`;
  }

  /** Zoom and local chunk status. */
  setDetail(cssZoom: number, chunks: number, pending: number): void {
    const z = cssZoom >= 10 ? cssZoom.toFixed(0) : cssZoom.toFixed(1);
    const text = `zoom ${z} px/tile   chunks ${chunks}${pending > 0 ? `  (+${pending} pending)` : ''}`;
    if (text === this.lastDetailKey) return;
    this.lastDetailKey = text;
    this.detail.textContent = text;
  }

  dispose(): void {
    this.root.remove();
  }
}
