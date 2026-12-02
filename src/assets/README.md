Assets die via imports gebundeld worden (textures, shaders, audio, data).
Statische bestanden die ongewijzigd geserveerd moeten worden gaan in `/public`.

`terrain.png/.json` en `sprites.png/.json` worden gegenereerd met `npm run assets` (scripts/gen-assets.ts).
`sprites_depth.png` hoort bij `sprites.png`: per pixel de diepte (16 bit in rood+groen, blauw = gezet), zodat gebouwen per pixel voor of achter mensen vallen in de isometrische weergave.
Huizen, kramen, schuren, hekken, muren en heggen worden in 3D gemodelleerd (scripts/assets/iso.ts + iso-models.ts); hekken/muren/heggen bestaan per buurmasker (`fence_0..15` enz.).
Huizen zijn varianten van één model (`house()` in iso-models.ts: materiaal per verdieping, dakvorm en -bedekking, dakkapel, aanbouw, werkplaats); de footprint per sprite moet kloppen met `HOUSES` in village.ts.
Bekijk sprites los met `npm run preview-sprites -- <uit.png> <naam> [naam...]`.
Ze zijn vervangbaar door andere pixelart met dezelfde layout en spritenamen (zie `src/game/world/local/ground.ts`, `vegetation.ts` en `village.ts`; dorpssprites komen uit scripts/assets/buildings.ts en decor.ts; dieren zijn bewegende sprites uit src/game/render/Ambience.ts).
