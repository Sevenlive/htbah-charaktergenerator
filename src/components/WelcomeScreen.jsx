import { useState } from 'preact/hooks';

export function WelcomeScreen({
  busy,
  error,
  onStartLocalPlayer,
  onJoinSession,
  onCreateSession,
  onOpenGmSession,
  onStartLocalGm,
}) {
  const [role, setRole] = useState(null); // null | 'player' | 'gm'
  const [joinCode, setJoinCode] = useState('');
  const [sessionName, setSessionName] = useState('');
  const [gmCode, setGmCode] = useState('');
  const [gmToken, setGmToken] = useState('');

  return (
    <section class="welcome-wrap" aria-labelledby="welcome-title">
      <div class="card welcome-card">
        <div class="welcome-brand">
          <div class="brand-badge">HTBAH</div>
          <div>
            <h1 id="welcome-title">Willkommen bei How to be a Hero</h1>
            <p class="brand-sub">Charaktergenerator &amp; Tisch-Assistent</p>
          </div>
        </div>

        {error && <div class="session-error" role="alert">{error}</div>}

        {role === null && (
          <div class="welcome-step">
            <h2>Welche Rolle übernimmst du?</h2>
            <p class="category-desc">Wähle zuerst aus, ob du als Spieler oder als Gamemaster startest.</p>

            <div class="role-grid">
              <button
                type="button"
                class="role-choice"
                onClick={() => setRole('player')}
              >
                <strong>Spieler</strong>
                <span>Charakter erstellen, würfeln oder einer Runde per Code beitreten.</span>
              </button>

              <button
                type="button"
                class="role-choice role-choice-gm"
                onClick={() => setRole('gm')}
              >
                <strong>Gamemaster</strong>
                <span>Session erstellen, Spieler einladen, Gruppe &amp; Kampf leiten.</span>
              </button>
            </div>
          </div>
        )}

        {role === 'player' && (
          <div class="welcome-step">
            <button type="button" class="btn btn-ghost btn-sm welcome-back" onClick={() => setRole(null)}>
              ← Zurück zur Rollenauswahl
            </button>
            <h2>Als Spieler starten</h2>
            <p class="category-desc">Möchtest du einer bestehenden Session beitreten oder nur einen Charakter erstellen?</p>

            <div class="choice-grid">
              <form
                class="choice-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!joinCode.trim()) return;
                  onJoinSession(joinCode.trim());
                }}
              >
                <h3>Bestehender Session beitreten</h3>
                <p class="muted">Gib den Session-Code deines Gamemasters ein.</p>
                <div class="choice-form-row">
                  <input
                    type="text"
                    class="code-input"
                    placeholder="CODE"
                    maxlength="8"
                    value={joinCode}
                    onInput={(e) => setJoinCode(e.currentTarget.value.toUpperCase())}
                    required
                  />
                  <button type="submit" class="btn btn-primary" disabled={busy}>
                    Beitreten
                  </button>
                </div>
              </form>

              <div class="choice-box">
                <h3>Nur einen Charakter erstellen</h3>
                <p class="muted">Arbeite offline &amp; lokal im Browser (mit JSON-Export, Link-Teilen &amp; Druckansicht).</p>
                <button type="button" class="btn btn-secondary" onClick={onStartLocalPlayer}>
                  Charakter erstellen
                </button>
              </div>
            </div>
          </div>
        )}

        {role === 'gm' && (
          <div class="welcome-step">
            <button type="button" class="btn btn-ghost btn-sm welcome-back" onClick={() => setRole(null)}>
              ← Zurück zur Rollenauswahl
            </button>
            <h2>Als Gamemaster starten</h2>
            <p class="category-desc">Erstelle eine neue Online-Session mit Einladungslink oder öffne eine bestehende Runde.</p>

            <div class="choice-grid">
              <form
                class="choice-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  onCreateSession(sessionName.trim() || 'Neue HTBAH-Runde');
                }}
              >
                <h3>Neue Session erstellen</h3>
                <p class="muted">Legt die Runde in der Datenbank an und erzeugt deinen Spieler-Einladungslink.</p>
                <div class="choice-form-row">
                  <input
                    type="text"
                    placeholder="Name der Runde (optional)"
                    value={sessionName}
                    onInput={(e) => setSessionName(e.currentTarget.value)}
                  />
                  <button type="submit" class="btn btn-primary" disabled={busy}>
                    Erstellen
                  </button>
                </div>
              </form>

              <form
                class="choice-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!gmCode.trim() || !gmToken.trim()) return;
                  onOpenGmSession(gmCode.trim(), gmToken.trim());
                }}
              >
                <h3>Bestehende Session fortsetzen</h3>
                <p class="muted">Mit Session-Code und deinem privaten GM-Token.</p>
                <div class="choice-form-stack">
                  <div class="choice-form-row">
                    <input
                      type="text"
                      class="code-input"
                      placeholder="CODE"
                      maxlength="8"
                      value={gmCode}
                      onInput={(e) => setGmCode(e.currentTarget.value.toUpperCase())}
                      required
                    />
                    <input
                      type="text"
                      placeholder="GM-Token"
                      value={gmToken}
                      onInput={(e) => setGmToken(e.currentTarget.value)}
                      required
                    />
                  </div>
                  <button type="submit" class="btn btn-secondary" disabled={busy}>
                    Als GM öffnen
                  </button>
                </div>
              </form>
            </div>

            <div class="welcome-footer-link">
              <button type="button" class="btn btn-ghost btn-sm" onClick={onStartLocalGm}>
                Oder lokal ohne Session starten →
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
