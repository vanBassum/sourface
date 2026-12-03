import type { Flavour, Remark } from './Recipe';

/** The books of one day. */
export interface Ledger {
  day: number;
  sold: number;
  /** Cents. */
  revenue: number;
  /** Spent on ingredients. */
  supplies: number;
  /** Spent on building. */
  building: number;
  /** Thirsty passers-by who found the stand sold out. */
  missed: number;
  /** Thirsty passers-by who found it too expensive. */
  pricey: number;
  /** Customers who left the line angry. */
  angry: number;
  /** Tips on top of the price, cents. */
  tips: number;
  /** Summed match (0..1) of the cups sold: divided by `sold`, how much to people's taste they were. */
  liked: number;
  /** Customers who found their cup too sour, too sweet or too watery. */
  complaints: Record<Flavour, number>;
  /** What customers thought of their cups: how many thought each. */
  remarks: Record<Remark, number>;
  /** Paid to employees. */
  wages: number;
  /** Taken from the money box at night by the girl next door. */
  stolen: number;
}

export const newLedger = (day: number): Ledger => ({
  day, sold: 0, revenue: 0, supplies: 0, building: 0, missed: 0, pricey: 0, angry: 0, tips: 0, liked: 0, complaints: { sour: 0, sweet: 0, light: 0 }, wages: 0, stolen: 0,
  remarks: { perfect: 0, lessSour: 0, moreSour: 0, lessSweet: 0, moreSweet: 0, lessLight: 0, moreLight: 0 },
});

/** Money gone on a day: spent on ingredients, building and wages, and stolen. */
export const spent = (l: Ledger): number => l.supplies + l.building + l.wages + l.stolen;
/** Money earned on a day minus what was spent. */
export const profit = (l: Ledger): number => l.revenue + l.tips - spent(l);
