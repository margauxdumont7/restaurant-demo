// Calculs du partage de l'addition (règles R6 à R12 de la spec).
// Tout est calculé en centimes entiers, jamais en flottants.
// Un article est toujours partagé à parts égales entre les personnes cochées
// (line.assignees = liste d'ids d'invités).

export const TAX_RATE_PERCENT = 20;
export const MAX_GUESTS = 8;
export const MAX_NAME_LENGTH = 20;

/** R6 — prix d'une ligne du panier, en centimes. */
export function lineCents(line) {
  return Math.round(line.price * 100) * (line.quantity ?? 1);
}

/**
 * R7 + R8 — répartit `total` centimes selon des `weights` entiers, avec la
 * méthode du plus fort reste. En cas d'égalité, l'ordre de la liste départage
 * (l'organisateur en premier). La somme des parts est toujours égale à `total`.
 */
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const shares = weights.map((w) => Math.floor((total * w) / sum));
  const remainders = weights.map((w) => (total * w) % sum);
  const left = total - shares.reduce((a, b) => a + b, 0);
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => remainders[b] - remainders[a] || a - b);
  for (let k = 0; k < left; k++) shares[order[k]] += 1;
  return shares;
}

/** Personnes assignées à une ligne, dans l'ordre de la liste d'invités. */
export function lineAssignees(line, guests) {
  const ids = line.assignees ?? [];
  return guests.filter((g) => ids.includes(g.id));
}

/** Part de chaque personne sur une ligne (partage égal), en centimes. */
export function lineShares(line, guests) {
  const people = lineAssignees(line, guests);
  const amounts = allocate(lineCents(line), people.map(() => 1));
  return people.map((g, i) => ({ guestId: g.id, count: people.length, cents: amounts[i] }));
}

export function taxOf(subtotalCents) {
  return Math.round((subtotalCents * TAX_RATE_PERCENT) / 100);
}

/**
 * Répartition complète de la commande (R9 à R11).
 * La taxe est répartie au prorata des sous-totaux, avec la même méthode du plus
 * fort reste : la somme des totaux individuels est toujours égale au total.
 */
export function computeSplit(cart, guests) {
  const subtotal = cart.reduce((sum, line) => sum + lineCents(line), 0);
  const tax = taxOf(subtotal);

  const people = guests.map((g) => ({
    guestId: g.id,
    name: g.name,
    items: [],
    subtotal: 0,
    tax: 0,
    total: 0,
  }));
  const byId = Object.fromEntries(people.map((p) => [p.guestId, p]));

  let unassignedCount = 0;
  let assignedSubtotal = 0;
  for (const line of cart) {
    const shares = lineShares(line, guests);
    if (shares.length === 0) {
      unassignedCount += 1;
      continue;
    }
    assignedSubtotal += lineCents(line);
    for (const s of shares) {
      const person = byId[s.guestId];
      person.items.push({
        lineId: line.lineId,
        name: line.name,
        emoji: line.emoji,
        quantity: line.quantity ?? 1,
        num: 1,
        den: s.count,
        cents: s.cents,
      });
      person.subtotal += s.cents;
    }
  }

  // Tant que des lignes ne sont pas attribuées, seule la partie attribuée est
  // taxée par personne. Une fois tout attribué, c'est exactement la taxe totale.
  const taxes = allocate(taxOf(assignedSubtotal), people.map((p) => p.subtotal));
  people.forEach((p, i) => {
    p.tax = taxes[i];
    p.total = p.subtotal + p.tax;
  });

  return {
    subtotal,
    tax,
    total: subtotal + tax,
    people,
    unassignedCount,
    allAssigned: unassignedCount === 0,
  };
}

// ─── Affichage (R12) ─────────────────────────────────────

/** Format français : 15,06 € (espace insécable avant €). */
export function formatEuro(cents) {
  return (cents / 100).toFixed(2).replace(".", ",") + " €";
}

const VULGAR = {
  "1/2": "½", "1/3": "⅓", "1/4": "¼", "1/5": "⅕", "1/6": "⅙",
  "1/7": "⅐", "1/8": "⅛", "1/9": "⅑", "1/10": "⅒",
};

/** "⅓", "¼"… ou "" pour un article entier. */
export function fractionLabel(num, den) {
  if (num >= den) return "";
  const key = `${num}/${den}`;
  return VULGAR[key] ?? key;
}

export function plural(n, singular, pluralForm) {
  return `${n} ${n > 1 ? pluralForm : singular}`;
}

// ─── Invités (R3) ────────────────────────────────────────

/** Renvoie { name } si le prénom est valide, { error } sinon. */
export function validateGuestName(raw, guests, exceptId = null) {
  const name = (raw ?? "").trim();
  if (!name) return { error: "Saisissez un prénom." };
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `${MAX_NAME_LENGTH} caractères maximum.` };
  }
  const taken = guests.find(
    (g) => g.id !== exceptId && g.name.toLowerCase() === name.toLowerCase()
  );
  if (taken) return { error: `${taken.name} fait déjà partie du groupe.` };
  return { name };
}

/** Id utilisable dans une URL, unique parmi `takenIds` ("Inès" → "ines"). */
export function guestIdFor(name, takenIds) {
  const base =
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "invite";
  let id = base;
  let n = 2;
  while (takenIds.includes(id)) id = `${base}-${n++}`;
  return id;
}

/** "Léa (vous)" pour l'organisatrice, le prénom seul pour les autres. */
export function displayName(person, organizerId) {
  return person.isOrganizer || person.guestId === organizerId ? `${person.name} (vous)` : person.name;
}

export function initialOf(name) {
  return (name.trim()[0] ?? "?").toUpperCase();
}
