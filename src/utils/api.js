const SESSION_STORAGE_KEY = 'htbah_active_session_v1';

export function loadSavedSessionAuth() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.code) return null;
    return {
      code: String(parsed.code).toUpperCase(),
      gmToken: parsed.gmToken || '',
    };
  } catch (e) {
    return null;
  }
}

export function saveSessionAuth(auth) {
  try {
    if (!auth || !auth.code) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ code: String(auth.code).toUpperCase(), gmToken: auth.gmToken || '' })
    );
  } catch (e) {
    // ignorieren
  }
}

export function readSessionFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('session');
    if (!code) return null;
    return {
      code: code.toUpperCase().replace(/[^A-Z0-9]/g, ''),
      gmToken: params.get('gm') || '',
    };
  } catch (e) {
    return null;
  }
}

export function buildInviteUrl(code, gmToken = '') {
  const base = window.location.origin + window.location.pathname;
  const params = new URLSearchParams();
  params.set('session', String(code).toUpperCase());
  if (gmToken) params.set('gm', gmToken);
  return `${base}?${params.toString()}`;
}

async function apiRequest(path, { method = 'GET', body, gmToken } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (gmToken) headers['X-GM-Token'] = gmToken;

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

export function createSession(name, settings) {
  return apiRequest('/api/sessions', {
    method: 'POST',
    body: { name, settings },
  });
}

export function fetchSession(code, gmToken) {
  return apiRequest(`/api/sessions/${encodeURIComponent(code)}`, { gmToken });
}

export function updateSessionRemote(code, gmToken, patch) {
  return apiRequest(`/api/sessions/${encodeURIComponent(code)}`, {
    method: 'PUT',
    body: patch,
    gmToken,
  });
}

export function saveCharacterRemote(code, character, gmToken) {
  return apiRequest(
    `/api/sessions/${encodeURIComponent(code)}/characters/${encodeURIComponent(character.id)}`,
    {
      method: 'PUT',
      body: character,
      gmToken,
    }
  );
}

export function deleteCharacterRemote(code, characterId, gmToken) {
  return apiRequest(
    `/api/sessions/${encodeURIComponent(code)}/characters/${encodeURIComponent(characterId)}`,
    {
      method: 'DELETE',
      gmToken,
    }
  );
}

export function postRollRemote(code, roll, gmToken) {
  return apiRequest(`/api/sessions/${encodeURIComponent(code)}/rolls`, {
    method: 'POST',
    body: roll,
    gmToken,
  });
}

/**
 * Abonniert Echtzeit-Events per SSE; fällt auf Polling zurück, falls der Browser
 * kein EventSource unterstützt (z. B. sehr alte Geräte).
 */
export function subscribeSessionEvents(code, gmToken, handlers) {
  const query = gmToken ? `?gm=${encodeURIComponent(gmToken)}` : '';
  const url = `/api/sessions/${encodeURIComponent(code)}/events${query}`;

  if (typeof window !== 'undefined' && typeof window.EventSource === 'function') {
    const es = new window.EventSource(url);
    es.addEventListener('connected', (e) => {
      try {
        handlers.onStatus?.('live', JSON.parse(e.data));
      } catch (_) {
        handlers.onStatus?.('live');
      }
    });
    es.addEventListener('session_updated', (e) => {
      handlers.onSessionUpdated?.(JSON.parse(e.data));
    });
    es.addEventListener('character_updated', (e) => {
      handlers.onCharacterUpdated?.(JSON.parse(e.data));
    });
    es.addEventListener('character_deleted', (e) => {
      handlers.onCharacterDeleted?.(JSON.parse(e.data));
    });
    es.addEventListener('roll_added', (e) => {
      handlers.onRollAdded?.(JSON.parse(e.data));
    });
    es.onerror = () => {
      handlers.onStatus?.('reconnecting');
    };
    return () => {
      es.close();
    };
  }

  // Fallback-Polling alle 5 Sekunden für sehr alte Browser
  handlers.onStatus?.('polling');
  const timer = window.setInterval(async () => {
    try {
      const snap = await fetchSession(code, gmToken);
      handlers.onFullSync?.(snap);
    } catch (_) {
      handlers.onStatus?.('reconnecting');
    }
  }, 5000);
  return () => window.clearInterval(timer);
}
