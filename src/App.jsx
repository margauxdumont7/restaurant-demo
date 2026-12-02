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
  hasBulkLines,
  mergeLines,
  newLineId,
  removeAssignee,
  removeGuestFromLines,
  linesWithGuest,
  setAssignees,
  toggleSplitRemaining,
} from "./cartLines";
import { computeSplit, guestIdFor, plural, validateGuestName, MAX_GUESTS } from "./split";
import { clearCurrentOrder, setCurrentOrder, settledPeople, useCurrentOrderNumber, useStoredOrder } from "./groupOrder";
import "./App.css";

const ORGANIZER_ID = "organizer";
const DEFAULT_ORGANIZER = { id: ORGANIZER_ID, name: "Léa" };

// Mode démo (`?demo=1`) : les 4 invités et les 6 lignes de la spec, non attribuées.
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

// Routage minimal par hash : `#/pay/<orderNumber>/<guestId>` affiche la vue invité.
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
          Livraison en {deliveryInfo.etaMin}–{deliveryInfo.etaMax} min
        </span>
      </div>
      {children}
    </header>
  );
}

export default function App() {
  const [cart, setCart] = useState(() => (isDemo ? demoCart() : []));
  const [selectedCategory, setSelectedCategory] = useState("Tout");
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

  // CA14 — quand la dernière part est payée (éventuellement dans un autre onglet), le panier est vidé.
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
    if (guests.length >= MAX_GUESTS) return `${MAX_GUESTS} personnes maximum par commande de groupe.`;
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
    if (linesWithGuest(cart, id) > 0) setRemovingGuestId(id); // E3 — confirmation d'abord
    else confirmRemoveGuest(id);
  }

  function confirmRemoveGuest(id) {
    setGuests((gs) => gs.filter((g) => g.id !== id));
    setCart((c) => removeGuestFromLines(c, id));
    setRemovingGuestId(null);
  }

  function assignLine(lineId, assignees) {
    setCart((c) => setAssignees(c, lineId, assignees));
    setAssigningLineId(null);
  }

  function finishGroupOrder() {
    clearCurrentOrder();
    setShowPayment(false);
    setCart([]);
  }

  // ─── Vue du lien invité ───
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
          aria-label="Votre commande"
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
              <>✓ Commande de groupe envoyée au restaurant · Voir</>
            ) : (
              <>
                <span className="eta-dot" />
                Commande de groupe en attente · {settledPeople(currentOrder).length}/{currentOrder.people.length} paiements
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
        bulkActive={hasBulkLines(cart)}
        onAssign={setAssigningLineId}
        onRemoveAssignee={(lineId, guestId) => setCart((c) => removeAssignee(c, lineId, guestId))}
        onToggleSplitRemaining={() => setCart((c) => toggleSplitRemaining(c, guests))}
      />

      {assigningLine && (
        <AssignPanel
          line={assigningLine}
          guests={guests}
          organizerId={ORGANIZER_ID}
          onDone={(assignees) => assignLine(assigningLine.lineId, assignees)}
          onCancel={() => setAssigningLineId(null)}
        />
      )}

      {removingGuest && (
        <div className="modal-overlay" onClick={() => setRemovingGuestId(null)}>
          <div className="modal modal--small" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="modal-step">
              <h2 className="modal-title">Retirer {removingGuest.name} ?</h2>
              <p className="modal-subtitle">
                {linesWithGuest(cart, removingGuest.id) > 1
                  ? `${plural(linesWithGuest(cart, removingGuest.id), "article", "articles")} seront répartis à nouveau.`
                  : "1 article sera réparti à nouveau."}
              </p>
              <div className="modal-actions">
                <button className="modal-btn-secondary" onClick={() => setRemovingGuestId(null)}>Annuler</button>
                <button className="modal-btn-primary" onClick={() => confirmRemoveGuest(removingGuest.id)}>Retirer</button>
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
