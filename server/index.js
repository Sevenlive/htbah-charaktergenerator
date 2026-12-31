import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createDatabase } from './db.js';

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const DIST_DIR = path.resolve(process.cwd(), 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

export function createAppServer({ dbPath } = {}) {
  const store = createDatabase(dbPath);
  /** @type {Map<string, Set<{ res: http.ServerResponse, isGm: boolean }>>} */
  const sseClients = new Map();

  function addSseClient(code, client) {
    const key = code.toUpperCase();
    if (!sseClients.has(key)) sseClients.set(key, new Set());
    sseClients.get(key).add(client);
  }

  function removeSseClient(code, client) {
    const key = code.toUpperCase();
    const set = sseClients.get(key);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) sseClients.delete(key);
  }

  function broadcast(code, eventType, payload, { gmOnly = false } = {}) {
    const key = code.toUpperCase();
    const set = sseClients.get(key);
    if (!set) return;
    const message = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of set) {
      if (gmOnly && !client.isGm) continue;
      try {
        client.res.write(message);
      } catch (e) {
        set.delete(client);
      }
    }
  }

  function sendJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let raw = '';
      let size = 0;
      const MAX_BYTES = 1024 * 1024 * 2; // 2 MB Limit (inkl. komprimiertem Portrait)
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          reject(new Error('PAYLOAD_TOO_LARGE'));
          req.destroy();
          return;
        }
        raw += chunk;
      });
      req.on('end', () => {
        if (!raw) return resolve({});
        try {
          resolve(JSON.parse(raw));
        } catch (e) {
          reject(new Error('INVALID_JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  function getGmTokenFromReq(req, url) {
    return (
      req.headers['x-gm-token'] ||
      url.searchParams.get('gm') ||
      url.searchParams.get('gmToken') ||
      ''
    );
  }

  function serveStaticFile(req, res, url) {
    if (!fs.existsSync(DIST_DIR)) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('HTBAH API läuft. Bitte zuerst "npm run build" ausführen.');
      return;
    }

    let reqPath = decodeURIComponent(url.pathname);
    if (reqPath === '/') reqPath = '/index.html';
    const filePath = path.resolve(DIST_DIR, '.' + reqPath);

    // Path-Traversal-Schutz
    if (!filePath.startsWith(DIST_DIR)) {
      sendJson(res, 403, { error: 'Forbidden' });
      return;
    }

    const finalPath = fs.existsSync(filePath) && fs.statSync(filePath).isFile()
      ? filePath
      : path.join(DIST_DIR, 'index.html');

    const ext = path.extname(finalPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    });
    fs.createReadStream(finalPath).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    // CORS für flexible lokale Nutzung
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-GM-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      // Health Check
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, time: Date.now() });
        return;
      }

      // Neue Session erstellen (Spielleiter)
      if (method === 'POST' && pathname === '/api/sessions') {
        const body = await readJsonBody(req);
        const session = store.createSession({
          name: body.name || 'Neue HTBAH-Runde',
          settings: body.settings,
        });
        sendJson(res, 201, {
          code: session.code,
          name: session.name,
          gmToken: session.gmToken,
          role: 'gm',
          settings: session.settings,
          combat: session.combat,
          characters: [],
          rolls: [],
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
        });
        return;
      }

      // Session-Routen: /api/sessions/:code/...
      const sessionMatch = pathname.match(/^\/api\/sessions\/([A-Za-z0-9]{4,12})(\/.*)?$/);
      if (sessionMatch) {
        const code = sessionMatch[1].toUpperCase();
        const sub = sessionMatch[2] || '';
        const gmToken = String(getGmTokenFromReq(req, url));
        const isGm = store.isValidGmToken(code, gmToken);

        // Prüfen, ob Session existiert
        if (!store.getSessionRow(code)) {
          sendJson(res, 404, { error: 'Session nicht gefunden.' });
          return;
        }

        // GET /api/sessions/:code -> Snapshot
        if (method === 'GET' && (sub === '' || sub === '/')) {
          const snapshot = store.getSessionSnapshot(code, { isGm });
          sendJson(res, 200, snapshot);
          return;
        }

        // GET /api/sessions/:code/events -> SSE Echtzeit-Stream
        if (method === 'GET' && sub === '/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
          res.write(`event: connected\ndata: ${JSON.stringify({ code, role: isGm ? 'gm' : 'player' })}\n\n`);

          const client = { res, isGm };
          addSseClient(code, client);

          // Keep-Alive Ping alle 25 Sekunden
          const ping = setInterval(() => {
            try {
              res.write(': ping\n\n');
            } catch (e) {
              clearInterval(ping);
            }
          }, 25000);

          req.on('close', () => {
            clearInterval(ping);
            removeSseClient(code, client);
          });
          return;
        }

        // PUT /api/sessions/:code -> Name/Settings/Combat aktualisieren (nur Spielleiter)
        if (method === 'PUT' && (sub === '' || sub === '/')) {
          if (!isGm) {
            sendJson(res, 403, { error: 'Nur der Spielleiter darf Session-Einstellungen oder Kampf ändern.' });
            return;
          }
          const body = await readJsonBody(req);
          const updated = store.updateSessionMeta(code, {
            name: body.name,
            settings: body.settings,
            combat: body.combat,
          });
          broadcast(code, 'session_updated', updated);
          sendJson(res, 200, updated);
          return;
        }

        // PUT /api/sessions/:code/characters/:id -> Charakter anlegen/speichern
        const charMatch = sub.match(/^\/characters\/([A-Za-z0-9_-]{1,80})$/);
        if (charMatch && method === 'PUT') {
          const charId = charMatch[1];
          const body = await readJsonBody(req);
          const saved = store.upsertCharacter(code, { ...body, id: charId });
          broadcast(code, 'character_updated', saved);
          sendJson(res, 200, saved);
          return;
        }

        // DELETE /api/sessions/:code/characters/:id -> Charakter löschen
        if (charMatch && method === 'DELETE') {
          const charId = charMatch[1];
          const deleted = store.deleteCharacter(code, charId);
          if (!deleted) {
            sendJson(res, 404, { error: 'Charakter nicht gefunden.' });
            return;
          }
          broadcast(code, 'character_deleted', { id: charId });
          sendJson(res, 200, { ok: true, id: charId });
          return;
        }

        // POST /api/sessions/:code/rolls -> Wurf protokollieren & live senden
        if (method === 'POST' && sub === '/rolls') {
          const body = await readJsonBody(req);
          const isSecret = Boolean(body.isSecret) && isGm;
          const saved = store.addRoll(code, body, isSecret);
          broadcast(code, 'roll_added', saved, { gmOnly: isSecret });
          sendJson(res, 201, saved);
          return;
        }
      }

      // Unbekannte API-Route
      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'API-Endpunkt nicht gefunden.' });
        return;
      }

      // Statische Dateien aus dist/ ausliefern
      serveStaticFile(req, res, url);
    } catch (err) {
      if (err && err.message === 'PAYLOAD_TOO_LARGE') {
        sendJson(res, 413, { error: 'Datenmenge zu groß (max. 2 MB).' });
        return;
      }
      if (err && err.message === 'INVALID_JSON') {
        sendJson(res, 400, { error: 'Ungültiges JSON.' });
        return;
      }
      console.error(err);
      sendJson(res, 500, { error: 'Interner Serverfehler.' });
    }
  });

  server.on('close', () => {
    store.close();
  });

  return { server, store };
}

// Direkt starten, wenn als Entry-Script aufgerufen
if (import.meta.url === `file://${process.argv[1]}`) {
  const { server } = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`HTBAH-Server läuft auf http://localhost:${PORT} (Datenbank: data/htbah.db)`);
  });
}
