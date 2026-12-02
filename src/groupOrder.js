// Group order shared between browser tabs through localStorage (spec R16–R21).
// Prototype only: links work in the same browser on the same computer.
import { useMemo, useSyncExternalStore } from "react";

const PREFIX = "groupOrder:";
const CURRENT_KEY = "groupOrder:current"; // organizer's pending order, to restore it on reload
const CHANGE_EVENT = "grouporder-change"; // `storage` only fires in *other* tabs

function subscribe(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

function notify() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function readRaw(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function loadOrder(orderNumber) {
  const raw = orderNumber ? readRaw(PREFIX + orderNumber) : null;
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveOrder(order) {
  localStorage.setItem(PREFIX + order.orderNumber, JSON.stringify(order));
  notify();
}

/** R18 — the order is sent only once nobody is pending any more. */
function settle(order) {
  if (order.status === "awaiting_payments" && order.people.every((p) => p.status !== "pending")) {
    return { ...order, status: "sent", sentAt: Date.now() };
  }
  return order;
}

function updateOrder(orderNumber, fn) {
  const order = loadOrder(orderNumber); // always re-read just before writing (E5)
  if (!order) return null;
  const next = settle(fn(order));
  saveOrder(next);
  return next;
}

// ─── Organizer pointer ───────────────────────────────────

export function setCurrentOrder(orderNumber) {
  localStorage.setItem(CURRENT_KEY, orderNumber);
  notify();
}

export function clearCurrentOrder() {
  localStorage.removeItem(CURRENT_KEY);
  notify();
}

// ─── Hooks (live across tabs) ────────────────────────────

export function useCurrentOrderNumber() {
  return useSyncExternalStore(subscribe, () => readRaw(CURRENT_KEY));
}

export function useStoredOrder(orderNumber) {
  const raw = useSyncExternalStore(subscribe, () => (orderNumber ? readRaw(PREFIX + orderNumber) : null));
  return useMemo(() => {
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [raw]);
}

// ─── Actions ─────────────────────────────────────────────

/** R16 — created when the organizer has paid their own share. */
export function createGroupOrder({ orderNumber, organizerId, cart, split }) {
  const order = settle({
    orderNumber,
    createdAt: Date.now(),
    status: "awaiting_payments",
    organizerId,
    organizerName: split.people.find((p) => p.guestId === organizerId).name,
    items: cart.map(({ lineId, name, emoji, price, quantity }) => ({ lineId, name, emoji, price, quantity })),
    subtotal: split.subtotal,
    tax: split.tax,
    total: split.total,
    coveredAmount: 0,
    people: split.people.map((p) => ({
      ...p,
      isOrganizer: p.guestId === organizerId,
      // E4 — a guest with nothing to pay is settled straight away and gets no link.
      status: p.guestId === organizerId || p.total === 0 ? "paid" : "pending",
    })),
  });
  saveOrder(order);
  return order;
}

/** Guest pays their own share. Returns the person's status after the attempt. */
export function payGuestShare(orderNumber, guestId) {
  let outcome = "invalid";
  updateOrder(orderNumber, (order) => ({
    ...order,
    people: order.people.map((p) => {
      if (p.guestId !== guestId) return p;
      if (p.status !== "pending") {
        outcome = p.status; // already paid or covered: never charge twice
        return p;
      }
      outcome = "paid";
      return { ...p, status: "paid", paidAt: Date.now() };
    }),
  }));
  return outcome;
}

/** R19 — organizer covers everyone still pending, recomputed at payment time (E5). */
export function coverRemaining(orderNumber) {
  return updateOrder(orderNumber, (order) => {
    const pending = order.people.filter((p) => p.status === "pending");
    const amount = pending.reduce((s, p) => s + p.total, 0);
    return {
      ...order,
      coveredAmount: order.coveredAmount + amount,
      people: order.people.map((p) => (p.status === "pending" ? { ...p, status: "covered" } : p)),
    };
  });
}

// ─── Selectors ───────────────────────────────────────────

export function settledPeople(order) {
  return order.people.filter((p) => p.status !== "pending");
}

export function pendingAmount(order) {
  return order.people.filter((p) => p.status === "pending").reduce((s, p) => s + p.total, 0);
}

export function paidAmount(order) {
  return order.total - pendingAmount(order);
}

/** R20 — `#/pay/<orderNumber>/<guestId>`, next to the current page. */
export function guestLink(orderNumber, guestId) {
  return `${window.location.origin}${window.location.pathname}#/pay/${orderNumber}/${guestId}`;
}
