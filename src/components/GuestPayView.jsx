import { useEffect, useState } from "react";
import CardForm from "./CardForm";
import { Avatar, ShareItemRow, ShareTotals, StatusPill } from "./SplitUI";
import { formatEuro, lineCents } from "../split";
import { payGuestShare, useStoredOrder } from "../groupOrder";

/** What a guest sees when opening their link `#/pay/<orderNumber>/<guestId>` (US10, CA16–CA17, CA21, E6–E7). */
export default function GuestPayView({ orderNumber, guestId }) {
  const order = useStoredOrder(orderNumber);
  const [step, setStep] = useState("view"); // view | card | processing | done
  const [showFullOrder, setShowFullOrder] = useState(false);

  const person = order?.people.find((p) => p.guestId === guestId && !p.isOrganizer);

  useEffect(() => {
    if (step !== "processing") return;
    const timer = setTimeout(() => {
      const outcome = payGuestShare(orderNumber, guestId);
      // If the organizer covered the share meanwhile, the "covered" screen shows instead.
      setStep(outcome === "paid" ? "done" : "view");
    }, 2000);
    return () => clearTimeout(timer);
  }, [step, orderNumber, guestId]);

  useEffect(() => {
    const previous = document.title;
    document.title = "Pay your share · roofood";
    return () => { document.title = previous; };
  }, []);

  function backToMenu() {
    window.location.hash = "";
  }

  let content;

  if (!order || !person) {
    // E7
    content = (
      <div className="modal-step modal-step-centered">
        <div className="info-icon">!</div>
        <h2 className="success-title">This payment link is no longer valid</h2>
        <p className="processing-subtitle">Ask the person who ordered to send you a new link.</p>
        <button className="modal-btn-primary modal-btn-full" onClick={backToMenu}>Back to menu</button>
      </div>
    );
  } else if (step === "processing") {
    content = (
      <div className="modal-step modal-step-centered">
        <div className="spinner" />
        <p className="processing-title">Processing your payment…</p>
        <p className="processing-subtitle">Please do not close this window.</p>
      </div>
    );
  } else if (step === "done") {
    // CA17
    content = (
      <div className="modal-step modal-step-centered">
        <div className="success-icon">✓</div>
        <h2 className="success-title">You're all set!</h2>
        <p className="success-meta">You paid {formatEuro(person.total)} · Order {order.orderNumber}</p>
        <p className="info-text">
          {order.status === "sent"
            ? `Everyone has paid: ${order.organizerName}'s order has been sent to the restaurant.`
            : `${order.organizerName}'s order will be sent once everyone has paid.`}
        </p>
        <GroupStatus order={order} viewerId={guestId} />
      </div>
    );
  } else if (person.status === "paid") {
    // CA21
    content = (
      <div className="modal-step modal-step-centered">
        <div className="success-icon">✓</div>
        <h2 className="success-title">You've already paid {formatEuro(person.total)}</h2>
        <p className="info-text">
          {order.status === "sent"
            ? "The order has been sent to the restaurant."
            : `${order.organizerName}'s order will be sent once everyone has paid.`}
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
          {order.organizerName} already covered your share ({formatEuro(person.total)})
        </h2>
        <p className="info-text">Settle up with {order.organizerName} directly.</p>
        <GroupStatus order={order} viewerId={guestId} />
      </div>
    );
  } else if (step === "card") {
    content = (
      <CardForm
        title="Pay your share"
        intro={<p className="modal-subtitle">Order {order.orderNumber} · {order.organizerName}'s group order</p>}
        payLabel={`Pay ${formatEuro(person.total)}`}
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
            {order.organizerName} invited you to pay your share
          </h2>
        </div>
        <p className="modal-subtitle">
          Order {order.orderNumber} from roofood. Here is what you had:
        </p>

        <ul className="modal-item-list">
          {person.items.map((item) => <ShareItemRow key={item.lineId} item={item} />)}
        </ul>
        <ShareTotals person={person} />

        <button type="button" className="text-btn see-full-order" aria-expanded={showFullOrder} onClick={() => setShowFullOrder((s) => !s)}>
          {showFullOrder ? "Hide full order ▴" : "See full order ▾"}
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
              <div className="modal-totals-row"><span>Subtotal</span><span>{formatEuro(order.subtotal)}</span></div>
              <div className="modal-totals-row"><span>Tax (20%)</span><span>{formatEuro(order.tax)}</span></div>
              <div className="modal-totals-row modal-totals-total"><span>Order total</span><span>{formatEuro(order.total)}</span></div>
            </div>
            <GroupStatus order={order} viewerId={guestId} />
          </div>
        )}

        <button className="modal-btn-primary modal-btn-full" onClick={() => setStep("card")}>
          Pay {formatEuro(person.total)}
        </button>
      </div>
    );
  }

  return (
    <main className="guest-view">
      <div className="modal guest-card">{content}</div>
    </main>
  );
}

function GroupStatus({ order, viewerId }) {
  return (
    <div className="owes-box">
      <p className="modal-section-title">Group payments</p>
      <ul className="owes-list">
        {order.people.map((p) => (
          <li key={p.guestId} className="person-row">
            <Avatar name={p.name} />
            <span className="person-row-name">{p.guestId === viewerId ? `${p.name} (You)` : p.name}</span>
            <StatusPill status={p.status} organizerName={order.organizerName} />
          </li>
        ))}
      </ul>
    </div>
  );
}
