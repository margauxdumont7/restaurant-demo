import { useState } from "react";
import { Avatar, ProgressBar, StatusPill } from "./SplitUI";
import { displayName, formatEuro } from "../split";
import { guestLink, paidAmount, settledPeople } from "../groupOrder";

/**
 * Suivi des paiements d'une commande de groupe : progression + une ligne par personne,
 * avec « Copier le lien » / « Ouvrir » pour celles qui n'ont pas encore payé.
 * Utilisé dans l'écran d'attente du modal et dans le panier verrouillé.
 */
export default function GroupTracker({ order, compact = false }) {
  const [copiedId, setCopiedId] = useState(null);

  async function copyLink(guestId) {
    const link = guestLink(order.orderNumber, guestId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(guestId);
      setTimeout(() => setCopiedId((id) => (id === guestId ? null : id)), 1800);
    } catch {
      window.prompt("Copiez ce lien de paiement :", link);
    }
  }

  function openLink(e, guestId) {
    // Ouvert par script pour que la page invité puisse se refermer avec « ← Retour ».
    e.preventDefault();
    window.open(guestLink(order.orderNumber, guestId), "_blank");
  }

  return (
    <div className={`group-tracker ${compact ? "group-tracker--compact" : ""}`}>
      <div className="progress-label">
        <span>{formatEuro(paidAmount(order))} payés sur {formatEuro(order.total)}</span>
        <span>{settledPeople(order).length}/{order.people.length}</span>
      </div>
      <ProgressBar value={paidAmount(order)} max={order.total} />

      <ul className="waiting-list">
        {order.people.map((p) => (
          <li key={p.guestId} className="waiting-row">
            <div className="waiting-row-main">
              <Avatar name={p.name} large={!compact} />
              <span className="person-row-name">
                {displayName(p)}
                {p.items.length === 0 && <span className="person-row-note"> · Aucun article</span>}
              </span>
              <span className="waiting-amount">{formatEuro(p.total)}</span>
              <StatusPill status={p.status} organizerName={order.organizerName} />
            </div>
            {p.status === "pending" && (
              <div className="waiting-row-actions">
                <button type="button" className="add-btn add-btn--sm" onClick={() => copyLink(p.guestId)}>
                  {copiedId === p.guestId ? "Copié ✓" : "Copier le lien"}
                </button>
                <a
                  className="text-btn"
                  href={guestLink(order.orderNumber, p.guestId)}
                  onClick={(e) => openLink(e, p.guestId)}
                >
                  Ouvrir ↗
                </a>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
