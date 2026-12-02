import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocate,
  computeSplit,
  formatEuro,
  fractionLabel,
  validateGuestName,
  guestIdFor,
} from "./split.js";

// Données d'exemple de la spec (section 4), avec les crevettes partagées
// à parts égales entre Léa et Inès (le partage inégal a été retiré).
const guests = [
  { id: "organizer", name: "Léa" },
  { id: "hugo", name: "Hugo" },
  { id: "ines", name: "Inès" },
  { id: "sam", name: "Sam" },
];
const line = (lineId, name, price, assignees) => ({ lineId, name, price, quantity: 1, assignees });

const cart = [
  line("p1", "Pizza Margherita", 13, ["organizer", "hugo", "ines"]),
  line("p2", "Pizza Margherita", 13, ["hugo", "sam"]),
  line("b", "Burger classique", 14, ["sam"]),
  line("g", "Crevettes à l'ail", 9.5, ["organizer", "ines"]),
  line("t", "Tiramisu", 7, ["ines"]),
  line("c", "Moelleux au chocolat", 7.5, ["organizer", "hugo", "ines", "sam"]),
];

test("exemple : sous-total, taxe et total par personne", () => {
  const split = computeSplit(cart, guests);
  const rows = split.people.map((p) => [p.subtotal, p.tax, p.total]);
  assert.deepEqual(rows, [
    [1097, 220, 1317],
    [1271, 254, 1525],
    [1795, 359, 2154],
    [2237, 447, 2684],
  ]);
  assert.equal(split.subtotal, 6400);
  assert.equal(split.tax, 1280);
  assert.equal(split.total, 7680);
  assert.equal(split.allAssigned, true);
});

test("invariant : la somme des totaux individuels = total de la commande", () => {
  const split = computeSplit(cart, guests);
  assert.equal(split.people.reduce((s, p) => s + p.total, 0), split.total);
});

test("l'ordre de la liste d'invités ne change pas l'ordre d'assignation", () => {
  const shuffled = cart.map((l) => ({ ...l, assignees: [...l.assignees].reverse() }));
  assert.deepEqual(computeSplit(shuffled, guests), computeSplit(cart, guests));
});

test("E1 : 7,50 € partagés à 4, les centimes restants vont à Léa puis Hugo", () => {
  assert.deepEqual(allocate(750, [1, 1, 1, 1]), [188, 188, 187, 187]);
});

test("CA4 : 13,00 € partagés à 3 donnent 4,34 / 4,33 / 4,33", () => {
  assert.deepEqual(allocate(1300, [1, 1, 1]), [434, 433, 433]);
});

test("les lignes non attribuées sont comptées et ne sont facturées à personne", () => {
  const split = computeSplit([...cart, line("x", "Bruschetta", 6.5)], guests);
  assert.equal(split.unassignedCount, 1);
  assert.equal(split.people.reduce((s, p) => s + p.subtotal, 0), 6400);
});

test("format des montants en français", () => {
  assert.equal(formatEuro(1506), "15,06 €");
  assert.equal(formatEuro(0), "0,00 €");
});

test("fractions", () => {
  assert.equal(fractionLabel(1, 3), "⅓");
  assert.equal(fractionLabel(1, 1), "");
  assert.equal(fractionLabel(1, 11), "1/11");
});

test("CA19 : prénom vide, trop long ou déjà pris (sans tenir compte de la casse)", () => {
  assert.ok(validateGuestName("   ", guests).error);
  assert.equal(validateGuestName("hugo", guests).error, "Hugo fait déjà partie du groupe.");
  assert.ok(validateGuestName("x".repeat(21), guests).error);
  assert.deepEqual(validateGuestName("  Zoé ", guests), { name: "Zoé" });
  assert.deepEqual(validateGuestName("Hugo", guests, "hugo"), { name: "Hugo" });
});

test("ids d'invités utilisables dans une URL et uniques", () => {
  assert.equal(guestIdFor("Inès", []), "ines");
  assert.equal(guestIdFor("Hugo", ["hugo"]), "hugo-2");
});
