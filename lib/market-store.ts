import "server-only";
import { bonds, indices, stocks } from "../app/data";

export type QuoteKind = "stock" | "bond" | "index";

const market = {
  stocks: stocks.map((s) => ({ ...s })),
  bonds: bonds.map((b) => ({ ...b })),
  indices: indices.map((i) => ({ ...i })),
};

export function getMarket() {
  return {
    stocks: market.stocks.map((s) => ({ ...s })),
    bonds: market.bonds.map((b) => ({ ...b })),
    indices: market.indices.map((i) => ({ ...i })),
  };
}

export function updateQuote(
  kind: QuoteKind,
  code: string,
  price: number,
  change?: number,
) {
  if (kind === "stock") {
    const row = market.stocks.find((s) => s.code === code);
    if (!row) return false;
    row.price = price;
    return true;
  }
  if (kind === "bond") {
    const row = market.bonds.find((b) => b.code === code);
    if (!row) return false;
    row.price = price;
    return true;
  }
  const row = market.indices.find((i) => i.code === code);
  if (!row) return false;
  row.price = price;
  if (typeof change === "number") row.change = change;
  return true;
}
