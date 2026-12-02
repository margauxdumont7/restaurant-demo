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
  return new Date(date).toLocaleString("en-GB", {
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

  // Organizer's own payment.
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

  // "Cover remaining": recomputed from storage at payment time (E5).
  useEffect(() => {
    if (step !== "cover-processing") return;
    const timer = setTimeout(() => {
      coverRemaining(orderNumber);
      setStep("sent");
    }, 2000);
    return () => clearTimeout(timer);
  }, [step, orderNumber]);

  // Live: when the last guest pays in another tab, move on (CA14, E5).
  const view = (step === "waiting" || step === "cover-card") && order?.status === "sent" ? "sent" : step;

  function handleOverlayClick() {
    if (view === "processing" || view === "cover-processing") return;
    if (view === "sent") onGroupDone();
    else onClose();
  }

  function proceed() {
    if (splitActive && payMode === "everyone_pays_share" && myShare === 0) {
      // Nothing to pay for the organizer: create the group order straight away.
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
      window.prompt("Copy this payment link:", link);
    }
  }

  const owesOrganizer = split.people.filter((p) => p.guestId !== organizerId && p.total > 0);

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>

        {view === "summary" && (
          <div className="modal-step">
            <h2 className="modal-title">Order Summary</h2>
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
                <span>Subtotal</span><span>{formatEuro(split.subtotal)}</span>
              </div>
              <div className="modal-totals-row">
                <span>Tax (20%)</span><span>{formatEuro(split.tax)}</span>
              </div>
              <div className="modal-totals-row modal-totals-total">
                <span>Total</span><span>{formatEuro(split.total)}</span>
              </div>
            </div>

            {splitActive && (
              <>
                <p className="modal-section-title">Split by person</p>
                <div className="person-cards">
                  {split.people.map((p) => (
                    <PersonCard key={p.guestId} person={p} label={displayName(p, organizerId)} />
                  ))}
                </div>

                <p className="modal-section-title">How do you want to pay?</p>
                <div className="pay-options" role="radiogroup" aria-label="Payment mode">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={payMode === "organizer_pays_all"}
                    className={`filter-btn pay-option ${payMode === "organizer_pays_all" ? "active" : ""}`}
                    onClick={() => setPayMode("organizer_pays_all")}
                  >
                    <span className="pay-option-title">I pay for everyone</span>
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
                      Everyone pays their share
                      <span className="pay-option-sub">Your friends get a payment link</span>
                    </span>
                    <span className="pay-option-amount">your share {formatEuro(myShare)}</span>
                  </button>
                </div>
              </>
            )}

            <div className="modal-actions">
              <button className="modal-btn-secondary" onClick={onClose}>Cancel</button>
              <button className="modal-btn-primary" disabled={splitActive && !payMode} onClick={proceed}>
                Proceed to Payment
              </button>
            </div>
          </div>
        )}

        {view === "card" && (
          <CardForm
            intro={
              splitActive && payMode === "everyone_pays_share" ? (
                <p className="modal-subtitle">
                  You pay your share first. Then each guest gets a link to pay theirs. The order is sent to the restaurant once everyone has paid.
                </p>
              ) : null
            }
            payLabel={
              splitActive && payMode === "everyone_pays_share"
                ? `Pay my share ${formatEuro(amountToPay)}`
                : `Pay ${formatEuro(amountToPay)}`
            }
            onBack={() => setStep("summary")}
            onPay={() => setStep("processing")}
          />
        )}

        {(view === "processing" || view === "cover-processing") && (
          <div className="modal-step modal-step-centered">
            <div className="spinner" />
            <p className="processing-title">Processing your payment…</p>
            <p className="processing-subtitle">Please do not close this window.</p>
          </div>
        )}

        {view === "success" && (
          <div className="modal-step modal-step-centered">
            <div className="success-icon">✓</div>
            <h2 className="success-title">Payment Successful!</h2>
            <p className="success-meta">Order {orderNumber} · {formatTime(orderTime)}</p>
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
                <span>Total paid</span><span>{formatEuro(split.total)}</span>
              </div>
            </div>
            {splitActive && <WhoOwes organizerName={organizerName} people={owesOrganizer} />}
            <button className="modal-btn-primary modal-btn-full" onClick={onSuccess}>
              Start New Order
            </button>
          </div>
        )}

        {view === "waiting" && order && (
          <div className="modal-step">
            <h2 className="modal-title">Waiting for your group</h2>
            <p className="modal-subtitle">
              Order {order.orderNumber} · sent to the restaurant once everyone has paid
            </p>

            <div className="progress-label">
              <span>{formatEuro(paidAmount(order))} of {formatEuro(order.total)} paid</span>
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
                      {p.items.length === 0 && <span className="person-row-note"> · No items</span>}
                    </span>
                    <span className="waiting-amount">{formatEuro(p.total)}</span>
                    <StatusPill status={p.status} organizerName={order.organizerName} />
                  </div>
                  {p.status === "pending" && (
                    <div className="waiting-row-actions">
                      <button type="button" className="add-btn add-btn--sm" onClick={() => copyLink(p.guestId)}>
                        {copiedId === p.guestId ? "Copied ✓" : "Copy link"}
                      </button>
                      <a
                        className="text-btn"
                        href={guestLink(order.orderNumber, p.guestId)}
                        target="_blank"
                        rel="noopener"
                      >
                        Open ↗
                      </a>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            <div className="modal-actions">
              <button className="modal-btn-secondary" onClick={onClose}>Close</button>
              <button className="modal-btn-primary" onClick={() => setStep("cover-card")}>
                Cover remaining {formatEuro(pendingAmount(order))}
              </button>
            </div>
          </div>
        )}

        {view === "cover-card" && order && (
          <CardForm
            title="Cover remaining shares"
            intro={
              <p className="modal-subtitle">
                You're paying for{" "}
                {order.people.filter((p) => p.status === "pending").map((p) => p.name).join(" and ")}.
                {" "}They can settle up with you later.
              </p>
            }
            payLabel={`Pay ${formatEuro(pendingAmount(order))}`}
            onBack={() => setStep("waiting")}
            onPay={() => setStep("cover-processing")}
          />
        )}

        {inGroupFlow && !order && (
          <div className="modal-step modal-step-centered">
            <h2 className="success-title">This group order can't be found</h2>
            <p className="processing-subtitle">It may have been cleared from this browser.</p>
            <button className="modal-btn-primary modal-btn-full" onClick={onGroupDone}>Back to menu</button>
          </div>
        )}

        {view === "sent" && order && (
          <div className="modal-step modal-step-centered">
            <div className="success-icon">✓</div>
            <h2 className="success-title">Order sent to the restaurant!</h2>
            <p className="success-meta">
              Order {order.orderNumber} · {formatTime(order.sentAt ?? order.createdAt)}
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
                <span>Order total</span><span>{formatEuro(order.total)}</span>
              </div>
            </div>
            <WhoOwes
              organizerName={order.organizerName}
              people={order.people.filter((p) => p.status === "covered")}
            />
            <button className="modal-btn-primary modal-btn-full" onClick={onGroupDone}>
              Start New Order
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
