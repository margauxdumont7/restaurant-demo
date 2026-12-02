import { test } from "node:test";
import assert from "node:assert/strict";
import { removeAssignee, setAssignees, toggleSplitRemaining } from "./cartLines.js";

const guests = [{ id: "organizer" }, { id: "hugo" }, { id: "sam" }];
const cart = [
  { lineId: "a", price: 13, quantity: 1, assignees: ["sam"] },
  { lineId: "b", price: 7, quantity: 1 },
  { lineId: "c", price: 7.5, quantity: 1 },
];

test("« Partager le reste entre tous » attribue seulement les articles libres", () => {
  const on = toggleSplitRemaining(cart, guests);
  assert.deepEqual(on.map((l) => l.assignees), [["sam"], ["organizer", "hugo", "sam"], ["organizer", "hugo", "sam"]]);
});

test("un second clic annule, sans toucher aux attributions manuelles", () => {
  const off = toggleSplitRemaining(toggleSplitRemaining(cart, guests), guests);
  assert.deepEqual(off.map((l) => l.assignees), [["sam"], undefined, undefined]);
});

test("un article modifié à la main n'est plus annulé par le bouton", () => {
  let c = toggleSplitRemaining(cart, guests);
  c = removeAssignee(c, "b", "hugo");
  c = toggleSplitRemaining(c, guests);
  assert.deepEqual(c.map((l) => l.assignees), [["sam"], ["organizer", "sam"], undefined]);
});

test("retirer la dernière personne d'un article le rend non attribué", () => {
  const c = removeAssignee(cart, "a", "sam");
  assert.equal(c[0].assignees, undefined);
  assert.deepEqual(setAssignees(cart, "b", []).map((l) => l.assignees)[1], undefined);
});
