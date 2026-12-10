// Shared shape of the `menu` broadcast — docs/spec/realtime-contract.md
export type Reason = { kind: 'up' | 'down'; text: string };

export type Dish = {
  id: string;
  name: string;
  base_price: number;
  price: number;
  sales_today: number;
  adj: number;
  raw: number;
  popularity: number;
  band_low: number;
  band_high: number;
  reasons: Reason[];
  /** false when any ingredient has less than one portion left */
  available?: boolean;
};

export type Policy = { down_cold: number; down_star: number; up_cold: number; up_star: number };

/** One of the latest orders, as in the public snapshot (no names). */
export type PublicOrder = { id: number; dish_id: string; name: string; price: number | null; base_price: number | null; at: string;
  /** sim-xxxxxx, anon-xxxxxx, or the account's name; null for pre-login orders */
  who: string | null };

/** Ingredient state in the public snapshot. `low`: some dish can no longer be made. */
export type PublicIngredient = { id: string; name: string; unit: 'kg' | 'u'; stock: number; days: number; low: boolean };

export type Snapshot = {
  at: string; policy: Policy; dishes: Dish[]; recent?: PublicOrder[]; ingredients?: PublicIngredient[];
};

/** Broadcast on topic `menu`, event `restock`, by announce_restock(). */
export type RestockNotice = { ingredient_id: string; name: string; seconds: number };
