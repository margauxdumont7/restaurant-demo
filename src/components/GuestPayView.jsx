import { useEffect, useState } from "react";
import CardForm from "./CardForm";
import { Avatar, ProgressBar, ShareItemRow, ShareTotals, StatusPill } from "./SplitUI";
import { formatEuro, lineCents } from "../split";
import { paidAmount, payGuestShare, pendingAmount, useStoredOrder } from "../groupOrder";

/** Ce que voit un invité qui ouvre son lien `#/pay/<orderNumber>/<guestId>` (US10, CA16-CA17, CA21, E6-E7). */
export default function GuestPayView({ orderNumber, guestId }) {
  const order = useStoredOrder(orderNumber);
  const [step, setStep] = useState("view"); // view | card | processing | done
  const [showFullOrder, setShowFullOrder] = useState(false);

  const person = order?.people.find((p) => p.guestId === guestId && !p.isOrganizer);

  useEffect(() => {
    if (step !== "processing") return;
    const timer = setTimeout(() => {
      const outcome = payGuestShare(orderNumber, guestId);
      // Si l'organisatrice a payé cette part entre-temps, l'écran « déjà payé par » s'affiche.
      setStep(outcome === "paid" ? "done" : "view");
    }, 2000);
    return () => clearTimeout(timer);
  }, [step, orderNumber, guestId]);

  useEffect(() => {
    const previous = document.title;
    document.title = "Payez votre part · roofood";
    return () => { document.title = previous; };
  }, []);

  function backToMenu() {
    window.location.hash = "";
  }

  /**
   * « ← Retour » : si la page a été ouverte depuis l'écran de suivi de Léa (« Ouvrir ↗ »),
   * on referme l'onglet pour retrouver celui de Léa, mis à jour en direct.
   * Sinon (lien collé à la main), on affiche le suivi de la commande dans cet onglet.
   */
  function goBack() {
    if (window.opener && !window.opener.closed) {
      window.opener.focus();
      window.close();
    }
    setTimeout(() => {
      if (!window.closed) window.location.hash = "#/groupe";
    }, 150);
  }

  let content;

  if (!order || !person) {
    // E7
    content = (
      <div className="modal-step modal-step-centered">
        <div className="info-icon">!</div>
        <h2 className="success-title">Ce lien de paiement n'est plus valide</h2>
        <p className="processing-subtitle">Demandez un nouveau lien à la personne qui a commandé.</p>
        <button className="modal-btn-primary modal-btn-full" onClick={backToMenu}>Retour au menu</button>
      </div>
    );
  } else if (step === "processing") {
    content = (
      <div className="modal-step modal-step-centered">
        <div className="spinner" />
        <p className="processing-title">Paiement en cours…</p>
        <p className="processing-subtitle">Merci de ne pas fermer cette fenêtre.</p>
      </div>
    );
  } else if (step === "done") {
    // CA17
    content = (
      <div className="modal-step modal-step-centered">
        <div className="success-icon">✓</div>
        <h2 className="success-title">C'est tout bon !</h2>
        <p className="success-meta">Vous avez payé {formatEuro(person.total)} · Commande {order.orderNumber}</p>
        <p className="info-text">
          {order.status === "sent"
            ? `Tout le monde a payé : la commande de ${order.organizerName} est partie au restaurant.`
            : `La commande de ${order.organizerName} partira dès que tout le monde aura payé.`}
        </p>
        <GroupStatus order={order} viewerId={guestId} />
      </div>
    );
  } else if (person.status === "paid") {
    // CA21
    content = (
      <div className="modal-step modal-step-centered">
        <div className="success-icon">✓</div>
        <h2 className="success-title">Vous avez déjà payé {formatEuro(person.total)}</h2>
        <p className="info-text">
          {order.status === "sent"
            ? "La commande est partie au restaurant."
            : `La commande de ${order.organizerName} partira dès que tout le monde aura payé.`}
        </p>
        <GroupStatus order={order} viewerId={guestId} />
      </div>
    );
  } else if (person.status === "covered") {
    // E6
    content = (
      <div className="modal-step modal-step-centered">
        <div className="info-icon">€</div>
        <h2 className="success-title">
          {order.organizerName} a déjà payé votre part ({formatEuro(person.total)})
        </h2>
        <p className="info-text">Réglez directement avec {order.organizerName}.</p>
        <GroupStatus order={order} viewerId={guestId} />
      </div>
    );
  } else if (step === "card") {
    content = (
      <CardForm
        title="Payer votre part"
        intro={<p className="modal-subtitle">Commande {order.orderNumber} · commande de groupe de {order.organizerName}</p>}
        payLabel={`Payer ${formatEuro(person.total)}`}
        onBack={() => setStep("view")}
        onPay={() => setStep("processing")}
      />
    );
  } else {
    // CA16
    content = (
      <div className="modal-step">
        <div className="guest-invite">
          <Avatar name={order.organizerName} large />
          <h2 className="modal-title guest-invite-title">
            {order.organizerName} vous invite à payer votre part
          </h2>
        </div>
        <p className="modal-subtitle">Commande {order.orderNumber} chez roofood</p>

        <BillStatus order={order} />

        <p className="modal-section-title">Votre part</p>
        <ul className="modal-item-list">
          {person.items.map((item) => <ShareItemRow key={item.lineId} item={item} />)}
        </ul>
        <ShareTotals person={person} />

        <button type="button" className="text-btn see-full-order" aria-expanded={showFullOrder} onClick={() => setShowFullOrder((s) => !s)}>
          {showFullOrder ? "Masquer la commande ▴" : "Voir toute la commande ▾"}
        </button>
        {showFullOrder && (
          <div className="full-order">
            <ul className="modal-item-list">
              {order.items.map((item) => (
                <li key={item.lineId} className="modal-item-row">
                  <span className="modal-item-emoji">{item.emoji}</span>
                  <span className="modal-item-name">{item.name}</span>
                  <span className="modal-item-qty">x{item.quantity}</span>
                  <span className="modal-item-price">{formatEuro(lineCents(item))}</span>
                </li>
              ))}
            </ul>
            <div className="modal-totals">
              <div className="modal-totals-row"><span>Sous-total</span><span>{formatEuro(order.subtotal)}</span></div>
              <div className="modal-totals-row"><span>TVA (20 %)</span><span>{formatEuro(order.tax)}</span></div>
              <div className="modal-totals-row modal-totals-total"><span>Total de la commande</span><span>{formatEuro(order.total)}</span></div>
            </div>
            <GroupStatus order={order} viewerId={guestId} />
          </div>
        )}

        <button className="modal-btn-primary modal-btn-full" onClick={() => setStep("card")}>
          Payer {formatEuro(person.total)}
        </button>
      </div>
    );
  }

  const canGoBack = order && person && step !== "processing" && step !== "card";

  return (
    <main className="guest-view">
      <div className="guest-column">
        {canGoBack && (
          <button type="button" className="text-btn guest-back" onClick={goBack}>
            ← Retour
          </button>
        )}
        <div className="modal guest-card">{content}</div>
      </div>
    </main>
  );
}

function GroupStatus({ order, viewerId }) {
  return (
    <div className="owes-box">
      <p className="modal-section-title">Paiements du groupe</p>
      <ul className="owes-list">
        {order.people.map((p) => (
          <li key={p.guestId} className="person-row">
            <Avatar name={p.name} />
            <span className="person-row-name">{p.guestId === viewerId ? `${p.name} (vous)` : p.name}</span>
            <StatusPill status={p.status} organizerName={order.organizerName} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** État de l'addition, façon « reste à payer » (inspiré des apps de paiement à table). */
function BillStatus({ order }) {
  return (
    <div className="bill-status">
      <div className="bill-status-row">
        <span>Total de la commande</span>
        <span>{formatEuro(order.total)}</span>
      </div>
      <ProgressBar value={paidAmount(order)} max={order.total} />
      <div className="bill-status-row bill-status-row--muted">
        <span>Déjà payé {formatEuro(paidAmount(order))}</span>
        <span className="bill-status-left">Reste à payer {formatEuro(pendingAmount(order))}</span>
      </div>
    </div>
  );
}
