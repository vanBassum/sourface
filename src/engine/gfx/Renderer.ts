export type RGBA = readonly [number, number, number, number];

/** Owns the WebGL2 context and keeps the drawing buffer in sync with the canvas size. */
export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  width = 0;
  height = 0;
  onResize: ((width: number, height: number) => void) | null = null;
  private readonly observer: ResizeObserver;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL2 is not supported in this browser.');
    this.gl = gl;

    this.observer = new ResizeObserver(() => this.syncSize());
    this.observer.observe(canvas);
    this.syncSize();
  }

  clear(color: RGBA = [0, 0, 0, 1]): void {
    const { gl } = this;
    gl.clearColor(color[0], color[1], color[2], color[3]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  dispose(): void {
    this.observer.disconnect();
  }

  private syncSize(): void {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (w === this.width && h === this.height) return;
    this.canvas.width = this.width = w;
    this.canvas.height = this.height = h;
    this.gl.viewport(0, 0, w, h);
    this.onResize?.(w, h);
  }
}
