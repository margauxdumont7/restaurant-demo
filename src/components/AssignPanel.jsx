import { useState } from "react";
import { Avatar } from "./SplitUI";
import { formatEuro, lineCents, lineShares, percentLabel, MAX_WEIGHT } from "../split";

/** Assign one cart line to one or several people (US3–US5, CA3–CA5, CA20). */
export default function AssignPanel({ line, guests, organizerId, onDone, onCancel }) {
  const [mode, setMode] = useState(line.split?.mode ?? "equal");
  const [weights, setWeights] = useState(() => ({ ...(line.split?.weights ?? {}) }));

  const checkedIds = guests.filter((g) => weights[g.id] > 0).map((g) => g.id);
  const draft = { ...line, split: { mode, weights } };
  const shares = Object.fromEntries(lineShares(draft, guests).map((s) => [s.guestId, s]));

  function toggle(id) {
    setWeights((w) => ({ ...w, [id]: w[id] > 0 ? 0 : 1 }));
  }

  function step(id, delta) {
    setWeights((w) => ({ ...w, [id]: Math.min(MAX_WEIGHT, Math.max(1, (w[id] || 1) + delta)) }));
  }

  function done() {
    const clean = Object.fromEntries(
      checkedIds.map((id) => [id, mode === "custom" ? weights[id] : 1])
    );
    const finalMode = checkedIds.length === 1 ? "equal" : mode; // R4
    onDone({ mode: finalMode, weights: finalMode === "equal" ? Object.fromEntries(checkedIds.map((id) => [id, 1])) : clean });
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="assign-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-step">
          <h2 className="modal-title" id="assign-title">
            Who had the {line.emoji} {line.name}?
          </h2>
          <p className="modal-subtitle">{formatEuro(lineCents(line))} · tick everyone who shared it</p>

          <div className="segmented" role="group" aria-label="Split type">
            <button type="button" className={`filter-btn ${mode === "equal" ? "active" : ""}`} onClick={() => setMode("equal")}>
              Equal split
            </button>
            <button type="button" className={`filter-btn ${mode === "custom" ? "active" : ""}`} onClick={() => setMode("custom")}>
              Custom split
            </button>
          </div>
          {mode === "custom" && (
            <p className="split-hint split-hint--panel">Set how many shares each person had, e.g. 2 shares vs 1 share.</p>
          )}

          <ul className="assign-list">
            {guests.map((g) => {
              const checked = weights[g.id] > 0;
              const share = shares[g.id];
              return (
                <li key={g.id} className={`assign-row ${checked ? "assign-row--checked" : ""}`}>
                  <label className="assign-row-label">
                    <input type="checkbox" checked={checked} onChange={() => toggle(g.id)} />
                    <Avatar name={g.name} />
                    <span className="assign-row-name">{g.id === organizerId ? `${g.name} (You)` : g.name}</span>
                  </label>
                  {checked && mode === "custom" && (
                    <span className="stepper" aria-label={`Shares for ${g.name}`}>
                      <button type="button" aria-label="One share less" disabled={weights[g.id] <= 1} onClick={() => step(g.id, -1)}>−</button>
                      <span>{weights[g.id]}</span>
                      <button type="button" aria-label="One share more" disabled={weights[g.id] >= MAX_WEIGHT} onClick={() => step(g.id, 1)}>+</button>
                    </span>
                  )}
                  <span className="assign-amount">
                    {share ? formatEuro(share.cents) : "—"}
                    {share && mode === "custom" && (
                      <span className="assign-pct">{percentLabel(share.weight, share.weightSum)}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="modal-actions">
            <button className="modal-btn-secondary" onClick={onCancel}>Cancel</button>
            <button className="modal-btn-primary" disabled={checkedIds.length === 0} onClick={done}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
