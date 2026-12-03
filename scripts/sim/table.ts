/** Writing numbers in the columns of a report. */

export const cell = (text: string, width = 9): string => text.padStart(width);
export const cups = (n: number): string => n.toFixed(1);
export const dollars = (cents: number): string => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
export const signed = (n: number, f: (n: number) => string): string => (n >= 0 ? '+' : '-') + f(Math.abs(n)).replace('-', '');
export const share = (part: number, whole: number): string => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : '-');

/** What is known about a run, for a report's first line. */
export interface About {
  villages: number;
  days: number;
  noNeighbour: boolean;
}
