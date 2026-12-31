import { useState } from 'preact/hooks';
import { getCheckThresholds } from '../utils/calculations.js';

export function DicePanel({ latestRoll, onRerollWithGbp, onClear, rollLog }) {
  const [showLog, setShowLog] = useState(false);

  if (!latestRoll && (!rollLog || rollLog.length === 0)) {
    return null;
  }

  const canReroll =
    latestRoll &&
    latestRoll.kind === 'check' &&
    latestRoll.outcome === 'fail' &&
    latestRoll.canUseGbp;

  const badgeClass = latestRoll
    ? latestRoll.outcome === 'crit_success'
      ? 'roll-banner crit-success'
      : latestRoll.outcome === 'success'
        ? 'roll-banner success'
        : latestRoll.outcome === 'crit_fail' || latestRoll.triggered
          ? 'roll-banner crit-fail'
          : latestRoll.outcome === 'fail'
            ? 'roll-banner fail'
            : 'roll-banner neutral'
    : 'roll-banner neutral';

  return (
    <section class="dice-panel no-print" aria-live="polite">
      {latestRoll && (
        <div class={badgeClass}>
          <div class="roll-main">
            <span class="roll-value">{latestRoll.rollDisplay}</span>
            <div class="roll-details">
              <strong>{latestRoll.title}</strong>
              <span class="roll-subtitle">{latestRoll.subtitle}</span>
            </div>
          </div>
          <div class="roll-actions">
            {canReroll && (
              <button
                type="button"
                class="btn btn-warning btn-sm"
                onClick={() => onRerollWithGbp(latestRoll)}
              >
                Geistesblitz einsetzen (nochmal würfeln)
              </button>
            )}
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              onClick={() => setShowLog(!showLog)}
            >
              Verlauf ({rollLog.length})
            </button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              onClick={onClear}
              aria-label="Meldung schließen"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {!latestRoll && rollLog.length > 0 && (
        <div class="roll-log-toggle">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            onClick={() => setShowLog(!showLog)}
          >
            Würfelverlauf anzeigen ({rollLog.length})
          </button>
        </div>
      )}

      {showLog && rollLog.length > 0 && (
        <div class="roll-log">
          <ul>
            {rollLog.slice(0, 12).map((entry) => (
              <li key={entry.id}>
                <span class="log-time">{entry.time}</span>
                <span class="log-title">{entry.title}:</span>
                <strong class="log-value">{entry.rollDisplay}</strong>
                <span class="log-sub">{entry.subtitle}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function CheckThresholdHint({ value }) {
  const t = getCheckThresholds(value);
  return (
    <span class="threshold-hint" title={`Krit. Erfolg: 1–${t.critSuccessMax} | Krit. Fehlschlag: ${t.critFailMin}–100`}>
      K+ ≤{t.critSuccessMax} / K− ≥{t.critFailMin}
    </span>
  );
}
