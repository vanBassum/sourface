import spritesUrl from '@assets/sprites.png';
import spritesMeta from '@assets/sprites.json';

/** Style of the big windows (the workshop, the stand, stock): a wooden frame with parchment panels. */
export const PANEL_CSS = `
.lh-win.lh-wide { top: calc(50% - 10px); left: 50%; transform: translate(-50%, -50%); width: min(1060px, calc(100vw - 32px)); max-height: calc(100vh - 180px);
  padding: 0; background: #7a5232; border-color: #3a2414; box-shadow: inset 0 0 0 3px #9a6a40, 0 5px 0 #2e1d12; }
.lw-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px 0; }
.lw-plate { display: flex; align-items: center; gap: 10px; padding: 4px 18px 4px 10px; background: #5a3a22; color: #fbefd2; border: 3px solid #3a2414; border-radius: 9px;
  font-size: 24px; font-weight: 800; text-shadow: 0 2px 0 #2e1d12; box-shadow: inset 0 0 0 2px #7a5232; }
.lw-plate .lh-icon { width: 30px; }
.lw-cols { display: grid; grid-template-columns: 220px minmax(300px, 1fr) minmax(290px, 1fr); gap: 10px; padding: 10px 12px; }
@media (max-width: 920px) { .lw-cols { grid-template-columns: 1fr; } }
.lw-panel { background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 10px; box-shadow: inset 0 0 0 2px #f6dfae; padding: 8px 10px; }
.lw-right { display: flex; flex-direction: column; gap: 10px; }
.lw-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: -8px -10px 8px; padding: 6px 10px; background: #6a462c; color: #fbefd2;
  font-size: 19px; font-weight: 800; border-radius: 6px 6px 0 0; text-shadow: 0 1px 0 #2e1d12; }
.lw-sec { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px -4px 6px; padding: 4px 8px; background: #f1dcae; border-radius: 6px; font-size: 16px; font-weight: 800; }
.lw-sec small { font-weight: 600; opacity: 0.7; }
.lw-item-wrap { position: relative; margin-bottom: 6px; }
.lh .lw-item { width: 100%; height: auto; display: flex; align-items: center; gap: 8px; padding: 6px 34px 6px 8px; text-align: left; background: #fff6df;
  border: 2px solid #d9bf8c; box-shadow: none; border-radius: 8px; font-weight: 700; }
.lh .lw-item:hover { background: #fff0c8; }
.lh .lw-item.on { color: #3a2a1c; background: #f8de7a; border-color: #d79e24; box-shadow: 0 0 0 2px #f6c94a; }
.lw-item .lh-icon { width: 20px; }
.lw-item small { display: block; font-size: 12px; font-weight: 600; opacity: 0.75; }
.lh .lw-star { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); min-width: 0; height: auto; padding: 0 3px; background: none; border: 0; box-shadow: none;
  font-size: 21px; line-height: 1; color: #c8a878; }
.lh .lw-star:hover { background: none; color: #e8a81c; }
.lh .lw-star.on { color: #e8a81c; background: none; box-shadow: none; text-shadow: 0 1px 0 #6a462c; }
.lh .lw-new { width: 100%; height: auto; padding: 8px; background: none; border: 2px dashed #c4a06a; box-shadow: none; font-weight: 700; }
.lh .lw-new:hover { background: #fff0c8; }
.lh .lw-plus { min-width: 30px; height: 30px; padding: 0; border-radius: 50%; background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; font-size: 20px; line-height: 1; }
.lw-title { display: flex; align-items: center; gap: 10px; }
.lw-title .lh-icon { width: 64px; }
.lw-name { font-size: 24px; font-weight: 800; line-height: 1.1; }
.lw-name small { font-size: 16px; font-weight: 700; opacity: 0.75; }
.lh .lw-pen { min-width: 0; height: auto; padding: 0 4px; background: none; border: 0; box-shadow: none; font-size: 18px; }
.lw-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.lw-chip { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 7px; font-size: 13px; font-weight: 700; }
.lw-chip .lh-icon { width: 14px; }
.lw-chip.warn { border-color: #d0703c; color: #a8432f; }
.lh button.lw-chip { height: auto; min-width: 0; box-shadow: none; }
.lw-total { display: inline-flex; align-items: center; gap: 6px; padding: 1px 4px 1px 10px; background: #5a3a22; color: #fbefd2; border-radius: 7px; font-size: 14px; }
.lw-ok, .lw-no { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; flex: none; border-radius: 50%; color: #fff; font-size: 13px;
  font-weight: 900; border: 2px solid #2e5a1e; background: #5aa83a; }
.lw-no { border-color: #7a2a1e; background: #c8483c; }
.lw-row { display: flex; align-items: center; gap: 8px; margin: 5px 0; white-space: nowrap; }
.lw-row > .lh-icon { width: 22px; }
.lw-label { min-width: 74px; font-weight: 700; }
.lw-label small { display: block; font-size: 11px; font-weight: 600; opacity: 0.7; margin-top: -3px; }
.lw-slider { -webkit-appearance: none; appearance: none; flex: 1; min-width: 80px; height: 14px; margin: 0; border-radius: 7px; border: 2px solid #b48a5a;
  background: linear-gradient(to right, var(--c) var(--p), #e3cf9e var(--p)); cursor: pointer; }
.lw-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; border-radius: 50%; background: #fbefd2; border: 3px solid #6a462c; box-shadow: 0 2px 0 #2e1d12; }
.lw-slider::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: #fbefd2; border: 3px solid #6a462c; box-shadow: 0 2px 0 #2e1d12; }
.lw-box { min-width: 50px; text-align: center; padding: 1px 6px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 6px; font-weight: 800; font-size: 16px; }
.lw-bar { position: relative; flex: 1; min-width: 80px; height: 14px; border: 2px solid #b48a5a; border-radius: 4px; background: #e3cf9e; overflow: hidden; }
.lw-bar::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(to right, transparent 0 calc(10% - 2px), rgba(74, 47, 30, 0.3) calc(10% - 2px) 10%); }
.lw-bar > .fill { position: absolute; top: 0; bottom: 0; left: 0; background: var(--c); }
.lw-bar > .range { position: absolute; top: 0; bottom: 0; background: #7cc04a; }
.lw-bar > .best { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: #2e3a1c; z-index: 1; }
.lw-bar > .now { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: #fbefd2; border: 1px solid #6a462c; z-index: 1; }
.lw-score { min-width: 48px; text-align: right; font-weight: 800; }
.lw-score small { font-weight: 600; opacity: 0.6; }
.lw-legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 6px; font-size: 12px; opacity: 0.85; }
.lw-legend i { display: inline-block; vertical-align: middle; margin-right: 4px; }
.lw-city { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 6px; }
.lw-city > span { display: flex; align-items: center; gap: 6px; padding: 2px 16px; background: #8a6040; color: #fbefd2; border-radius: 7px; font-weight: 800; font-size: 17px; }
.lw-city .lh-icon { width: 14px; }
.lw-match { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; }
.lw-medal { display: flex; align-items: center; gap: 8px; }
.lw-medal .lh-icon { width: 40px; }
.lw-matchbar { flex: 1; height: 18px; border: 2px solid #4a2f1e; border-radius: 9px; background: #e3cf9e; overflow: hidden; }
.lw-matchbar > i { display: block; height: 100%; background: linear-gradient(#8ad05a, #4f9a3a); }
.lw-checks { display: grid; grid-template-columns: 1fr auto; gap: 10px; margin-top: 8px; }
.lw-tipbox { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 6px 12px; background: #fff6df; border: 2px solid #d9bf8c;
  border-radius: 8px; font-weight: 800; }
.lw-tipbox b { display: flex; align-items: center; gap: 6px; font-size: 26px; }
.lw-tipbox .lh-icon { width: 32px; }
.lw-foot { display: flex; align-items: center; gap: 8px; padding: 0 12px 12px; flex-wrap: wrap; }
.lh .lw-foot > button { height: 38px; padding: 0 16px; }
.lh button.lw-save { background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; }
.lh button.lw-save:hover { background: #6cc046; }
.lw-hint { flex: 1; min-width: 260px; display: flex; align-items: center; gap: 10px; padding: 5px 12px; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 9px; font-size: 14px; }
.lw-hint .lh-icon { width: 18px; }
.lh-sprite { display: block; image-rendering: pixelated; flex: none; }
`;

/** A div with classes around some cells. */
export const lw = (cls: string, ...cells: string[]): string => `<div class="${cls}">${cells.join('')}</div>`;

/** A part that follows a slider while it is dragged (see `patch` in the windows that use it). */
export const live = (key: string, html: string, tag = 'div', cls = ''): string => `<${tag} data-live="${key}"${cls ? ` class="${cls}"` : ''}>${html}</${tag}>`;

const ATLAS = spritesMeta as unknown as { sprites: Record<string, { x: number; y: number; w: number; h: number }> };
const ATLAS_W = 256;
const ATLAS_H = 640;

/** A sprite of the game's art, `scale` times its size, as a pixelated block (empty if it is missing). */
export function sprite(name: string, scale: number, style = ''): string {
  const f = ATLAS.sprites[name];
  if (!f) return '';
  return `<span class="lh-sprite" style="width:${f.w * scale}px;height:${f.h * scale}px;background:url(${spritesUrl}) -${f.x * scale}px -${f.y * scale}px / ${ATLAS_W * scale}px ${ATLAS_H * scale}px;${style}"></span>`;
}
