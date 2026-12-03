/**
 * Painted head-and-shoulders portraits for the menus (src/assets/portraits, 128 px square). Who has which portrait
 * is decided here; the names are the file names.
 */
const URLS = import.meta.glob<string>('../../assets/portraits/*.png', { eager: true, import: 'default' });

export type PortraitName =
  | 'sam' | 'mum' | 'neighbour'
  | 'kid_bandana' | 'kid_bluecap' | 'kid_headband' | 'kid_buns' | 'kid_strawhat' | 'kid_glasses' | 'farmer' | 'woman_scarf'
  | 'man_beard' | 'grandma' | 'grandpa_moustache' | 'chef' | 'old_man_beret';

/**
 * The helper sprites `helper_<i>` (scripts/assets/people.ts) and the portrait nearest to each: cap or hair, its
 * colour, skin. The sprites were drawn first, so they match only roughly.
 */
const HELPER_PORTRAITS: readonly PortraitName[] = ['kid_bandana', 'kid_bluecap', 'kid_headband', 'kid_buns', 'kid_strawhat', 'farmer', 'kid_glasses', 'woman_scarf'];

/** The portrait of a kid of the business, by their sprite (`kid` is Sam); null if there is none. */
export function workerPortrait(look: string): PortraitName | null {
  if (look === 'kid') return 'sam';
  const helper = /^helper_(\d+)$/.exec(look);
  return helper ? (HELPER_PORTRAITS[Number(helper[1])] ?? null) : null;
}

/** A portrait `size` CSS pixels square, as an <img> (empty if the file is missing). */
export function portrait(name: PortraitName, size: number): string {
  const url = URLS[`../../assets/portraits/${name}.png`];
  return url ? `<img class="lh-portrait" src="${url}" width="${size}" height="${size}" alt="">` : '';
}
