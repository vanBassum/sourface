export interface Texture2DOptions {
  filter?: 'nearest' | 'linear';
  wrap?: 'clamp' | 'repeat';
  /**
   * Builds mipmaps up to this level when an image is uploaded (pixel art: nearest within a level,
   * linear between levels). Keep atlas cells aligned to 2^level pixels to avoid bleeding.
   */
  mipLevels?: number;
}

/** Thin wrapper around an RGBA8 WebGL2 texture. */
export class Texture2D {
  readonly handle: WebGLTexture;
  width = 0;
  height = 0;
  private readonly gl: WebGL2RenderingContext;
  private readonly mipLevels: number;

  constructor(gl: WebGL2RenderingContext, opts: Texture2DOptions = {}) {
    this.gl = gl;
    this.handle = gl.createTexture();
    this.mipLevels = opts.mipLevels ?? 0;
    const filter = opts.filter === 'linear' ? gl.LINEAR : gl.NEAREST;
    const wrap = opts.wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.bindTexture(gl.TEXTURE_2D, this.handle);
    const minFilter = this.mipLevels > 0 ? (filter === gl.LINEAR ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_LINEAR) : filter;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, this.mipLevels);
  }

  /** Uploads RGBA8 pixels; reallocates storage when the size changes. */
  uploadRGBA8(width: number, height: number, data: Uint8Array): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.handle);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (width !== this.width || height !== this.height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      this.width = width;
      this.height = height;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    }
    if (this.mipLevels > 0) gl.generateMipmap(gl.TEXTURE_2D);
  }

  /**
   * Uploads an image with premultiplied alpha (so mipmaps of transparent sprites stay clean).
   * `raw` uploads the bytes exactly as stored instead (data, not colour): no premultiplying, no colour conversion.
   */
  uploadImage(image: TexImageSource & { width: number; height: number }, raw = false): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.handle);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !raw);
    if (raw) gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    this.width = image.width;
    this.height = image.height;
    if (this.mipLevels > 0) gl.generateMipmap(gl.TEXTURE_2D);
  }

  bind(unit = 0): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.handle);
  }

  dispose(): void {
    this.gl.deleteTexture(this.handle);
  }
}
