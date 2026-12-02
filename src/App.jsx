import { useState, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { dishes, deliveryInfo } from "./data";
import Menu from "./components/Menu";
import Cart from "./components/Cart";
import PaymentModal from "./components/PaymentModal";
import AssignPanel from "./components/AssignPanel";
import GuestPayView from "./components/GuestPayView";
import { cartItemCount } from "./utils/cartQuantity";
import {
  addDish,
  explodeLines,
  mergeLines,
  newLineId,
  removeGuestFromLines,
  linesWithGuest,
  splitRemainingEqually,
} from "./cartLines";
import { computeSplit, guestIdFor, validateGuestName, MAX_GUESTS } from "./split";
import { clearCurrentOrder, setCurrentOrder, settledPeople, useCurrentOrderNumber, useStoredOrder } from "./groupOrder";
import "./App.css";

const ORGANIZER_ID = "organizer";
const DEFAULT_ORGANIZER = { id: ORGANIZER_ID, name: "Léa" };

// Demo mode (`?demo=1`): 4 guests and the 6 lines from the spec, all unassigned.
const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
const DEMO_GUESTS = [
  DEFAULT_ORGANIZER,
  { id: "hugo", name: "Hugo" },
  { id: "ines", name: "Inès" },
  { id: "sam", name: "Sam" },
];
function demoCart() {
  return [7, 7, 5, 3, 12, 10].map((id) => ({
    ...dishes.find((d) => d.id === id),
    quantity: 1,
    lineId: newLineId(),
  }));
}

// Minimal hash routing: `#/pay/<orderNumber>/<guestId>` shows the guest view.
function subscribeHash(cb) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function useGuestRoute() {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash);
  const match = hash.match(/^#\/pay\/([^/]+)\/([^/]+)\/?$/);
  return match ? { orderNumber: decodeURIComponent(match[1]), guestId: decodeURIComponent(match[2]) } : null;
}

function AppHeader({ children }) {
  return (
    <header className="app-header">
      <div style={{display:"flex",alignItems:"center",gap:"12px"}}>
        <img src={`${import.meta.env.BASE_URL}deliveroo-logo.png`} alt="Deliveroo" height="36" />
        <h1>roo<span style={{color:"#1a271f"}}>food</span></h1>
        <span className="delivery-eta">
          <span className="eta-dot" />
          <span className="eta-icon">🛵</span>
          Delivery in {deliveryInfo.etaMin}–{deliveryInfo.etaMax} min
        </span>
      </div>
      {children}
    </header>
  );
}

export default function App() {
  const [cart, setCart] = useState(() => (isDemo ? demoCart() : []));
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showPayment, setShowPayment] = useState(false);
  const [cartOpen, setCartOpen] = useState(isDemo);

  const [splitEnabled, setSplitEnabled] = useState(isDemo);
  const [guests, setGuests] = useState(() => (isDemo ? DEMO_GUESTS : [DEFAULT_ORGANIZER]));
  const [assigningLineId, setAssigningLineId] = useState(null);
  const [removingGuestId, setRemovingGuestId] = useState(null);

  const guestRoute = useGuestRoute();
  const currentOrderNumber = useCurrentOrderNumber();
  const currentOrder = useStoredOrder(currentOrderNumber);
  const locked = currentOrder?.status === "awaiting_payments"; // R15

  const splitActive = splitEnabled && guests.length >= 2; // R2
  const split = useMemo(() => computeSplit(cart, guests), [cart, guests]);

  useEffect(() => {
    if (!cartOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !assigningLineId && !removingGuestId) setCartOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cartOpen, assigningLineId, removingGuestId]);

  // CA14 — when the last share is paid (possibly in another tab), the cart is emptied.
  const previousStatus = useRef(currentOrder?.status);
  useEffect(() => {
    if (previousStatus.current === "awaiting_payments" && currentOrder?.status === "sent") setCart([]);
    previousStatus.current = currentOrder?.status;
  }, [currentOrder?.status]);

  function addToCart(dish) {
    if (locked) return;
    setCart((c) => addDish(c, dish, splitEnabled));
  }

  function removeFromCart(lineId) {
    setCart((c) => c.filter((item) => item.lineId !== lineId));
  }

  function toggleSplit() {
    if (splitEnabled) {
      setSplitEnabled(false);
      setCart((c) => mergeLines(c));
    } else if (cart.length > 0) { // R1
      setSplitEnabled(true);
      setCart((c) => explodeLines(c));
    }
  }

  function addGuest(raw) {
    if (guests.length >= MAX_GUESTS) return `${MAX_GUESTS} people max per group order.`;
    const { name, error } = validateGuestName(raw, guests);
    if (error) return error;
    const id = guestIdFor(name, guests.map((g) => g.id).concat(ORGANIZER_ID));
    setGuests((gs) => [...gs, { id, name }]);
    return null;
  }

  function renameGuest(id, raw) {
    const { name, error } = validateGuestName(raw, guests, id);
    if (error) return error;
    setGuests((gs) => gs.map((g) => (g.id === id ? { ...g, name } : g)));
    return null;
  }

  function requestRemoveGuest(id) {
    if (linesWithGuest(cart, id) > 0) setRemovingGuestId(id); // E3 — confirm first
    else confirmRemoveGuest(id);
  }

  function confirmRemoveGuest(id) {
    setGuests((gs) => gs.filter((g) => g.id !== id));
    setCart((c) => removeGuestFromLines(c, id));
    setRemovingGuestId(null);
  }

  function assignLine(lineId, lineSplit) {
    setCart((c) => c.map((l) => (l.lineId === lineId ? { ...l, split: lineSplit } : l)));
    setAssigningLineId(null);
  }

  function finishGroupOrder() {
    clearCurrentOrder();
    setShowPayment(false);
    setCart([]);
  }

  // ─── Guest link view ───
  if (guestRoute) {
    return (
      <div className="app">
        <AppHeader />
        <GuestPayView orderNumber={guestRoute.orderNumber} guestId={guestRoute.guestId} />
      </div>
    );
  }

  const cartCount = cartItemCount(cart);
  const assigningLine = cart.find((l) => l.lineId === assigningLineId);
  const removingGuest = guests.find((g) => g.id === removingGuestId);

  return (
    <div className="app">
      <AppHeader>
        <button
          type="button"
          className="cart-badge-wrapper"
          aria-label="Your order"
          aria-expanded={cartOpen}
          aria-controls="cart-panel"
          onClick={() => setCartOpen((open) => !open)}
        >
          <span className="cart-icon">🛒</span>
          {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
        </button>
      </AppHeader>

      {currentOrder && (
        <div className="group-banner">
          <button type="button" className="delivery-eta group-banner-btn" onClick={() => setShowPayment(true)}>
            {currentOrder.status === "sent" ? (
              <>✓ Group order sent to the restaurant · View</>
            ) : (
              <>
                <span className="eta-dot" />
                Group order pending · {settledPeople(currentOrder).length}/{currentOrder.people.length} paid
              </>
            )}
          </button>
        </div>
      )}

      <main className="app-main">
        <Menu
          dishes={dishes}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          onAddToCart={addToCart}
          addDisabled={locked}
        />
      </main>
      <div
        className={`cart-backdrop ${cartOpen ? "cart-backdrop--visible" : ""}`}
        aria-hidden="true"
        onClick={() => setCartOpen(false)}
      />
      <Cart
        cart={cart}
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        onRemove={removeFromCart}
        onCheckout={() => { setCartOpen(false); setShowPayment(true); }}
        guests={guests}
        organizerId={ORGANIZER_ID}
        splitEnabled={splitEnabled}
        splitActive={splitActive}
        split={split}
        locked={locked}
        onToggleSplit={toggleSplit}
        onAddGuest={addGuest}
        onRenameGuest={renameGuest}
        onRemoveGuest={requestRemoveGuest}
        onAssign={setAssigningLineId}
        onSplitRemaining={() => setCart((c) => splitRemainingEqually(c, guests))}
      />

      {assigningLine && (
        <AssignPanel
          line={assigningLine}
          guests={guests}
          organizerId={ORGANIZER_ID}
          onDone={(lineSplit) => assignLine(assigningLine.lineId, lineSplit)}
          onCancel={() => setAssigningLineId(null)}
        />
      )}

      {removingGuest && (
        <div className="modal-overlay" onClick={() => setRemovingGuestId(null)}>
          <div className="modal modal--small" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-step">
              <h2 className="modal-title">Remove {removingGuest.name}?</h2>
              <p className="modal-subtitle">
                {linesWithGuest(cart, removingGuest.id)} item{linesWithGuest(cart, removingGuest.id) > 1 ? "s" : ""} will be re-split.
              </p>
              <div className="modal-actions">
                <button className="modal-btn-secondary" onClick={() => setRemovingGuestId(null)}>Cancel</button>
                <button className="modal-btn-primary" onClick={() => confirmRemoveGuest(removingGuest.id)}>Remove</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPayment && (
        <PaymentModal
          cart={cart}
          split={split}
          organizerId={ORGANIZER_ID}
          splitActive={splitActive}
          resumeOrderNumber={currentOrder ? currentOrderNumber : null}
          onClose={() => setShowPayment(false)}
          onSuccess={() => { setCart([]); setShowPayment(false); }}
          onGroupCreated={setCurrentOrder}
          onGroupDone={finishGroupOrder}
        />
      )}
    </div>
  );
}
