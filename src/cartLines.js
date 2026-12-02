// Cart lines with a stable `lineId`, so each line can carry its own split.
// line = { lineId, id, name, price, emoji, quantity, split? }
// split = { mode: "equal" | "custom", weights: { [guestId]: number } }
import { addToCart } from "./utils/cartQuantity.js";

let seq = 0;
export function newLineId() {
  seq += 1;
  return `l${Date.now().toString(36)}${seq.toString(36)}`;
}

/**
 * Split off: same dishes are grouped (current behaviour).
 * Split on: every add creates its own unassigned line (R5).
 */
export function addDish(cart, dish, splitEnabled) {
  if (splitEnabled) return [...cart, { ...dish, quantity: 1, lineId: newLineId() }];
  return addToCart(cart, dish).map((l) => (l.lineId ? l : { ...l, lineId: newLineId() }));
}

/** Turning split on: "Pizza x2" becomes two lines that can be assigned separately. */
export function explodeLines(cart) {
  return cart.flatMap((line) =>
    Array.from({ length: line.quantity }, (_, i) => ({
      ...line,
      quantity: 1,
      lineId: i === 0 ? line.lineId : newLineId(),
    }))
  );
}

/** Turning split off: back to one line per dish, assignments dropped. */
export function mergeLines(cart) {
  const merged = [];
  for (const line of cart) {
    const existing = merged.find((l) => l.id === line.id);
    if (existing) existing.quantity += line.quantity;
    else merged.push({ ...line, split: undefined });
  }
  return merged;
}

/** E3 — remove a guest from every line; a line left with nobody becomes unassigned. */
export function removeGuestFromLines(cart, guestId) {
  return cart.map((line) => {
    if (!line.split?.weights[guestId]) return line;
    const weights = { ...line.split.weights };
    delete weights[guestId];
    const ids = Object.keys(weights).filter((id) => weights[id] > 0);
    if (ids.length === 0) return { ...line, split: undefined };
    const mode = ids.length === 1 ? "equal" : line.split.mode;
    return { ...line, split: { mode, weights: mode === "equal" ? Object.fromEntries(ids.map((id) => [id, 1])) : weights } };
  });
}

export function linesWithGuest(cart, guestId) {
  return cart.filter((line) => line.split?.weights[guestId] > 0).length;
}

/** US6 — split every unassigned line equally between all guests. */
export function splitRemainingEqually(cart, guests) {
  const weights = Object.fromEntries(guests.map((g) => [g.id, 1]));
  return cart.map((line) => (line.split ? line : { ...line, split: { mode: "equal", weights } }));
}
