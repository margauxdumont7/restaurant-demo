import { useState } from "react";
import { formatEuro, fractionLabel, initialOf, plural } from "../split";

export function Avatar({ name, large = false }) {
  return (
    <span className={`avatar ${large ? "avatar--lg" : ""}`} aria-hidden="true">
      {initialOf(name)}
    </span>
  );
}

export function StatusPill({ status, organizerName }) {
  if (status === "paid") return <span className="status-pill status-pill--paid">Payé ✓</span>;
  if (status === "covered") return <span className="status-pill status-pill--covered">Payé par {organizerName}</span>;
  return <span className="status-pill status-pill--pending">En attente</span>;
}

export function ProgressBar({ value, max }) {
  const pct = max === 0 ? 100 : Math.min(100, (value / max) * 100);
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Une ligne de la part d'une personne : « ⅓ Pizza Margherita   4,33 € ». */
export function ShareItemRow({ item }) {
  const fraction = fractionLabel(item.num, item.den);
  return (
    <li className="modal-item-row">
      <span className="modal-item-emoji">{item.emoji}</span>
      <span className="modal-item-name">
        {fraction && <span className="share-fraction">{fraction} </span>}
        {item.name}
      </span>
      <span className="modal-item-price">{formatEuro(item.cents)}</span>
    </li>
  );
}

export function ShareTotals({ person, totalLabel = "Total" }) {
  return (
    <div className="modal-totals">
      <div className="modal-totals-row"><span>Sous-total</span><span>{formatEuro(person.subtotal)}</span></div>
      <div className="modal-totals-row"><span>TVA (20 %)</span><span>{formatEuro(person.tax)}</span></div>
      <div className="modal-totals-row modal-totals-total"><span>{totalLabel}</span><span>{formatEuro(person.total)}</span></div>
    </div>
  );
}

/** Carte dépliable par personne (CA8). */
export function PersonCard({ person, label }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`person-card ${open ? "person-card--open" : ""}`}>
      <button type="button" className="person-card-header" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Avatar name={person.name} large />
        <span className="person-card-name">
          {label}
          <span className="person-card-meta">
            {person.items.length === 0 ? "Aucun article" : plural(person.items.length, "article", "articles")}
          </span>
        </span>
        <span className="person-card-total">{formatEuro(person.total)}</span>
        <span className="chevron" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="person-card-body">
          {person.items.length > 0 && (
            <ul className="modal-item-list">
              {person.items.map((item) => <ShareItemRow key={item.lineId} item={item} />)}
            </ul>
          )}
          <ShareTotals person={person} />
        </div>
      )}
    </div>
  );
}

/** « Ce que chacun doit à Léa » (CA10, CA15). */
export function WhoOwes({ organizerName, people }) {
  if (people.length === 0) return null;
  return (
    <div className="owes-box">
      <p className="modal-section-title">Ce que chacun doit à {organizerName}</p>
      <ul className="owes-list">
        {people.map((p) => (
          <li key={p.guestId} className="person-row">
            <Avatar name={p.name} />
            <span className="person-row-name">{p.name}</span>
            <span>{formatEuro(p.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
