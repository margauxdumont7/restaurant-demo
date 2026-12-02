import { useState } from "react";
import { Avatar } from "./SplitUI";
import { formatEuro, lineCents, lineShares } from "../split";

/** Attribuer un article à une ou plusieurs personnes, à parts égales (US3, US4, CA3, CA4, CA20). */
export default function AssignPanel({ line, guests, organizerId, onDone, onCancel }) {
  const [checked, setChecked] = useState(() => line.assignees ?? []);

  const ordered = guests.filter((g) => checked.includes(g.id)).map((g) => g.id);
  const shares = Object.fromEntries(
    lineShares({ ...line, assignees: ordered }, guests).map((s) => [s.guestId, s])
  );

  function toggle(id) {
    setChecked((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="assign-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-step">
          <h2 className="modal-title" id="assign-title">
            Qui a pris : {line.emoji} {line.name} ?
          </h2>
          <p className="modal-subtitle">
            {formatEuro(lineCents(line))} · cochez chaque personne, le prix est divisé à parts égales
          </p>

          <ul className="assign-list">
            {guests.map((g) => {
              const isChecked = checked.includes(g.id);
              const share = shares[g.id];
              return (
                <li key={g.id} className={`assign-row ${isChecked ? "assign-row--checked" : ""}`}>
                  <label className="assign-row-label">
                    <input type="checkbox" checked={isChecked} onChange={() => toggle(g.id)} />
                    <Avatar name={g.name} />
                    <span className="assign-row-name">{g.id === organizerId ? `${g.name} (vous)` : g.name}</span>
                  </label>
                  <span className="assign-amount">{share ? formatEuro(share.cents) : "—"}</span>
                </li>
              );
            })}
          </ul>

          <div className="modal-actions">
            <button className="modal-btn-secondary" onClick={onCancel}>Annuler</button>
            <button className="modal-btn-primary" disabled={ordered.length === 0} onClick={() => onDone(ordered)}>
              Valider
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
