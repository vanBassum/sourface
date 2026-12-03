import spritesUrl from '@assets/sprites.png';
import spritesMeta from '@assets/sprites.json';

/** Style shared by the big windows (the workshop, the stand, stock): a wooden frame with parchment panels. */
export const PANEL_CSS = `
.lh-win.lh-wide { top: calc(50% - 10px); left: 50%; transform: translate(-50%, -50%); width: min(1060px, calc(100vw - 32px)); max-height: calc(100vh - 180px);
  padding: 0; background: #7a5232; border-color: #3a2414; box-shadow: inset 0 0 0 3px #9a6a40, 0 5px 0 #2e1d12; }
.lw-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px 0; }
.lw-plate { display: flex; align-items: center; gap: 10px; padding: 4px 18px 4px 10px; background: #5a3a22; color: #fbefd2; border: 3px solid #3a2414; border-radius: 9px;
  font-size: 24px; font-weight: 800; text-shadow: 0 2px 0 #2e1d12; box-shadow: inset 0 0 0 2px #7a5232; }
.lw-plate .lh-icon { width: 30px; }
.lw-panel { background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 10px; box-shadow: inset 0 0 0 2px #f6dfae; padding: 8px 10px; }
.lw-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: -8px -10px 8px; padding: 6px 10px; background: #6a462c; color: #fbefd2;
  font-size: 19px; font-weight: 800; border-radius: 6px 6px 0 0; text-shadow: 0 1px 0 #2e1d12; }
.lw-row { display: flex; align-items: center; gap: 8px; margin: 5px 0; white-space: nowrap; }
.lw-row > .lh-icon { width: 22px; }
.lw-matchbar { flex: 1; height: 18px; border: 2px solid #4a2f1e; border-radius: 9px; background: #e3cf9e; overflow: hidden; }
.lw-matchbar > i { display: block; height: 100%; background: linear-gradient(#8ad05a, #4f9a3a); }
.lh-sprite { display: block; image-rendering: pixelated; flex: none; }
.lh-portrait { display: block; flex: none; border: 3px solid #4a2f1e; border-radius: 10px; background: #fbefd2; }
`;

/** A div with classes around some cells. */
export const lw = (cls: string, ...cells: string[]): string => `<div class="${cls}">${cells.join('')}</div>`;

/** A button of a window: clicking it does `action` (`name:argument`, see `GameHud.act`). */
export const btn = (action: string, label: string, enabled = true, cls = ''): string =>
  `<button data-a="${action}"${cls ? ` class="${cls}"` : ''}${enabled ? '' : ' disabled'}>${label}</button>`;

/** Takes up the free room in a row, pushing what follows to the right. */
export const GROW = '<span class="lh-grow"></span>';

/** The head of a big window: its name plate, then `middle`, then the button that closes it. */
export const windowHead = (plateIcon: string, name: string, middle = GROW): string =>
  `<div class="lw-head"><span class="lw-plate">${plateIcon}${name}</span>${middle}${btn('close', '×', true, 'lh-close')}</div>`;

const ATLAS: { width: number; height: number; sprites: Record<string, { x: number; y: number; w: number; h: number }> } = spritesMeta;

/** A sprite in a painted scene: its corner `left` and `bottom` pixels from the scene's, in layer `z`. */
export const sceneSprite = (name: string, scale: number, left: number, bottom: number, z = 0): string =>
  sprite(name, scale, `left:${left}px;bottom:${bottom}px;z-index:${z};`);

/** A sprite of the game's art, `scale` times its size, as a pixelated block (empty if it is missing). */
export function sprite(name: string, scale: number, style = ''): string {
  const f = ATLAS.sprites[name];
  if (!f) return '';
  return `<span class="lh-sprite" style="width:${f.w * scale}px;height:${f.h * scale}px;background:url(${spritesUrl}) -${f.x * scale}px -${f.y * scale}px / ${ATLAS.width * scale}px ${ATLAS.height * scale}px;${style}"></span>`;
}
