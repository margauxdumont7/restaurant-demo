import { useState, useEffect } from "react";
import CardForm from "./CardForm";
import { Avatar, PersonCard, ProgressBar, StatusPill, WhoOwes } from "./SplitUI";
import { displayName, formatEuro, lineCents } from "../split";
import {
  coverRemaining,
  createGroupOrder,
  guestLink,
  paidAmount,
  pendingAmount,
  settledPeople,
  useStoredOrder,
} from "../groupOrder";

function generateOrderNumber() {
  return "DL-" + Math.floor(10000 + Math.random() * 90000);
}

function formatTime(date) {
  return new Date(date).toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const GROUP_STEPS = ["waiting", "cover-card", "cover-processing", "sent"];

export default function PaymentModal({
  cart,
  split,
  organizerId,
  splitActive,
  resumeOrderNumber,
  onClose,
  onSuccess,
  onGroupCreated,
  onGroupDone,
}) {
  const [orderNumber] = useState(() => resumeOrderNumber ?? generateOrderNumber());
  const [orderTime] = useState(() => new Date());
  const [step, setStep] = useState(() => (resumeOrderNumber ? "waiting" : "summary"));
  const [payMode, setPayMode] = useState(null); // R14 — nothing preselected
  const [copiedId, setCopiedId] = useState(null);

  const inGroupFlow = GROUP_STEPS.includes(step);
  const order = useStoredOrder(inGroupFlow ? orderNumber : null);

  const organizer = split.people.find((p) => p.guestId === organizerId);
  const organizerName = order?.organizerName ?? organizer?.name ?? "";
  const myShare = organizer?.total ?? 0;
  const amountToPay = splitActive && payMode === "everyone_pays_share" ? myShare : split.total;

  // Paiement de l'organisatrice.
  useEffect(() => {
    if (step !== "processing") return;
    const timer = setTimeout(() => {
      if (splitActive && payMode === "everyone_pays_share") {
        const created = createGroupOrder({ orderNumber, organizerId, cart, split });
        onGroupCreated(orderNumber);
        setStep(created.status === "sent" ? "sent" : "waiting");
      } else {
        setStep("success");
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // « Payer le reste » : recalculé depuis le stockage au moment du paiement (E5).
  useEffect(() => {
    if (step !== "cover-processing") return;
    const timer = setTimeout(() => {
      coverRemaining(orderNumber);
      setStep("sent");
    }, 2000);
    return () => clearTimeout(timer);
  }, [step, orderNumber]);

  // En direct : quand le dernier invité paie dans un autre onglet, on passe à la suite (CA14, E5).
  const view = (step === "waiting" || step === "cover-card") && order?.status === "sent" ? "sent" : step;

  function handleOverlayClick() {
    if (view === "processing" || view === "cover-processing") return;
    if (view === "sent") onGroupDone();
    else onClose();
  }

  function proceed() {
    if (splitActive && payMode === "everyone_pays_share" && myShare === 0) {
      // Rien à payer pour l'organisatrice : on crée directement la commande de groupe.
      setStep("processing");
      return;
    }
    setStep("card");
  }

  async function copyLink(guestId) {
    const link = guestLink(orderNumber, guestId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(guestId);
      setTimeout(() => setCopiedId((id) => (id === guestId ? null : id)), 1800);
    } catch {
      window.prompt("Copiez ce lien de paiement :", link);
    }
  }

  const owesOrganizer = split.people.filter((p) => p.guestId !== organizerId && p.total > 0);

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>

        {view === "summary" && (
          <div className="modal-step">
            <h2 className="modal-title">Récapitulatif de la commande</h2>
            <ul className="modal-item-list">
              {cart.map((item) => (
                <li key={item.lineId} className="modal-item-row">
                  <span className="modal-item-emoji">{item.emoji}</span>
                  <span className="modal-item-name">{item.name}</span>
                  <span className="modal-item-qty">x{item.quantity}</span>
                  <span className="modal-item-price">{formatEuro(lineCents(item))}</span>
                </li>
              ))}
            </ul>
            <div className="modal-totals">
              <div className="modal-totals-row">
                <span>Sous-total</span><span>{formatEuro(split.subtotal)}</span>
              </div>
              <div className="modal-totals-row">
                <span>TVA (20 %)</span><span>{formatEuro(split.tax)}</span>
              </div>
              <div className="modal-totals-row modal-totals-total">
                <span>Total</span><span>{formatEuro(split.total)}</span>
              </div>
            </div>

            {splitActive && (
              <>
                <p className="modal-section-title">Répartition par personne</p>
                <div className="person-cards">
                  {split.people.map((p) => (
                    <PersonCard key={p.guestId} person={p} label={displayName(p, organizerId)} />
                  ))}
                </div>

                <p className="modal-section-title">Qui paie ?</p>
                <div className="pay-options" role="radiogroup" aria-label="Mode de paiement">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={payMode === "organizer_pays_all"}
                    className={`filter-btn pay-option ${payMode === "organizer_pays_all" ? "active" : ""}`}
                    onClick={() => setPayMode("organizer_pays_all")}
                  >
                    <span className="pay-option-title">Je paie pour tout le monde</span>
                    <span className="pay-option-amount">{formatEuro(split.total)}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={payMode === "everyone_pays_share"}
                    className={`filter-btn pay-option ${payMode === "everyone_pays_share" ? "active" : ""}`}
                    onClick={() => setPayMode("everyone_pays_share")}
                  >
                    <span className="pay-option-title">
                      Chacun paie sa part
                      <span className="pay-option-sub">Chaque personne reçoit un lien de paiement</span>
                    </span>
                    <span className="pay-option-amount">votre part {formatEuro(myShare)}</span>
                  </button>
                </div>
              </>
            )}

            <div className="modal-actions">
              <button className="modal-btn-secondary" onClick={onClose}>Annuler</button>
              <button className="modal-btn-primary" disabled={splitActive && !payMode} onClick={proceed}>
                Passer au paiement
              </button>
            </div>
          </div>
        )}

        {view === "card" && (
          <CardForm
            intro={
              splitActive && payMode === "everyone_pays_share" ? (
                <p className="modal-subtitle">
                  Vous payez d'abord votre part. Chaque personne reçoit ensuite un lien pour payer la sienne. La commande part au restaurant dès que tout le monde a payé.
                </p>
              ) : null
            }
            payLabel={
              splitActive && payMode === "everyone_pays_share"
                ? `Payer ma part ${formatEuro(amountToPay)}`
                : `Payer ${formatEuro(amountToPay)}`
            }
            onBack={() => setStep("summary")}
            onPay={() => setStep("processing")}
          />
        )}

        {(view === "processing" || view === "cover-processing") && (
          <div className="modal-step modal-step-centered">
            <div className="spinner" />
            <p className="processing-title">Paiement en cours…</p>
            <p className="processing-subtitle">Merci de ne pas fermer cette fenêtre.</p>
          </div>
        )}

        {view === "success" && (
          <div className="modal-step modal-step-centered">
            <div className="success-icon">✓</div>
            <h2 className="success-title">Paiement réussi !</h2>
            <p className="success-meta">Commande {orderNumber} · {formatTime(orderTime)}</p>
            <ul className="modal-item-list modal-item-list--receipt">
              {cart.map((item) => (
                <li key={item.lineId} className="modal-item-row">
                  <span className="modal-item-emoji">{item.emoji}</span>
                  <span className="modal-item-name">{item.name}</span>
                  <span className="modal-item-qty">x{item.quantity}</span>
                  <span className="modal-item-price">{formatEuro(lineCents(item))}</span>
                </li>
              ))}
            </ul>
            <div className="modal-totals">
              <div className="modal-totals-row modal-totals-total">
                <span>Total payé</span><span>{formatEuro(split.total)}</span>
              </div>
            </div>
            {splitActive && <WhoOwes organizerName={organizerName} people={owesOrganizer} />}
            <button className="modal-btn-primary modal-btn-full" onClick={onSuccess}>
              Nouvelle commande
            </button>
          </div>
        )}

        {view === "waiting" && order && (
          <div className="modal-step">
            <h2 className="modal-title">En attente du groupe</h2>
            <p className="modal-subtitle">
              Commande {order.orderNumber} · envoyée au restaurant dès que tout le monde a payé
            </p>

            <div className="progress-label">
              <span>{formatEuro(paidAmount(order))} payés sur {formatEuro(order.total)}</span>
              <span>{settledPeople(order).length}/{order.people.length}</span>
            </div>
            <ProgressBar value={paidAmount(order)} max={order.total} />

            <ul className="waiting-list">
              {order.people.map((p) => (
                <li key={p.guestId} className="waiting-row">
                  <div className="waiting-row-main">
                    <Avatar name={p.name} large />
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
                        target="_blank"
                        rel="noopener"
                      >
                        Ouvrir ↗
                      </a>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <div className="modal-actions">
              <button className="modal-btn-secondary" onClick={onClose}>Fermer</button>
              <button className="modal-btn-primary" onClick={() => setStep("cover-card")}>
                Payer le reste ({formatEuro(pendingAmount(order))})
              </button>
            </div>
          </div>
        )}

        {view === "cover-card" && order && (
          <CardForm
            title="Payer les parts restantes"
            intro={
              <p className="modal-subtitle">
                Vous payez pour{" "}
                {order.people.filter((p) => p.status === "pending").map((p) => p.name).join(" et ")}.
                {" "}Vous réglerez vos comptes plus tard.
              </p>
            }
            payLabel={`Payer ${formatEuro(pendingAmount(order))}`}
            onBack={() => setStep("waiting")}
            onPay={() => setStep("cover-processing")}
          />
        )}

        {inGroupFlow && !order && (
          <div className="modal-step modal-step-centered">
            <h2 className="success-title">Commande de groupe introuvable</h2>
            <p className="processing-subtitle">Elle a peut-être été effacée de ce navigateur.</p>
            <button className="modal-btn-primary modal-btn-full" onClick={onGroupDone}>Retour au menu</button>
          </div>
        )}

        {view === "sent" && order && (
          <div className="modal-step modal-step-centered">
            <div className="success-icon">✓</div>
            <h2 className="success-title">Commande envoyée au restaurant !</h2>
            <p className="success-meta">
              Commande {order.orderNumber} · {formatTime(order.sentAt ?? order.createdAt)}
            </p>
            <ul className="modal-item-list modal-item-list--receipt">
              {order.people.map((p) => (
                <li key={p.guestId} className="modal-item-row">
                  <Avatar name={p.name} />
                  <span className="modal-item-name">{displayName(p)}</span>
                  <StatusPill status={p.status} organizerName={order.organizerName} />
                  <span className="modal-item-price">{formatEuro(p.total)}</span>
                </li>
              ))}
            </ul>
            <div className="modal-totals">
              <div className="modal-totals-row modal-totals-total">
                <span>Total de la commande</span><span>{formatEuro(order.total)}</span>
              </div>
            </div>
            <WhoOwes
              organizerName={order.organizerName}
              people={order.people.filter((p) => p.status === "covered")}
            />
            <button className="modal-btn-primary modal-btn-full" onClick={onGroupDone}>
              Nouvelle commande
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
