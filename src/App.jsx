import { useState, useEffect } from 'preact/hooks';
import { createEmptyCharacter, generateId } from './data/rules.js';
import { calculateCharacterStats, evaluateCheck, rollDie } from './utils/calculations.js';
import { decodeCharacterFromHash, loadAppState, saveAppState } from './utils/storage.js';
import { DicePanel } from './components/DicePanel.jsx';
import { PlayerMode } from './components/PlayerMode.jsx';
import { GmMode } from './components/GmMode.jsx';

export function App() {
  const [state, setState] = useState(() => {
    const initial = loadAppState();
    const fromHash = decodeCharacterFromHash();
    if (fromHash) {
      return {
        ...initial,
        mode: 'player',
        activeCharacterId: fromHash.id,
        characters: [fromHash, ...initial.characters],
      };
    }
    if (initial.characters.length === 0) {
      const first = createEmptyCharacter(initial.settings.defaultSkillPoints);
      return { ...initial, characters: [first], activeCharacterId: first.id };
    }
    return initial;
  });

  const [latestRoll, setLatestRoll] = useState(null);

  // Hash nach erfolgreichem Import bereinigen, damit ein Reload nicht dupliziert
  useEffect(() => {
    if (window.location.hash && window.location.hash.startsWith('#char=')) {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (e) {
        // Fallback ignorieren
      }
    }
  }, []);

  // Zustand persistent speichern
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  const activeCharacter =
    state.characters.find((c) => c.id === state.activeCharacterId) || state.characters[0];

  function logRoll(entry) {
    const now = new Date();
    const time =
      String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    const record = { ...entry, id: generateId(), time };
    setLatestRoll(record);
    setState((prev) => ({
      ...prev,
      rollLog: [record, ...prev.rollLog].slice(0, 30),
    }));
  }

  function handleRerollWithGbp(prevRoll) {
    const char = state.characters.find((c) => c.id === prevRoll.characterId);
    if (!char || !prevRoll.catId) return;
    const stats = calculateCharacterStats(char);
    if (stats.categories[prevRoll.catId].gbpLeft <= 0) return;

    // 1 Geistesblitzpunkt verbrauchen
    const nextUsed = (Number(char.gbpUsed?.[prevRoll.catId]) || 0) + 1;
    const updatedChar = {
      ...char,
      gbpUsed: { ...char.gbpUsed, [prevRoll.catId]: nextUsed },
      updatedAt: Date.now(),
    };
    updateCharacter(updatedChar);

    // Nachwürfeln
    const roll = rollDie(100);
    const result = evaluateCheck(roll, prevRoll.target);
    const remainingAfter = stats.categories[prevRoll.catId].gbpLeft - 1;
    logRoll({
      kind: 'check',
      catId: prevRoll.catId,
      characterId: char.id,
      target: prevRoll.target,
      outcome: result.outcome,
      canUseGbp: remainingAfter > 0,
      rollDisplay: `${roll}`,
      title: `GBP-Nachwurf: ${prevRoll.title}`,
      subtitle: `${result.label} · K+ 1–${result.critSuccessMax}, K− ${result.critFailMin}–100`,
    });
  }

  function updateCharacter(updated) {
    setState((prev) => ({
      ...prev,
      characters: prev.characters.map((c) => (c.id === updated.id ? updated : c)),
    }));
  }

  function addCharacter(char) {
    setState((prev) => ({
      ...prev,
      characters: [...prev.characters, char],
      activeCharacterId: char.id,
    }));
  }

  function deleteCharacter(id) {
    setState((prev) => {
      const remaining = prev.characters.filter((c) => c.id !== id);
      const nextActive =
        prev.activeCharacterId === id ? (remaining[0]?.id || null) : prev.activeCharacterId;
      return {
        ...prev,
        characters: remaining,
        activeCharacterId: nextActive,
        combat: {
          ...prev.combat,
          participants: prev.combat.participants.filter((p) => p.sourceCharId !== id),
        },
      };
    });
  }

  return (
    <div class="app-shell">
      <header class="app-header no-print">
        <div class="brand">
          <div class="brand-badge" aria-hidden="true">
            HTBAH
          </div>
          <div>
            <h1>How to be a Hero</h1>
            <p class="brand-sub">Charaktergenerator · Regelwerk Stand 21.12.2026</p>
          </div>
        </div>

        <nav class="mode-switch" aria-label="Modus wechseln">
          <button
            type="button"
            class={`mode-btn ${state.mode === 'player' ? 'active' : ''}`}
            onClick={() => setState((prev) => ({ ...prev, mode: 'player' }))}
          >
            Spieler
          </button>
          <button
            type="button"
            class={`mode-btn ${state.mode === 'gm' ? 'active' : ''}`}
            onClick={() => setState((prev) => ({ ...prev, mode: 'gm' }))}
          >
            Spielleiter
          </button>
        </nav>
      </header>

      <main class="app-main">
        <DicePanel
          latestRoll={latestRoll}
          rollLog={state.rollLog}
          onRerollWithGbp={handleRerollWithGbp}
          onClear={() => setLatestRoll(null)}
        />

        {state.mode === 'player' ? (
          <PlayerMode
            characters={state.characters}
            activeCharacter={activeCharacter}
            settings={state.settings}
            onSelectCharacter={(id) => setState((prev) => ({ ...prev, activeCharacterId: id }))}
            onAddCharacter={addCharacter}
            onUpdateCharacter={updateCharacter}
            onDeleteCharacter={deleteCharacter}
            onLogRoll={logRoll}
          />
        ) : (
          <GmMode
            characters={state.characters}
            settings={state.settings}
            combat={state.combat}
            onUpdateSettings={(settings) => setState((prev) => ({ ...prev, settings }))}
            onUpdateCharacter={updateCharacter}
            onAddCharacter={addCharacter}
            onOpenInPlayerMode={(id) =>
              setState((prev) => ({ ...prev, activeCharacterId: id, mode: 'player' }))
            }
            onUpdateCombat={(combat) => setState((prev) => ({ ...prev, combat }))}
            onLogRoll={logRoll}
          />
        )}
      </main>

      <footer class="app-footer no-print">
        <p>
          Alle Daten bleiben lokal im Browser (<code>localStorage</code>) — offline-tauglich &amp;
          ohne Tracking. Regeltexte &amp; Beispiele aus dem{' '}
          <a href="https://howtobeahero.de" target="_blank" rel="noopener noreferrer">
            How-to-be-a-Hero-Wiki
          </a>{' '}
          unter <strong>CC BY-NC-SA 4.0</strong> (How to be a Hero e. V.).
        </p>
      </footer>
    </div>
  );
}
