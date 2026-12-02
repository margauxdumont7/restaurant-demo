import GuestBar from "./GuestBar";
import { Avatar } from "./SplitUI";
import { formatEuro, lineCents, lineParticipants } from "../split";

export default function Cart({
  cart,
  isOpen,
  onClose,
  onRemove,
  onCheckout,
  // split the bill
  guests,
  organizerId,
  splitEnabled,
  splitActive,
  split,
  locked,
  onToggleSplit,
  onAddGuest,
  onRenameGuest,
  onRemoveGuest,
  onAssign,
  onSplitRemaining,
}) {
  const unassigned = splitActive ? split.unassignedCount : 0;
  const guestName = Object.fromEntries(guests.map((g) => [g.id, g.name]));

  return (
    <aside id="cart-panel" className={`cart ${isOpen ? "cart--open" : ""}`} aria-hidden={!isOpen} inert={!isOpen}>
      <div className="cart-header">
        <h2>Your Order</h2>
        <button type="button" className="cart-close-btn" aria-label="Close order panel" onClick={onClose}>✕</button>
      </div>

      {locked && (
        <p className="split-hint split-hint--locked">
          🔒 Your group order is waiting for payments. The cart is locked until it is sent.
        </p>
      )}

      <button
        type="button"
        className={`filter-btn split-toggle ${splitEnabled ? "active" : ""}`}
        aria-pressed={splitEnabled}
        disabled={locked || (!splitEnabled && cart.length === 0)}
        title={cart.length === 0 && !splitEnabled ? "Add an item first" : undefined}
        onClick={onToggleSplit}
      >
        👥 Split the bill
      </button>

      {splitEnabled && (
        <>
          <GuestBar
            guests={guests}
            organizerId={organizerId}
            disabled={locked}
            onAdd={onAddGuest}
            onRename={onRenameGuest}
            onRemove={onRemoveGuest}
          />
          {!splitActive && !locked && (
            <p className="split-hint">Add at least one guest to split the bill.</p>
          )}
        </>
      )}

      {cart.length === 0 ? (
        <p className="cart-empty">No items yet.</p>
      ) : (
        <ul className="cart-list">
          {cart.map((item) => {
            const parts = splitEnabled ? lineParticipants(item, guests) : [];
            return (
              <li key={item.lineId} className="cart-item-wrap">
                <div className="cart-item">
                  <span className="cart-item-emoji">{item.emoji}</span>
                  <div className="cart-item-details">
                    <span className="cart-item-name">{item.name}</span>
                    <span className="cart-item-qty">x{item.quantity}</span>
                  </div>
                  <span className="cart-item-price">{formatEuro(lineCents(item))}</span>
                  {!locked && (
                    <button className="remove-btn" aria-label={`Remove ${item.name}`} onClick={() => onRemove(item.lineId)}>✕</button>
                  )}
                </div>
                {splitEnabled && (
                  <div className="cart-item-assign">
                    {parts.length === 0 ? (
                      <button className="add-btn add-btn--sm" disabled={locked} onClick={() => onAssign(item.lineId)}>
                        Assign
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="assigned-btn"
                        disabled={locked}
                        title="Edit assignment"
                        onClick={() => onAssign(item.lineId)}
                      >
                        <span className="avatar-stack">
                          {parts.map((p) => <Avatar key={p.guestId} name={guestName[p.guestId]} />)}
                        </span>
                        <span className="assigned-names">
                          {parts.length === 1
                            ? guestName[parts[0].guestId]
                            : item.split.mode === "custom"
                              ? parts.map((p) => `${guestName[p.guestId]} ×${p.weight}`).join(" · ")
                              : `Shared by ${parts.length}`}
                        </span>
                        {!locked && <span className="assigned-edit">Edit</span>}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {splitActive && unassigned > 0 && !locked && (
        <button type="button" className="add-btn split-remaining-btn" onClick={onSplitRemaining}>
          Split remaining equally
        </button>
      )}

      <div className="cart-totals">
        <div className="cart-totals-row">
          <span>Subtotal</span>
          <span>{formatEuro(split.subtotal)}</span>
        </div>
        <div className="cart-totals-row">
          <span>Tax (20%)</span>
          <span>{formatEuro(split.tax)}</span>
        </div>
        <div className="cart-totals-row total">
          <span>Total</span>
          <span>{formatEuro(split.total)}</span>
        </div>
      </div>

      {splitActive && cart.length > 0 && (
        <div className="cart-per-person">
          <p className="cart-per-person-title">Per person</p>
          {split.people.map((p) => (
            <div key={p.guestId} className="person-row">
              <Avatar name={p.name} />
              <span className="person-row-name">
                {p.guestId === organizerId ? `${p.name} (You)` : p.name}
                {p.items.length === 0 && <span className="person-row-note"> · No items</span>}
              </span>
              <span>{formatEuro(p.total)}</span>
            </div>
          ))}
          {unassigned > 0 && (
            <p className="split-hint">Totals update as you assign the remaining items.</p>
          )}
        </div>
      )}

      {unassigned > 0 && !locked && (
        <p className="checkout-hint" role="status">
          {unassigned} item{unassigned > 1 ? "s" : ""} not assigned
        </p>
      )}

      <button
        className="checkout-btn"
        disabled={cart.length === 0 || unassigned > 0 || locked}
        onClick={onCheckout}
      >
        Place Order
      </button>
    </aside>
  );
}
