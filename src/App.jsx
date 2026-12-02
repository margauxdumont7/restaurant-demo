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

// Amis récents proposés dans « + Ajouter des personnes » (prototype : liste fixe).
const RECENT_CONTACTS = [
  { id: "hugo", name: "Hugo" },
  { id: "ines", name: "Inès" },
  { id: "sam", name: "Sam" },
];

// Mode démo (`?demo=1`) : les 6 plats de la spec dans le panier, partage désactivé.
// Le participant active lui-même « Partager l'addition » et ajoute Hugo, Inès et Sam.
const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
function demoCart() {
  return mergeLines(
    [7, 7, 5, 3, 12, 10].map((id) => ({
      ...dishes.find((d) => d.id === id),
      quantity: 1,
      lineId: newLineId(),
    }))
  );
}

// Routage minimal par hash : `#/pay/<orderNumber>/<guestId>` affiche la vue invité.
function subscribeHash(cb) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function useHash() {
  return useSyncExternalStore(subscribeHash, () => window.location.hash);
}
function parseGuestRoute(hash) {
  const match = hash.match(/^#\/pay\/([^/]+)\/([^/]+)\/?$/);
  return match ? { orderNumber: decodeURIComponent(match[1]), guestId: decodeURIComponent(match[2]) } : null;
}
// `#/groupe` : rouvre le suivi de la commande de groupe (bouton « ← Retour » de la page invité).
const GROUP_HASH = "#/groupe";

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
  const [paymentStep, setPaymentStep] = useState(null); // null = modal fermé
  const [cartOpen, setCartOpen] = useState(isDemo);

  const [splitEnabled, setSplitEnabled] = useState(false);
  const [guests, setGuests] = useState([DEFAULT_ORGANIZER]);
  const [contacts, setContacts] = useState(RECENT_CONTACTS);
  const [assigningLineId, setAssigningLineId] = useState(null);
  const [removingGuestId, setRemovingGuestId] = useState(null);

  const hash = useHash();
  const guestRoute = parseGuestRoute(hash);
  const currentOrderNumber = useCurrentOrderNumber();
  const currentOrder = useStoredOrder(currentOrderNumber);
  const locked = currentOrder?.status === "awaiting_payments"; // R15

  // Le suivi s'ouvre aussi en revenant de la page invité (`#/groupe`).
  const modalStep = paymentStep ?? (hash === GROUP_HASH && currentOrder ? "waiting" : null);
  const suggestions = contacts.filter((c) => !guests.some((g) => g.id === c.id));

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
    // Un prénom tapé qui correspond à un ami récent reprend cet ami.
    const known = contacts.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (known) return addSuggestion(known);
    const takenIds = guests.concat(contacts).map((g) => g.id).concat(ORGANIZER_ID);
    const contact = { id: guestIdFor(name, takenIds), name };
    setContacts((cs) => [...cs, contact]); // retiré plus tard, il reviendra dans les suggestions
    setGuests((gs) => [...gs, contact]);
    return null;
  }

  function addSuggestion(contact) {
    if (guests.length >= MAX_GUESTS) return `${MAX_GUESTS} personnes maximum par commande de groupe.`;
    const { error } = validateGuestName(contact.name, guests);
    if (error) return error;
    setGuests((gs) => [...gs, { id: contact.id, name: contact.name }]);
    return null;
  }

  function renameGuest(id, raw) {
    const { name, error } = validateGuestName(raw, guests, id);
    if (error) return error;
    setGuests((gs) => gs.map((g) => (g.id === id ? { ...g, name } : g)));
    setContacts((cs) => cs.map((c) => (c.id === id ? { ...c, name } : c)));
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

  function closePayment() {
    setPaymentStep(null);
    if (window.location.hash === GROUP_HASH) window.location.hash = "";
  }

  function finishGroupOrder() {
    clearCurrentOrder();
    closePayment();
    setCart([]);
  }

  function openGroupOrder(step = "waiting") {
    setCartOpen(false);
    setPaymentStep(step);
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
          <button type="button" className="delivery-eta group-banner-btn" onClick={() => openGroupOrder()}>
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
        onCheckout={() => { setCartOpen(false); setPaymentStep("summary"); }}
        guests={guests}
        suggestions={suggestions}
        groupOrder={locked ? currentOrder : null}
        onOpenGroupOrder={openGroupOrder}
        organizerId={ORGANIZER_ID}
        splitEnabled={splitEnabled}
        splitActive={splitActive}
        split={split}
        locked={locked}
        onToggleSplit={toggleSplit}
        onAddGuest={addGuest}
        onAddSuggestion={addSuggestion}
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

      {modalStep && (
        <PaymentModal
          cart={cart}
          split={split}
          organizerId={ORGANIZER_ID}
          splitActive={splitActive}
          resumeOrderNumber={currentOrder ? currentOrderNumber : null}
          resumeStep={modalStep}
          onClose={closePayment}
          onSuccess={() => { setCart([]); closePayment(); }}
          onGroupCreated={setCurrentOrder}
          onGroupDone={finishGroupOrder}
        />
      )}
    </div>
  );
}
