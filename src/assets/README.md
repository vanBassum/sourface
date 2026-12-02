Assets die via imports gebundeld worden (textures, shaders, audio, data).
Statische bestanden die ongewijzigd geserveerd moeten worden gaan in `/public`.

`terrain.png/.json` en `sprites.png/.json` worden gegenereerd met `npm run assets` (scripts/gen-assets.ts).
Ze zijn vervangbaar door andere pixelart met dezelfde layout en spritenamen (zie `src/game/world/local/ground.ts`, `vegetation.ts` en `village.ts`; dorpssprites komen uit scripts/assets/buildings.ts en decor.ts; dieren zijn bewegende sprites uit src/game/render/Ambience.ts).
