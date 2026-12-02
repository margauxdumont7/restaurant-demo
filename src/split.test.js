import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocate,
  computeSplit,
  fractionLabel,
  validateGuestName,
  guestIdFor,
} from "./split.js";

// Example data from the spec, section 4.
const guests = [
  { id: "organizer", name: "Léa" },
  { id: "hugo", name: "Hugo" },
  { id: "ines", name: "Inès" },
  { id: "sam", name: "Sam" },
];
const line = (lineId, name, price, split) => ({ lineId, name, price, quantity: 1, split });
const equal = (...ids) => ({ mode: "equal", weights: Object.fromEntries(ids.map((id) => [id, 1])) });

const cart = [
  line("p1", "Margherita Pizza", 13, equal("organizer", "hugo", "ines")),
  line("p2", "Margherita Pizza", 13, equal("hugo", "sam")),
  line("b", "Classic Burger", 14, equal("sam")),
  line("g", "Garlic Prawns", 9.5, { mode: "custom", weights: { organizer: 2, ines: 1 } }),
  line("t", "Tiramisu", 7, equal("ines")),
  line("c", "Chocolate Lava Cake", 7.5, equal("organizer", "hugo", "ines", "sam")),
];

test("spec example: per-person subtotal, tax and total", () => {
  const split = computeSplit(cart, guests);
  const rows = split.people.map((p) => [p.subtotal, p.tax, p.total]);
  assert.deepEqual(rows, [
    [1255, 251, 1506],
    [1271, 254, 1525],
    [1637, 328, 1965],
    [2237, 447, 2684],
  ]);
  assert.equal(split.subtotal, 6400);
  assert.equal(split.tax, 1280);
  assert.equal(split.total, 7680);
  assert.equal(split.allAssigned, true);
});

test("invariant: personal totals add up to the order total", () => {
  const split = computeSplit(cart, guests);
  assert.equal(split.people.reduce((s, p) => s + p.total, 0), split.total);
});

test("E1: €7.50 split in 4, leftover cents go to Léa then Hugo", () => {
  assert.deepEqual(allocate(750, [1, 1, 1, 1]), [188, 188, 187, 187]);
});

test("CA4: €13.00 split in 3 gives 4.34 / 4.33 / 4.33", () => {
  assert.deepEqual(allocate(1300, [1, 1, 1]), [434, 433, 433]);
});

test("E2: €9.50 split 2 parts / 1 part gives 6.33 / 3.17", () => {
  assert.deepEqual(allocate(950, [2, 1]), [633, 317]);
});

test("unassigned lines are counted and not charged to anyone", () => {
  const split = computeSplit([...cart, line("x", "Bruschetta", 6.5)], guests);
  assert.equal(split.unassignedCount, 1);
  assert.equal(split.people.reduce((s, p) => s + p.subtotal, 0), 6400);
});

test("fraction labels", () => {
  assert.equal(fractionLabel(1, 3), "⅓");
  assert.equal(fractionLabel(2, 3), "⅔");
  assert.equal(fractionLabel(2, 4), "½");
  assert.equal(fractionLabel(1, 1), "");
  assert.equal(fractionLabel(3, 11), "3/11");
});

test("CA19: empty or duplicate (case-insensitive) names are rejected", () => {
  assert.ok(validateGuestName("   ", guests).error);
  assert.ok(validateGuestName("hugo", guests).error);
  assert.ok(validateGuestName("x".repeat(21), guests).error);
  assert.deepEqual(validateGuestName("  Zoé ", guests), { name: "Zoé" });
  assert.deepEqual(validateGuestName("Hugo", guests, "hugo"), { name: "Hugo" });
});

test("guest ids are URL-safe and unique", () => {
  assert.equal(guestIdFor("Inès", []), "ines");
  assert.equal(guestIdFor("Hugo", ["hugo"]), "hugo-2");
});
