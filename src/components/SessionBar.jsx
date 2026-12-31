import { useState } from 'preact/hooks';
import { buildInviteUrl } from '../utils/api.js';

export function SessionBar({
  session,
  connectionStatus,
  onCreateSession,
  onJoinSession,
  onLeaveSession,
  busy,
  error,
}) {
  const [newSessionName, setNewSessionName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');

  function copyLink(url, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => {
          setCopiedMsg(`${label} kopiert!`);
          setTimeout(() => setCopiedMsg(''), 3000);
        },
        () => window.prompt(`${label} kopieren:`, url)
      );
    } else {
      window.prompt(`${label} kopieren:`, url);
    }
  }

  if (session) {
    const inviteUrl = buildInviteUrl(session.code);
    const gmUrl = session.gmToken ? buildInviteUrl(session.code, session.gmToken) : '';
    const statusLabel =
      connectionStatus === 'live'
        ? 'Live'
        : connectionStatus === 'polling'
          ? 'Sync (Polling)'
          : 'Verbindet…';

    return (
      <section class="session-bar session-connected no-print">
        <div class="session-info">
          <span class={`conn-dot conn-${connectionStatus}`} aria-hidden="true" />
          <div>
            <strong>
              {session.name} <span class="session-code">{session.code}</span>
            </strong>
            <span class="session-meta">
              {session.role === 'gm' ? 'Spielleiter' : 'Spieler'} · {statusLabel}
            </span>
          </div>
        </div>

        <div class="session-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            onClick={() => copyLink(inviteUrl, 'Spieler-Einladungslink')}
          >
            Spieler-Link kopieren
          </button>
          {session.role === 'gm' && gmUrl && (
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              title="Nur für dich! Öffnet diese Session wieder als Spielleiter."
              onClick={() => copyLink(gmUrl, 'Spielleiter-Link')}
            >
              GM-Link kopieren
            </button>
          )}
          <button type="button" class="btn btn-ghost btn-sm" onClick={onLeaveSession}>
            Verlassen
          </button>
        </div>

        {copiedMsg && <div class="session-toast">{copiedMsg}</div>}
        {error && <div class="session-error">{error}</div>}
      </section>
    );
  }

  return (
    <section class="session-bar no-print">
      <div class="session-forms">
        <form
          class="session-inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            onCreateSession(newSessionName.trim() || 'Neue HTBAH-Runde');
            setNewSessionName('');
          }}
        >
          <input
            type="text"
            placeholder="Name der Runde (optional)"
            value={newSessionName}
            onInput={(e) => setNewSessionName(e.currentTarget.value)}
          />
          <button type="submit" class="btn btn-primary btn-sm" disabled={busy}>
            Session erstellen (Spielleiter)
          </button>
        </form>

        <form
          class="session-inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!joinCode.trim()) return;
            onJoinSession(joinCode.trim());
            setJoinCode('');
          }}
        >
          <input
            type="text"
            class="code-input"
            placeholder="Code"
            maxlength="8"
            value={joinCode}
            onInput={(e) => setJoinCode(e.currentTarget.value.toUpperCase())}
          />
          <button type="submit" class="btn btn-secondary btn-sm" disabled={busy}>
            Beitreten
          </button>
        </form>
      </div>
      {error && <div class="session-error">{error}</div>}
    </section>
  );
}
