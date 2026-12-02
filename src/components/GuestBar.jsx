import { useState } from "react";
import { Avatar } from "./SplitUI";
import { MAX_GUESTS, MAX_NAME_LENGTH } from "../split";

/**
 * Personnes du partage (US2, CA2, CA19, R1 à R3).
 * Au départ : « Léa (vous) » + la puce « + Ajouter des personnes ».
 * Un clic ouvre les suggestions (amis récents) et un champ pour taper un autre prénom.
 * Une personne n'entre dans le partage que si on clique dessus.
 */
export default function GuestBar({ guests, suggestions, organizerId, disabled, onAdd, onAddSuggestion, onRename, onRemove }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const canAddMore = guests.length < MAX_GUESTS;

  function openPicker() {
    setEditingId(null);
    setPickerOpen(true);
    setDraft("");
    setError("");
  }

  function openRename(guest) {
    setPickerOpen(false);
    setEditingId(guest.id);
    setDraft(guest.name);
    setError("");
  }

  function closeForms() {
    setPickerOpen(false);
    setEditingId(null);
    setDraft("");
    setError("");
  }

  function pickSuggestion(contact) {
    const err = onAddSuggestion(contact);
    setError(err ?? "");
  }

  function submit(e) {
    e.preventDefault();
    if (editingId) {
      const err = onRename(editingId, draft);
      if (err) setError(err);
      else closeForms();
      return;
    }
    const err = onAdd(draft);
    if (err) setError(err);
    else {
      setDraft(""); // on reste ouvert pour en ajouter d'autres
      setError("");
    }
  }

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
                  aria-label={`Retirer ${g.name} du partage`}
                  onClick={() => onRemove(g.id)}
                >
                  ✕
                </button>
              )}
            </span>
          );
        })}
        {!pickerOpen && !editingId && !disabled && canAddMore && (
          <button type="button" className="filter-btn guest-add-chip" onClick={openPicker}>
            + Ajouter des personnes
          </button>
        )}
      </div>

      {pickerOpen && (
        <div className="guest-picker">
          <div className="guest-picker-header">
            <span className="cart-per-person-title">Ajouter au partage</span>
            <button type="button" className="text-btn" onClick={closeForms}>Terminé</button>
          </div>

          {!canAddMore ? (
            <p className="split-hint">{MAX_GUESTS} personnes maximum par commande de groupe.</p>
          ) : (
            <>
              {suggestions.length > 0 && (
                <div className="guest-bar" aria-label="Amis récents">
                  {suggestions.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="filter-btn guest-chip guest-suggestion"
                      onClick={() => pickSuggestion(c)}
                    >
                      <Avatar name={c.name} />
                      {c.name}
                      <span className="guest-suggestion-plus" aria-hidden="true">+</span>
                    </button>
                  ))}
                </div>
              )}
              <form className="guest-form" onSubmit={submit}>
                <div className="guest-form-row">
                  <input
                    className={`card-input ${error ? "card-input--error" : ""}`}
                    type="text"
                    aria-label="Autre prénom"
                    maxLength={MAX_NAME_LENGTH + 10}
                    placeholder="Autre prénom"
                    value={draft}
                    onChange={(e) => { setDraft(e.target.value); setError(""); }}
                    onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); closeForms(); } }}
                  />
                  <button type="submit" className="add-btn">Ajouter</button>
                </div>
              </form>
            </>
          )}
          {error && <p className="field-error" role="alert">{error}</p>}
        </div>
      )}

      {editingId && (
        <form className="guest-form" onSubmit={submit}>
          <label className="card-label">
            Renommer
            <div className="guest-form-row">
              <input
                className={`card-input ${error ? "card-input--error" : ""}`}
                type="text"
                autoFocus
                maxLength={MAX_NAME_LENGTH + 10}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setError(""); }}
                onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); closeForms(); } }}
              />
              <button type="submit" className="add-btn">Enregistrer</button>
              <button type="button" className="remove-btn" aria-label="Annuler" onClick={closeForms}>✕</button>
            </div>
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
