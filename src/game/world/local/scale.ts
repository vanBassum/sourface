/** Local tiles per world tile (per axis). The world map is the zoomed-out view of the local terrain. */
export const LOCAL_SCALE = 16;
/** Local tiles per chunk (per axis). Chunks are generated on demand. */
export const CHUNK_SIZE = 64;
/** Extra ring of tiles generated around each chunk, so renderers can look across chunk borders. */
export const CHUNK_APRON = 1;
/** Art pixels per local tile: pixel-art assets are drawn at this resolution. */
export const ART_PER_LOCAL = 16;
/** Art pixels per world tile. Object positions snap to this grid. */
export const ART_PER_WORLD = LOCAL_SCALE * ART_PER_LOCAL;
