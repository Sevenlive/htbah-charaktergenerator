import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/db.js';
import { createHowkyExample } from '../src/data/rules.js';

test('SQLite Session erstellen, Rollen prüfen, Charakter & Würfe speichern', () => {
  const store = createDatabase(':memory:');
  try {
    const session = store.createSession({ name: 'Test-Runde' });
    assert.equal(session.code.length, 6);
    assert.ok(session.gmToken.length > 10);

    // GM-Token Validierung
    assert.equal(store.isValidGmToken(session.code, session.gmToken), true);
    assert.equal(store.isValidGmToken(session.code, 'falsches-token'), false);

    // Charakter speichern
    const howky = createHowkyExample();
    store.upsertCharacter(session.code, howky);

    // Öffentlicher vs. verdeckter Wurf
    store.addRoll(session.code, { id: 'r1', title: 'Offen', rollDisplay: '42' }, false);
    store.addRoll(session.code, { id: 'r2', title: 'Verdeckt', rollDisplay: '13' }, true);

    const gmSnap = store.getSessionSnapshot(session.code, { isGm: true });
    assert.equal(gmSnap.role, 'gm');
    assert.equal(gmSnap.characters.length, 1);
    assert.equal(gmSnap.rolls.length, 2);

    const playerSnap = store.getSessionSnapshot(session.code, { isGm: false });
    assert.equal(playerSnap.role, 'player');
    assert.equal(playerSnap.characters.length, 1);
    assert.equal(playerSnap.rolls.length, 1);
    assert.equal(playerSnap.rolls[0].id, 'r1');

    // Charakter löschen
    assert.equal(store.deleteCharacter(session.code, howky.id), true);
    assert.equal(store.getSessionSnapshot(session.code, { isGm: true }).characters.length, 0);
  } finally {
    store.close();
  }
});
