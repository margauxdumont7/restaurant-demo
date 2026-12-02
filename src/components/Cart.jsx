import GuestBar from "./GuestBar";
import GroupTracker from "./GroupTracker";
import { pendingAmount } from "../groupOrder";
import { Avatar } from "./SplitUI";
import { formatEuro, lineAssignees, lineCents, plural } from "../split";

export default function Cart({
  cart,
  isOpen,
  onClose,
  onRemove,
  onCheckout,
  // partage de l'addition
  guests,
  suggestions,
  organizerId,
  groupOrder,
  onOpenGroupOrder,
  splitEnabled,
  splitActive,
  split,
  locked,
  bulkActive,
  onToggleSplit,
  onAddGuest,
  onAddSuggestion,
  onRenameGuest,
  onRemoveGuest,
  onAssign,
  onRemoveAssignee,
  onToggleSplitRemaining,
}) {
  const unassigned = splitActive ? split.unassignedCount : 0;
  const showSplitRemaining = splitActive && !locked && cart.length > 0 && (unassigned > 0 || bulkActive);

  return (
    <aside id="cart-panel" className={`cart ${isOpen ? "cart--open" : ""}`} aria-hidden={!isOpen} inert={!isOpen}>
      <div className="cart-header">
        <h2>Votre commande</h2>
        <button type="button" className="cart-close-btn" aria-label="Fermer le panier" onClick={onClose}>✕</button>
      </div>

      {locked && groupOrder && (
        <section className="cart-group" aria-label="Paiements du groupe">
          <div className="cart-group-header">
            <p className="cart-per-person-title">Paiements du groupe · {groupOrder.orderNumber}</p>
            <p className="split-hint">
              La commande part au restaurant dès que tout le monde a payé. Le panier ne peut plus être modifié.
            </p>
          </div>
          <GroupTracker order={groupOrder} compact />
          <div className="cart-group-actions">
            <button type="button" className="modal-btn-secondary" onClick={() => onOpenGroupOrder("waiting")}>
              Voir le suivi
            </button>
            <button type="button" className="modal-btn-primary" onClick={() => onOpenGroupOrder("cover-card")}>
              Payer le reste ({formatEuro(pendingAmount(groupOrder))})
            </button>
          </div>
        </section>
      )}

      {!locked && (
      <button
        type="button"
        className={`filter-btn split-toggle ${splitEnabled ? "active" : ""}`}
        aria-pressed={splitEnabled}
        disabled={locked || (!splitEnabled && cart.length === 0)}
        title={cart.length === 0 && !splitEnabled ? "Ajoutez d'abord un article" : undefined}
        onClick={onToggleSplit}
      >
        👥 Partager l'addition
      </button>
      )}

      {splitEnabled && !locked && (
        <>
          <GuestBar
            guests={guests}
            suggestions={suggestions}
            organizerId={organizerId}
            disabled={locked}
            onAdd={onAddGuest}
            onAddSuggestion={onAddSuggestion}
            onRename={onRenameGuest}
            onRemove={onRemoveGuest}
          />
          {!splitActive && !locked && (
            <p className="split-hint">Ajoutez au moins une personne pour partager l'addition.</p>
          )}
        </>
      )}

      {showSplitRemaining && (
        <button
          type="button"
          role="switch"
          aria-checked={bulkActive}
          className={`filter-btn split-remaining-toggle ${bulkActive ? "active" : ""}`}
          onClick={onToggleSplitRemaining}
        >
          <span className="toggle-box" aria-hidden="true">{bulkActive ? "✓" : ""}</span>
          Partager l'addition équitablement
        </button>
      )}

      {cart.length === 0 ? (
        !locked && <p className="cart-empty">Aucun article pour l'instant.</p>
      ) : (
        <ul className="cart-list">
          {cart.map((item) => {
            const people = splitActive ? lineAssignees(item, guests) : [];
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
                    <button className="remove-btn" aria-label={`Supprimer ${item.name}`} onClick={() => onRemove(item.lineId)}>✕</button>
                  )}
                </div>
                {splitActive && (
                  <div className="cart-item-assign">
                    {people.length === 0 ? (
                      <button className="add-btn add-btn--sm" disabled={locked} onClick={() => onAssign(item.lineId)}>
                        Attribuer
                      </button>
                    ) : (
                      <div className="assignee-chips">
                        {people.length > 1 && (
                          <span className="assignee-share">{people.length} parts égales ·</span>
                        )}
                        {people.map((g) => (
                          <span key={g.id} className="assignee-chip">
                            <Avatar name={g.name} />
                            {g.name}
                            {!locked && (
                              <button
                                type="button"
                                className="remove-btn assignee-chip-remove"
                                aria-label={`Retirer ${g.name} de ${item.name}`}
                                onClick={() => onRemoveAssignee(item.lineId, g.id)}
                              >
                                ✕
                              </button>
                            )}
                          </span>
                        ))}
                        {!locked && (
                          <button type="button" className="text-btn" onClick={() => onAssign(item.lineId)}>
                            Modifier
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!(locked && cart.length === 0) && (
      <div className="cart-totals">
        <div className="cart-totals-row">
          <span>Sous-total</span>
          <span>{formatEuro(split.subtotal)}</span>
        </div>
        <div className="cart-totals-row">
          <span>TVA (20 %)</span>
          <span>{formatEuro(split.tax)}</span>
        </div>
        <div className="cart-totals-row total">
          <span>Total</span>
          <span>{formatEuro(split.total)}</span>
        </div>
      </div>
      )}

      {splitActive && cart.length > 0 && !locked && (
        <div className="cart-per-person">
          <p className="cart-per-person-title">Par personne</p>
          {split.people.map((p) => (
            <div key={p.guestId} className="person-row">
              <Avatar name={p.name} />
              <span className="person-row-name">
                {p.guestId === organizerId ? `${p.name} (vous)` : p.name}
                {p.items.length === 0 && <span className="person-row-note"> · Aucun article</span>}
              </span>
              <span>{formatEuro(p.total)}</span>
            </div>
          ))}
          {unassigned > 0 && (
            <p className="split-hint">Les totaux se mettent à jour au fil des attributions.</p>
          )}
        </div>
      )}

      {unassigned > 0 && !locked && (
        <p className="checkout-hint" role="status">
          {plural(unassigned, "article non attribué", "articles non attribués")}
        </p>
      )}

      {!locked && (
        <button
          className="checkout-btn"
          disabled={cart.length === 0 || unassigned > 0}
          onClick={onCheckout}
        >
          Commander
        </button>
      )}
    </aside>
  );
}
