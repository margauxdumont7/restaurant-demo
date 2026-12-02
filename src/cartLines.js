// Lignes du panier avec un `lineId` stable, pour que chaque ligne porte sa propre répartition.
// line = { lineId, id, name, price, emoji, quantity, assignees?, bulk? }
//   assignees : ids des personnes qui partagent l'article (à parts égales)
//   bulk      : true si l'article a été attribué par « Partager le reste entre tous »
import { addToCart } from "./utils/cartQuantity.js";

let seq = 0;
export function newLineId() {
  seq += 1;
  return `l${Date.now().toString(36)}${seq.toString(36)}`;
}

/**
 * Partage désactivé : les plats identiques sont regroupés (comportement actuel).
 * Partage activé : chaque ajout crée sa propre ligne, non attribuée (R5).
 */
export function addDish(cart, dish, splitEnabled) {
  if (splitEnabled) return [...cart, { ...dish, quantity: 1, lineId: newLineId() }];
  return addToCart(cart, dish).map((l) => (l.lineId ? l : { ...l, lineId: newLineId() }));
}

/** Activation du partage : « Pizza x2 » devient deux lignes attribuables séparément. */
export function explodeLines(cart) {
  return cart.flatMap((line) =>
    Array.from({ length: line.quantity }, (_, i) => ({
      ...line,
      quantity: 1,
      lineId: i === 0 ? line.lineId : newLineId(),
    }))
  );
}

/** Désactivation du partage : une ligne par plat, attributions effacées. */
export function mergeLines(cart) {
  const merged = [];
  for (const line of cart) {
    const existing = merged.find((l) => l.id === line.id);
    if (existing) existing.quantity += line.quantity;
    else merged.push({ ...line, assignees: undefined, bulk: false });
  }
  return merged;
}

/** Attribution manuelle d'une ligne (remplace une éventuelle attribution « en bloc »). */
export function setAssignees(cart, lineId, assignees) {
  return cart.map((l) =>
    l.lineId === lineId ? { ...l, assignees: assignees.length ? assignees : undefined, bulk: false } : l
  );
}

/** Retire une personne d'un seul article ; s'il ne reste personne, l'article redevient non attribué. */
export function removeAssignee(cart, lineId, guestId) {
  const line = cart.find((l) => l.lineId === lineId);
  return setAssignees(cart, lineId, (line?.assignees ?? []).filter((id) => id !== guestId));
}

/** E3 — retire un invité de tous les articles. */
export function removeGuestFromLines(cart, guestId) {
  return cart.map((line) => {
    if (!line.assignees?.includes(guestId)) return line;
    const assignees = line.assignees.filter((id) => id !== guestId);
    return assignees.length ? { ...line, assignees } : { ...line, assignees: undefined, bulk: false };
  });
}

export function linesWithGuest(cart, guestId) {
  return cart.filter((line) => line.assignees?.includes(guestId)).length;
}

export function hasBulkLines(cart) {
  return cart.some((l) => l.bulk);
}

/**
 * US6 — bascule « Partager le reste entre tous ».
 * Activée : chaque article non attribué est partagé entre tout le monde.
 * Désactivée : seuls les articles attribués par ce bouton redeviennent non attribués ;
 * les attributions faites à la main ne bougent pas.
 */
export function toggleSplitRemaining(cart, guests) {
  if (hasBulkLines(cart)) {
    return cart.map((l) => (l.bulk ? { ...l, assignees: undefined, bulk: false } : l));
  }
  const everyone = guests.map((g) => g.id);
  return cart.map((l) => (l.assignees?.length ? l : { ...l, assignees: everyone, bulk: true }));
}
