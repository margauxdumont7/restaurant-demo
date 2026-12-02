import { useState } from "react";
import { Avatar } from "./SplitUI";
import { MAX_GUESTS, MAX_NAME_LENGTH } from "../split";

/** Puces des invités + ajouter / renommer / retirer (US2, CA2, CA19, R1 à R3). */
export default function GuestBar({ guests, organizerId, disabled, onAdd, onRename, onRemove }) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  function openAdd() {
    setEditingId(null);
    setAdding(true);
    setDraft("");
    setError("");
  }

  function openRename(guest) {
    setAdding(false);
    setEditingId(guest.id);
    setDraft(guest.name);
    setError("");
  }

  function close() {
    setAdding(false);
    setEditingId(null);
    setError("");
  }

  function submit(e) {
    e.preventDefault();
    const err = editingId ? onRename(editingId, draft) : onAdd(draft);
    if (err) setError(err);
    else close();
  }

  const formOpen = adding || editingId;
  const canAddMore = guests.length < MAX_GUESTS;

  return (
    <div className="guest-section">
      <div className="guest-bar">
        {guests.map((g) => {
          const label = g.id === organizerId ? `${g.name} (vous)` : g.name;
          return (
            <span key={g.id} className={`filter-btn guest-chip ${editingId === g.id ? "active" : ""}`}>
              <Avatar name={g.name} />
              <button
                type="button"
                className="guest-chip-name"
                title="Cliquer pour renommer"
                aria-label={`${label}, renommer`}
                disabled={disabled}
                onClick={() => openRename(g)}
              >
                {label}
              </button>
              {g.id !== organizerId && !disabled && (
                <button
                  type="button"
                  className="remove-btn guest-chip-remove"
                  aria-label={`Retirer ${g.name} du groupe`}
                  onClick={() => onRemove(g.id)}
                >
                  ✕
                </button>
              )}
            </span>
          );
        })}
        {!formOpen && !disabled && canAddMore && (
          <button type="button" className="add-btn add-btn--sm" onClick={openAdd}>
            + Ajouter une personne
          </button>
        )}
      </div>

      {!canAddMore && !formOpen && !disabled && (
        <p className="split-hint">{MAX_GUESTS} personnes maximum par commande de groupe.</p>
      )}

      {formOpen && (
        <form className="guest-form" onSubmit={submit}>
          <label className="card-label">
            {editingId ? "Renommer" : "Prénom"}
            <div className="guest-form-row">
              <input
                className={`card-input ${error ? "card-input--error" : ""}`}
                type="text"
                autoFocus
                maxLength={MAX_NAME_LENGTH + 10}
                placeholder="ex. Hugo"
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setError(""); }}
                onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}
              />
              <button type="submit" className="add-btn">{editingId ? "Enregistrer" : "Ajouter"}</button>
              <button type="button" className="remove-btn" aria-label="Annuler" onClick={close}>✕</button>
            </div>
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
