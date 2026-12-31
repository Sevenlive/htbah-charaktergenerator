import { useState, useEffect, useRef } from 'preact/hooks';
import { createEmptyCharacter, generateId } from './data/rules.js';
import { calculateCharacterStats, evaluateCheck, rollDie } from './utils/calculations.js';
import { decodeCharacterFromHash, loadAppState, saveAppState } from './utils/storage.js';
import {
  createSession,
  deleteCharacterRemote,
  fetchSession,
  loadSavedSessionAuth,
  postRollRemote,
  readSessionFromUrl,
  saveCharacterRemote,
  saveSessionAuth,
  subscribeSessionEvents,
  updateSessionRemote,
} from './utils/api.js';
import { DicePanel } from './components/DicePanel.jsx';
import { SessionBar } from './components/SessionBar.jsx';
import { WelcomeScreen } from './components/WelcomeScreen.jsx';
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

  const [session, setSession] = useState(null); // { code, name, role, gmToken }
  const [connectionStatus, setConnectionStatus] = useState('offline');
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [latestRoll, setLatestRoll] = useState(null);
  const [onboardingDone, setOnboardingDone] = useState(() => {
    const urlAuth = readSessionFromUrl();
    const savedAuth = loadSavedSessionAuth();
    const fromHash = window.location.hash && window.location.hash.startsWith('#char=');
    return Boolean(urlAuth || savedAuth || fromHash);
  });

  const saveTimersRef = useRef({});
  const metaTimerRef = useRef(null);

  // Hash nach Charakter-Import bereinigen
  useEffect(() => {
    if (window.location.hash && window.location.hash.startsWith('#char=')) {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (e) {
        // ignorieren
      }
    }
  }, []);

  // Beim Start prüfen, ob ein Einladungslink (?session=...) oder eine gespeicherte Session vorliegt
  useEffect(() => {
    const urlAuth = readSessionFromUrl();
    const savedAuth = loadSavedSessionAuth();
    const target = urlAuth || savedAuth;
    if (!target) return;

    joinSessionInternal(target.code, target.gmToken || '');
  }, []);

  // SSE / Polling abonnieren, solange eine Session aktiv ist
  useEffect(() => {
    if (!session) {
      setConnectionStatus('offline');
      return undefined;
    }

    return subscribeSessionEvents(session.code, session.gmToken, {
      onStatus: (status) => setConnectionStatus(status),
      onSessionUpdated: (meta) => {
        setSession((prev) => (prev ? { ...prev, name: meta.name } : prev));
        setState((prev) => ({
          ...prev,
          settings: meta.settings || prev.settings,
          combat: meta.combat || prev.combat,
        }));
      },
      onCharacterUpdated: (char) => {
        setState((prev) => {
          const exists = prev.characters.some((c) => c.id === char.id);
          const characters = exists
            ? prev.characters.map((c) => (c.id === char.id ? char : c))
            : [...prev.characters, char];
          return {
            ...prev,
            characters,
            activeCharacterId: prev.activeCharacterId || char.id,
          };
        });
      },
      onCharacterDeleted: ({ id }) => {
        setState((prev) => {
          const remaining = prev.characters.filter((c) => c.id !== id);
          if (remaining.length === 0) {
            const fallback = createEmptyCharacter(prev.settings.defaultSkillPoints);
            return {
              ...prev,
              characters: [fallback],
              activeCharacterId: fallback.id,
            };
          }
          return {
            ...prev,
            characters: remaining,
            activeCharacterId:
              prev.activeCharacterId === id ? remaining[0].id : prev.activeCharacterId,
          };
        });
      },
      onRollAdded: (roll) => {
        setLatestRoll(roll);
        setState((prev) => {
          if (prev.rollLog.some((r) => r.id === roll.id)) return prev;
          return { ...prev, rollLog: [roll, ...prev.rollLog].slice(0, 30) };
        });
      },
      onFullSync: (snap) => applySnapshot(snap, session.gmToken),
    });
  }, [session?.code, session?.gmToken]);

  // Zustand nur im Lokal-Modus automatisch in localStorage speichern
  useEffect(() => {
    if (!session) {
      saveAppState(state);
    }
  }, [state, session]);

  function applySnapshot(snap, gmToken = '') {
    const isGm = snap.role === 'gm';
    const nextSession = {
      code: snap.code,
      name: snap.name,
      role: snap.role,
      gmToken: isGm ? gmToken : '',
    };
    setSession(nextSession);
    saveSessionAuth({ code: snap.code, gmToken: isGm ? gmToken : '' });

    setState((prev) => {
      let chars = Array.isArray(snap.characters) ? snap.characters : [];
      let activeId = prev.activeCharacterId;
      if (chars.length === 0) {
        const starter = createEmptyCharacter(snap.settings?.defaultSkillPoints || 400);
        chars = [starter];
        activeId = starter.id;
      } else if (!chars.some((c) => c.id === activeId)) {
        activeId = chars[0].id;
      }
      return {
        ...prev,
        mode: isGm ? prev.mode : 'player',
        characters: chars,
        activeCharacterId: activeId,
        settings: snap.settings || prev.settings,
        combat: snap.combat || prev.combat,
        rollLog: Array.isArray(snap.rolls) ? snap.rolls : [],
      };
    });
  }

  async function joinSessionInternal(code, gmToken = '') {
    setSessionBusy(true);
    setSessionError('');
    try {
      const snap = await fetchSession(code, gmToken);
      applySnapshot(snap, gmToken);
      setOnboardingDone(true);
      if (snap.role === 'gm') {
        setState((prev) => ({ ...prev, mode: 'gm' }));
      }
    } catch (e) {
      setSessionError(`Session „${code}“ konnte nicht geladen werden: ${e.message}`);
      saveSessionAuth(null);
      setOnboardingDone(false);
    } finally {
      setSessionBusy(false);
    }
  }

  async function handleCreateSession(name) {
    setSessionBusy(true);
    setSessionError('');
    try {
      const created = await createSession(name, state.settings);
      // Bestehende lokale Charaktere mit Namen direkt in die neue Session übernehmen
      const toSeed = state.characters.filter((c) => (c.name || '').trim().length > 0);
      for (const char of toSeed) {
        await saveCharacterRemote(created.code, char, created.gmToken);
      }
      const snap = await fetchSession(created.code, created.gmToken);
      applySnapshot(snap, created.gmToken);
      setOnboardingDone(true);
      setState((prev) => ({ ...prev, mode: 'gm' }));
      try {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}?session=${created.code}&gm=${encodeURIComponent(created.gmToken)}`
        );
      } catch (_) {
        // ignorieren
      }
    } catch (e) {
      setSessionError(`Session konnte nicht erstellt werden: ${e.message}`);
    } finally {
      setSessionBusy(false);
    }
  }

  async function handleJoinSession(code) {
    await joinSessionInternal(code, '');
    try {
      window.history.replaceState(null, '', `${window.location.pathname}?session=${code.toUpperCase()}`);
    } catch (_) {
      // ignorieren
    }
  }

  function handleLeaveSession() {
    Object.values(saveTimersRef.current).forEach((t) => clearTimeout(t));
    saveTimersRef.current = {};
    if (metaTimerRef.current) clearTimeout(metaTimerRef.current);

    setSession(null);
    setSessionError('');
    setConnectionStatus('offline');
    saveSessionAuth(null);
    setOnboardingDone(false);
    setState(loadAppState());
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch (_) {
      // ignorieren
    }
  }

  function handleStartLocal(mode) {
    setSessionError('');
    setState((prev) => ({ ...prev, mode }));
    setOnboardingDone(true);
  }

  async function handleOpenGmSession(code, gmToken) {
    await joinSessionInternal(code, gmToken);
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}?session=${code.toUpperCase()}&gm=${encodeURIComponent(gmToken)}`
      );
    } catch (_) {
      // ignorieren
    }
  }

  function queueCharacterSync(char) {
    if (!session) return;
    if (saveTimersRef.current[char.id]) {
      clearTimeout(saveTimersRef.current[char.id]);
    }
    saveTimersRef.current[char.id] = setTimeout(() => {
      saveCharacterRemote(session.code, char, session.gmToken).catch((e) => {
        setSessionError(`Speichern fehlgeschlagen: ${e.message}`);
      });
    }, 350);
  }

  function queueSessionMetaSync(patch) {
    if (!session || session.role !== 'gm') return;
    if (metaTimerRef.current) clearTimeout(metaTimerRef.current);
    metaTimerRef.current = setTimeout(() => {
      updateSessionRemote(session.code, session.gmToken, patch).catch((e) => {
        setSessionError(`Session-Update fehlgeschlagen: ${e.message}`);
      });
    }, 200);
  }

  const activeCharacter =
    state.characters.find((c) => c.id === state.activeCharacterId) ||
    state.characters[0] ||
    createEmptyCharacter(state.settings.defaultSkillPoints);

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

    if (session) {
      postRollRemote(session.code, record, session.gmToken).catch(() => {});
    }
  }

  function handleRerollWithGbp(prevRoll) {
    const char = state.characters.find((c) => c.id === prevRoll.characterId);
    if (!char || !prevRoll.catId) return;
    const stats = calculateCharacterStats(char);
    if (stats.categories[prevRoll.catId].gbpLeft <= 0) return;

    const nextUsed = (Number(char.gbpUsed?.[prevRoll.catId]) || 0) + 1;
    const updatedChar = {
      ...char,
      gbpUsed: { ...char.gbpUsed, [prevRoll.catId]: nextUsed },
      updatedAt: Date.now(),
    };
    updateCharacter(updatedChar);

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
    queueCharacterSync(updated);
  }

  function addCharacter(char) {
    setState((prev) => ({
      ...prev,
      characters: [...prev.characters, char],
      activeCharacterId: char.id,
    }));
    if (session) {
      saveCharacterRemote(session.code, char, session.gmToken).catch((e) => {
        setSessionError(`Charakter konnte nicht gespeichert werden: ${e.message}`);
      });
    }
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
    if (session) {
      deleteCharacterRemote(session.code, id, session.gmToken).catch(() => {});
    }
  }

  function updateSettings(settings) {
    setState((prev) => ({ ...prev, settings }));
    queueSessionMetaSync({ settings });
  }

  function updateCombat(combat) {
    setState((prev) => ({ ...prev, combat }));
    queueSessionMetaSync({ combat });
  }

  const canSwitchToGm = !session || session.role === 'gm';

  if (!onboardingDone && !session) {
    return (
      <div class="app-shell">
        <WelcomeScreen
          busy={sessionBusy}
          error={sessionError}
          onStartLocalPlayer={() => handleStartLocal('player')}
          onStartLocalGm={() => handleStartLocal('gm')}
          onJoinSession={handleJoinSession}
          onCreateSession={handleCreateSession}
          onOpenGmSession={handleOpenGmSession}
        />
        <footer class="app-footer no-print">
          <p>
            Regeltexte &amp; Beispiele aus dem{' '}
            <a href="https://howtobeahero.de" target="_blank" rel="noopener noreferrer">
              How-to-be-a-Hero-Wiki
            </a>{' '}
            unter <strong>CC BY-NC-SA 4.0</strong> (How to be a Hero e. V.).
          </p>
        </footer>
      </div>
    );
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
          {canSwitchToGm && (
            <button
              type="button"
              class={`mode-btn ${state.mode === 'gm' ? 'active' : ''}`}
              onClick={() => setState((prev) => ({ ...prev, mode: 'gm' }))}
            >
              Spielleiter
            </button>
          )}
          {!session && (
            <button
              type="button"
              class="mode-btn"
              title="Zurück zur Startauswahl"
              onClick={() => setOnboardingDone(false)}
            >
              Start
            </button>
          )}
        </nav>
      </header>

      <SessionBar
        session={session}
        connectionStatus={connectionStatus}
        onCreateSession={handleCreateSession}
        onJoinSession={handleJoinSession}
        onLeaveSession={handleLeaveSession}
        busy={sessionBusy}
        error={sessionError}
      />

      <main class="app-main">
        <DicePanel
          latestRoll={latestRoll}
          rollLog={state.rollLog}
          onRerollWithGbp={handleRerollWithGbp}
          onClear={() => setLatestRoll(null)}
        />

        {state.mode === 'player' || !canSwitchToGm ? (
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
            isOnlineSession={Boolean(session)}
            onUpdateSettings={updateSettings}
            onUpdateCharacter={updateCharacter}
            onAddCharacter={addCharacter}
            onOpenInPlayerMode={(id) =>
              setState((prev) => ({ ...prev, activeCharacterId: id, mode: 'player' }))
            }
            onUpdateCombat={updateCombat}
            onLogRoll={logRoll}
          />
        )}
      </main>

      <footer class="app-footer no-print">
        <p>
          {session ? (
            <>Verbunden mit Session <code>{session.code}</code> (SQLite-Datenbank &amp; Echtzeit-Sync). </>
          ) : (
            <>Lokal-Modus (<code>localStorage</code>) — oder oben eine Online-Session erstellen. </>
          )}
          Regeltexte &amp; Beispiele aus dem{' '}
          <a href="https://howtobeahero.de" target="_blank" rel="noopener noreferrer">
            How-to-be-a-Hero-Wiki
          </a>{' '}
          unter <strong>CC BY-NC-SA 4.0</strong> (How to be a Hero e. V.).
        </p>
      </footer>
    </div>
  );
}
