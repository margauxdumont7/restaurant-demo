// Split-the-bill calculations (spec rules R6–R12).
// Everything is computed in integer cents, never in floats.

export const TAX_RATE_PERCENT = 20;
export const MAX_GUESTS = 8;
export const MAX_NAME_LENGTH = 20;
export const MAX_WEIGHT = 10;

/** R6 — price of a cart line in cents. */
export function lineCents(line) {
  return Math.round(line.price * 100) * (line.quantity ?? 1);
}

/**
 * R7 + R8 — split `total` cents according to integer `weights`, using the
 * largest-remainder method. Ties go to the earliest index (guest-list order).
 * The returned amounts always add up to `total`.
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

/** R4 — participants of a line, in guest-list order, with their weight. */
export function lineParticipants(line, guests) {
  const split = line.split;
  if (!split) return [];
  return guests
    .filter((g) => split.weights[g.id] > 0)
    .map((g) => ({
      guestId: g.id,
      weight: split.mode === "custom" ? split.weights[g.id] : 1,
    }));
}

/** Each participant's share of one line, in cents. */
export function lineShares(line, guests) {
  const parts = lineParticipants(line, guests);
  const weightSum = parts.reduce((a, p) => a + p.weight, 0);
  const amounts = allocate(lineCents(line), parts.map((p) => p.weight));
  return parts.map((p, i) => ({ ...p, weightSum, cents: amounts[i] }));
}

export function taxOf(subtotalCents) {
  return Math.round((subtotalCents * TAX_RATE_PERCENT) / 100);
}

/**
 * Full breakdown of the order (R9–R11).
 * Tax is split pro rata of personal subtotals with the same largest-remainder
 * method, so the sum of personal totals always equals the order total.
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
        num: s.weight,
        den: s.weightSum,
        cents: s.cents,
      });
      person.subtotal += s.cents;
    }
  }

  // While some lines are still unassigned, only the assigned part is taxed per
  // person. Once everything is assigned this is exactly the order tax.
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

// ─── Display helpers (R12) ───────────────────────────────

export function formatEuro(cents) {
  return "€" + (cents / 100).toFixed(2);
}

/** Indicative only, never used in calculations. */
export function percentLabel(weight, weightSum) {
  return Math.round((weight * 100) / weightSum) + "%";
}

const VULGAR = {
  "1/2": "½", "1/3": "⅓", "2/3": "⅔", "1/4": "¼", "3/4": "¾",
  "1/5": "⅕", "2/5": "⅖", "3/5": "⅗", "4/5": "⅘", "1/6": "⅙", "5/6": "⅚",
  "1/7": "⅐", "1/8": "⅛", "3/8": "⅜", "5/8": "⅝", "7/8": "⅞", "1/9": "⅑", "1/10": "⅒",
};

function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

/** "⅓", "⅔", "3/11"… or "" for a whole item. */
export function fractionLabel(num, den) {
  if (num >= den) return "";
  const d = gcd(num, den);
  const key = `${num / d}/${den / d}`;
  return VULGAR[key] ?? key;
}

// ─── Guests (R3) ─────────────────────────────────────────

/** Returns { name } when valid, { error } otherwise. */
export function validateGuestName(raw, guests, exceptId = null) {
  const name = (raw ?? "").trim();
  if (!name) return { error: "Please enter a name." };
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Names can be ${MAX_NAME_LENGTH} characters max.` };
  }
  const taken = guests.find(
    (g) => g.id !== exceptId && g.name.toLowerCase() === name.toLowerCase()
  );
  if (taken) return { error: `${taken.name} is already in the group.` };
  return { name };
}

/** URL-safe id from a name, unique among `takenIds` ("Inès" → "ines"). */
export function guestIdFor(name, takenIds) {
  const base =
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "guest";
  let id = base;
  let n = 2;
  while (takenIds.includes(id)) id = `${base}-${n++}`;
  return id;
}

/** "Léa (You)" for the organizer, the plain name for everyone else. */
export function displayName(person, organizerId) {
  return person.isOrganizer || person.guestId === organizerId ? `${person.name} (You)` : person.name;
}

export function initialOf(name) {
  return (name.trim()[0] ?? "?").toUpperCase();
}
