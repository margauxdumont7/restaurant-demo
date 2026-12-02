import { useState } from "react";

/** Formulaire carte, extrait de PaymentModal pour être réutilisé dans la vue invité. */
export default function CardForm({ title = "Paiement", intro, payLabel, onPay, onBack, backLabel = "Retour" }) {
  const [form, setForm] = useState({ name: "", number: "", expiry: "", cvv: "" });

  function handleNumberChange(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 16);
    const formatted = digits.replace(/(.{4})/g, "$1 ").trim();
    setForm((f) => ({ ...f, number: formatted }));
  }

  function handleExpiryChange(e) {
    const raw = e.target.value.replace(/\D/g, "").slice(0, 4);
    const formatted = raw.length > 2 ? raw.slice(0, 2) + "/" + raw.slice(2) : raw;
    setForm((f) => ({ ...f, expiry: formatted }));
  }

  const canPay =
    form.name.trim() &&
    form.number.replace(/\s/g, "").length === 16 &&
    form.expiry.length === 5 &&
    form.cvv.length >= 3;

  return (
    <div className="modal-step">
      <h2 className="modal-title">{title}</h2>
      {intro}
      <div className="card-form">
        <label className="card-label">
          Nom sur la carte
          <input
            className="card-input"
            type="text"
            placeholder="Marie Dupont"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </label>
        <label className="card-label">
          Numéro de carte
          <input
            className="card-input"
            type="text"
            inputMode="numeric"
            placeholder="1234 5678 9012 3456"
            value={form.number}
            onChange={handleNumberChange}
          />
        </label>
        <div className="card-row">
          <label className="card-label">
            Expiration
            <input
              className="card-input"
              type="text"
              inputMode="numeric"
              placeholder="MM/AA"
              value={form.expiry}
              onChange={handleExpiryChange}
            />
          </label>
          <label className="card-label">
            Cryptogramme
            <input
              className="card-input"
              type="text"
              inputMode="numeric"
              placeholder="123"
              maxLength={4}
              value={form.cvv}
              onChange={(e) => setForm((f) => ({ ...f, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) }))}
            />
          </label>
        </div>
      </div>
      <div className="modal-actions">
        {onBack && <button className="modal-btn-secondary" onClick={onBack}>{backLabel}</button>}
        <button className="modal-btn-primary" disabled={!canPay} onClick={onPay}>
          {payLabel}
        </button>
      </div>
    </div>
  );
}
