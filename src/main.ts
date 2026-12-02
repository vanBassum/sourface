import { Engine } from '@engine';
import { MainGame } from '@game/MainGame';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('Canvas #game not found');

const engine = new Engine(canvas);
void engine.run(new MainGame());

if (import.meta.hot) {
  import.meta.hot.dispose(() => engine.stop());
}
