import { useState, useRef } from 'preact/hooks';
import { DICE_TYPES, WEAPON_TABLE, generateId } from '../data/rules.js';
import {
  calculateCharacterStats,
  getHpStatus,
  rollDamage,
  rollDie,
} from '../utils/calculations.js';
import { normalizeImportedCharacter } from '../utils/storage.js';

export function GmMode({
  characters,
  settings,
  combat,
  isOnlineSession,
  onUpdateSettings,
  onUpdateCharacter,
  onAddCharacter,
  onOpenInPlayerMode,
  onUpdateCombat,
  onLogRoll,
}) {
  const [npcName, setNpcName] = useState('Goblin');
  const [npcCount, setNpcCount] = useState(1);
  const [npcHandeln, setNpcHandeln] = useState(9);
  const [npcHp, setNpcHp] = useState(50);
  const [npcGroupIni, setNpcGroupIni] = useState(true);
  const [customDiceCount, setCustomDiceCount] = useState(3);
  const [customDiceBonus, setCustomDiceBonus] = useState(0);
  const [customIsCrit, setCustomIsCrit] = useState(false);
  const [secretRoll, setSecretRoll] = useState(false);
  const [hpInputs, setHpInputs] = useState({});
  const importRef = useRef(null);

  function handleImportPartyMember(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        onAddCharacter(normalizeImportedCharacter(parsed));
      } catch (e) {
        window.alert('Ungültige Charakter-JSON-Datei.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  function adjustCharacterHp(char, delta) {
    const nextHp = Math.max(0, Math.min(char.maxHp || 100, Number(char.hp) + delta));
    onUpdateCharacter({ ...char, hp: nextHp, updatedAt: Date.now() });
  }

  function addPartyToCombat() {
    const existingIds = new Set(combat.participants.map((p) => p.sourceCharId).filter(Boolean));
    const additions = characters
      .filter((c) => !existingIds.has(c.id))
      .map((c) => {
        const s = calculateCharacterStats(c);
        return {
          id: generateId(),
          sourceCharId: c.id,
          name: c.name || 'Unbenannter Held',
          type: 'pc',
          handeln: s.categories.handeln.aptitude,
          hp: Number(c.hp) || 0,
          maxHp: Number(c.maxHp) || 100,
          initiative: null,
          iniRoll: null,
          surprised: false,
        };
      });

    if (additions.length === 0) return;
    onUpdateCombat({
      ...combat,
      participants: [...combat.participants, ...additions],
    });
  }

  function addNpcToCombat(e) {
    e.preventDefault();
    const label = npcName.trim() || 'NSC';
    const count = Math.max(1, Math.min(12, Number(npcCount) || 1));
    const handeln = Number(npcHandeln) || 0;
    const hp = Math.max(1, Number(npcHp) || 50);
    const groupId = npcGroupIni && count > 1 ? generateId() : null;

    const additions = [];
    for (let i = 0; i < count; i++) {
      additions.push({
        id: generateId(),
        sourceCharId: null,
        groupId,
        name: count > 1 ? `${label} ${i + 1}` : label,
        type: 'npc',
        handeln,
        hp,
        maxHp: hp,
        initiative: null,
        iniRoll: null,
        surprised: false,
      });
    }
    onUpdateCombat({
      ...combat,
      participants: [...combat.participants, ...additions],
    });
  }

  function rollAllInitiatives() {
    const groupRolls = {};
    const updated = combat.participants.map((p) => {
      let die;
      if (p.groupId) {
        if (groupRolls[p.groupId] === undefined) {
          groupRolls[p.groupId] = rollDie(10);
        }
        die = groupRolls[p.groupId];
      } else {
        die = rollDie(10);
      }
      return {
        ...p,
        iniRoll: die,
        initiative: die + (Number(p.handeln) || 0),
      };
    });

    updated.sort((a, b) => (b.initiative || 0) - (a.initiative || 0));
    onUpdateCombat({
      round: 1,
      activeIndex: 0,
      participants: updated,
    });
    onLogRoll({
      kind: 'free',
      outcome: 'neutral',
      rollDisplay: `${updated.length}`,
      title: 'Initiative gewürfelt',
      subtitle: updated.map((p) => `${p.name}: ${p.initiative}`).join(', '),
    });
  }

  function nextTurn() {
    if (combat.participants.length === 0) return;
    let nextIdx = combat.activeIndex + 1;
    let nextRound = combat.round;
    if (nextIdx >= combat.participants.length) {
      nextIdx = 0;
      nextRound += 1;
    }
    onUpdateCombat({
      ...combat,
      round: nextRound,
      activeIndex: nextIdx,
    });
  }

  function resetCombat() {
    if (combat.participants.length === 0) return;
    if (window.confirm('Kampf-Tracker wirklich leeren?')) {
      onUpdateCombat({ round: 1, activeIndex: 0, participants: [] });
    }
  }

  function updateParticipant(id, patch) {
    onUpdateCombat({
      ...combat,
      participants: combat.participants.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  }

  function removeParticipant(id) {
    const nextList = combat.participants.filter((p) => p.id !== id);
    onUpdateCombat({
      ...combat,
      activeIndex: Math.min(combat.activeIndex, Math.max(0, nextList.length - 1)),
      participants: nextList,
    });
  }

  function applyParticipantHpDelta(p, rawDelta) {
    const delta = Number(rawDelta);
    if (!delta) return;
    const nextHp = Math.max(0, Math.min(p.maxHp, p.hp + delta));
    updateParticipant(p.id, { hp: nextHp });

    // Falls es ein Spielercharakter ist, HP auch direkt auf dem Bogen synchronisieren
    if (p.sourceCharId) {
      const char = characters.find((c) => c.id === p.sourceCharId);
      if (char) {
        onUpdateCharacter({ ...char, hp: nextHp, updatedAt: Date.now() });
      }
    }

    if (delta < -60) {
      onLogRoll({
        kind: 'free',
        outcome: 'crit_fail',
        rollDisplay: `${delta}`,
        title: `${p.name}: Schwer verwundet!`,
        subtitle: 'Mehr als 60 HP Schaden auf einen Schlag → Bewusstlos.',
      });
    }
    setHpInputs({ ...hpInputs, [p.id]: '' });
  }

  function handleQuickDie(sides) {
    const roll = rollDie(sides);
    onLogRoll({
      kind: 'free',
      isSecret: secretRoll,
      outcome: sides === 100 && roll === 1 ? 'crit_success' : sides === 100 && roll === 100 ? 'crit_fail' : 'neutral',
      rollDisplay: `${roll}`,
      title: `${secretRoll ? '[Verdeckt] ' : ''}Freier Wurf: 1W${sides}`,
      subtitle: 'Spielleiter-Würfel',
    });
  }

  function handleWeaponDamage(name, diceCount, bonus, isCrit) {
    const res = rollDamage(diceCount, bonus, isCrit);
    const bonusText = bonus ? ` + ${bonus}` : '';
    onLogRoll({
      kind: 'free',
      isSecret: secretRoll,
      outcome: isCrit ? 'crit_success' : 'neutral',
      rollDisplay: `${res.total}`,
      title: `${secretRoll ? '[Verdeckt] ' : ''}${name} (${diceCount}W10${bonusText}${isCrit ? ' ×2 Krit' : ''})`,
      subtitle: `Würfel: [${res.rolls.join(', ')}]${isCrit ? ` → ${res.baseTotal} × 2 = ${res.total}` : ''}`,
    });
  }

  return (
    <div class="gm-mode">
      {/* Gruppen-Dashboard */}
      <section class="card">
        <header class="section-header-row">
          <div>
            <h2>Gruppen-Übersicht ({characters.length})</h2>
            <p class="category-desc">Alle gespeicherten Spielercharaktere direkt vergleichen und steuern.</p>
          </div>
          <div class="toolbar-actions no-print">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => importRef.current?.click()}
            >
              Spieler importieren (.json)
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleImportPartyMember}
            />
            <button type="button" class="btn btn-primary btn-sm" onClick={addPartyToCombat}>
              Gruppe in Kampf laden
            </button>
          </div>
        </header>

        <div class="party-grid">
          {characters.map((c) => {
            const s = calculateCharacterStats(c);
            const hpPct = Math.max(0, Math.min(100, (c.hp / (c.maxHp || 100)) * 100));
            return (
              <article class="party-card" key={c.id}>
                <div class="party-card-top">
                  <div>
                    <h3>{c.name || 'Unbenannter Held'}</h3>
                    <span class="muted">{c.profession || 'Kein Beruf'}</span>
                  </div>
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    onClick={() => onOpenInPlayerMode(c.id)}
                  >
                    Öffnen
                  </button>
                </div>

                <div class="party-hp">
                  <div class="hp-bar-wrap">
                    <div
                      class={`hp-bar hp-bar-${s.hpStatus.severity}`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <div class="party-hp-row">
                    <span class={`status-${s.hpStatus.severity}`}>
                      <strong>{c.hp}/{c.maxHp || 100} HP</strong> · {s.hpStatus.label}
                    </span>
                    <div class="mini-btns">
                      <button type="button" onClick={() => adjustCharacterHp(c, -10)}>-10</button>
                      <button type="button" onClick={() => adjustCharacterHp(c, -5)}>-5</button>
                      <button type="button" onClick={() => adjustCharacterHp(c, 5)}>+5</button>
                    </div>
                  </div>
                </div>

                <div class="party-stats">
                  <div>
                    <span class="muted">HAN</span>
                    <strong>{s.categories.handeln.aptitude}</strong>
                    <small>GBP {s.categories.handeln.gbpLeft}/{s.categories.handeln.gbpMax}</small>
                  </div>
                  <div>
                    <span class="muted">WIS</span>
                    <strong>{s.categories.wissen.aptitude}</strong>
                    <small>GBP {s.categories.wissen.gbpLeft}/{s.categories.wissen.gbpMax}</small>
                  </div>
                  <div>
                    <span class="muted">SOZ</span>
                    <strong>{s.categories.soziales.aptitude}</strong>
                    <small>GBP {s.categories.soziales.gbpLeft}/{s.categories.soziales.gbpMax}</small>
                  </div>
                </div>

                {(c.disadvantages?.length > 0 || c.characteristics?.length > 0) && (
                  <div class="party-tags">
                    {(c.disadvantages || []).map((d) => (
                      <span class="tag tag-dis" key={d.id}>
                        {d.name} ({d.value})
                      </span>
                    ))}
                    {(c.characteristics || []).map((t) => (
                      <span class="tag tag-char" key={t.id}>
                        {t.name}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Kampf- & Initiative-Tracker */}
      <section class="card">
        <header class="section-header-row">
          <div>
            <h2>Kampf- & Initiative-Tracker — Runde {combat.round}</h2>
            <p class="category-desc">Initiative = 1W10 + Handeln. Überraschte Teilnehmer setzen Runde 1 aus.</p>
          </div>
          <div class="toolbar-actions no-print">
            <button type="button" class="btn btn-primary btn-sm" onClick={rollAllInitiatives}>
              Initiative würfeln
            </button>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              disabled={combat.participants.length === 0}
              onClick={nextTurn}
            >
              Nächster Zug →
            </button>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              disabled={combat.participants.length === 0}
              onClick={resetCombat}
            >
              Leeren
            </button>
          </div>
        </header>

        <form class="add-npc-form no-print" onSubmit={addNpcToCombat}>
          <input
            type="text"
            placeholder="NSC / Gegner"
            value={npcName}
            onInput={(e) => setNpcName(e.currentTarget.value)}
          />
          <label class="inline-field">
            <span>Anz.</span>
            <input
              type="number"
              class="small-num"
              min="1"
              max="12"
              value={npcCount}
              onInput={(e) => setNpcCount(e.currentTarget.value)}
            />
          </label>
          <label class="inline-field">
            <span>Handeln</span>
            <input
              type="number"
              class="small-num"
              min="0"
              max="100"
              value={npcHandeln}
              onInput={(e) => setNpcHandeln(e.currentTarget.value)}
            />
          </label>
          <label class="inline-field">
            <span>HP</span>
            <input
              type="number"
              class="small-num"
              min="1"
              max="1000"
              value={npcHp}
              onInput={(e) => setNpcHp(e.currentTarget.value)}
            />
          </label>
          <label class="inline-check">
            <input
              type="checkbox"
              checked={npcGroupIni}
              onChange={(e) => setNpcGroupIni(e.currentTarget.checked)}
            />
            <span>Gruppen-Ini</span>
          </label>
          <button type="submit" class="btn btn-secondary btn-sm">
            + NSC
          </button>
        </form>

        {combat.participants.length === 0 ? (
          <p class="empty-hint">
            Noch keine Kampfteilnehmer. Lade oben die Heldengruppe oder füge NSCs hinzu.
          </p>
        ) : (
          <div class="table-scroll">
            <table class="combat-table">
              <thead>
                <tr>
                  <th>Ini</th>
                  <th>Teilnehmer</th>
                  <th>HAN</th>
                  <th>HP / Status</th>
                  <th>Überrascht</th>
                  <th>Schaden / Heilung</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {combat.participants.map((p, idx) => {
                  const status = getHpStatus(p.hp, p.maxHp);
                  const isActive = idx === combat.activeIndex;
                  return (
                    <tr class={isActive ? 'active-turn' : ''} key={p.id}>
                      <td>
                        <strong>{p.initiative !== null ? p.initiative : '—'}</strong>
                        {p.iniRoll !== null && <small class="muted"> ({p.iniRoll}+{p.handeln})</small>}
                      </td>
                      <td>
                        <strong>{p.name}</strong>{' '}
                        <span class={`type-pill ${p.type === 'pc' ? 'pill-pc' : 'pill-npc'}`}>
                          {p.type === 'pc' ? 'SC' : 'NSC'}
                        </span>
                      </td>
                      <td>{p.handeln}</td>
                      <td>
                        <strong class={`status-${status.severity}`}>
                          {p.hp}/{p.maxHp}
                        </strong>
                        {status.code !== 'ok' && (
                          <span class="muted"> ({status.label})</span>
                        )}
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          checked={!!p.surprised}
                          aria-label="Überrascht"
                          onChange={(e) =>
                            updateParticipant(p.id, { surprised: e.currentTarget.checked })
                          }
                        />
                      </td>
                      <td>
                        <div class="mini-btns">
                          <button type="button" onClick={() => applyParticipantHpDelta(p, -10)}>-10</button>
                          <button type="button" onClick={() => applyParticipantHpDelta(p, -5)}>-5</button>
                          <input
                            type="number"
                            class="hp-delta-input"
                            placeholder="±"
                            value={hpInputs[p.id] || ''}
                            onInput={(e) =>
                              setHpInputs({ ...hpInputs, [p.id]: e.currentTarget.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                applyParticipantHpDelta(p, hpInputs[p.id]);
                              }
                            }}
                          />
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          class="btn-icon"
                          aria-label="Entfernen"
                          onClick={() => removeParticipant(p.id)}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Würfler & Einstellungen */}
      <section class="gm-two-col">
        <div class="card">
          <h3>Schnell-Würfler (Regelwerk S. 8)</h3>
          {isOnlineSession && (
            <label class="inline-check" style={{ marginTop: '0.35rem' }}>
              <input
                type="checkbox"
                checked={secretRoll}
                onChange={(e) => setSecretRoll(e.currentTarget.checked)}
              />
              <span>Verdeckt würfeln (nur Spielleiter sieht Ergebnis)</span>
            </label>
          )}
          <div class="dice-buttons">
            {DICE_TYPES.map((d) => (
              <button
                type="button"
                class="btn btn-secondary"
                key={d}
                onClick={() => handleQuickDie(d)}
              >
                1W{d}
              </button>
            ))}
          </div>
          <div class="custom-damage-row">
            <input
              type="number"
              class="small-num"
              min="1"
              max="20"
              value={customDiceCount}
              onInput={(e) => setCustomDiceCount(e.currentTarget.value)}
            />
            <span>W10 +</span>
            <input
              type="number"
              class="small-num"
              value={customDiceBonus}
              onInput={(e) => setCustomDiceBonus(e.currentTarget.value)}
            />
            <label class="inline-check">
              <input
                type="checkbox"
                checked={customIsCrit}
                onChange={(e) => setCustomIsCrit(e.currentTarget.checked)}
              />
              <span>Krit (×2)</span>
            </label>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              onClick={() =>
                handleWeaponDamage('Schaden', customDiceCount, customDiceBonus, customIsCrit)
              }
            >
              Würfeln
            </button>
          </div>
        </div>

        <div class="card">
          <h3>Kampagnen-Einstellungen</h3>
          <div class="settings-list">
            <label class="setting-row">
              <span>Standard-Fähigkeitspunkte für neue Charaktere</span>
              <input
                type="number"
                class="small-num"
                min="100"
                max="2000"
                step="10"
                value={settings.defaultSkillPoints}
                onInput={(e) =>
                  onUpdateSettings({
                    ...settings,
                    defaultSkillPoints: Number(e.currentTarget.value) || 400,
                  })
                }
              />
            </label>
            <label class="setting-row">
              <span>Optionales Modul: Nachteile & Charakteristika</span>
              <input
                type="checkbox"
                checked={settings.enableTraitsModule}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    enableTraitsModule: e.currentTarget.checked,
                  })
                }
              />
            </label>
          </div>
        </div>
      </section>

      {/* Waffen- & Schadens-Tabelle (S. 28–29) */}
      <section class="card">
        <h3>Waffenarten & Schaden (Richtwerte, S. 28–29)</h3>
        <div class="table-scroll">
          <table class="weapon-table">
            <thead>
              <tr>
                <th>Waffe</th>
                <th>Schaden</th>
                <th>Hinweis</th>
                <th class="no-print">Würfeln</th>
              </tr>
            </thead>
            <tbody>
              {WEAPON_TABLE.map((w) => (
                <tr key={w.name}>
                  <td>{w.name}</td>
                  <td>
                    <strong>
                      {w.diceCount}W10{w.bonus ? ` + ${w.bonus}` : ''}
                    </strong>
                  </td>
                  <td class="muted">{w.note}</td>
                  <td class="no-print">
                    <div class="mini-btns">
                      <button
                        type="button"
                        onClick={() => handleWeaponDamage(w.name, w.diceCount, w.bonus, false)}
                      >
                        Normal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWeaponDamage(w.name, w.diceCount, w.bonus, true)}
                      >
                        Krit ×2
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Regel-Cheatsheet */}
      <section class="card cheatsheet">
        <h3>Regel-Kurzreferenz</h3>
        <div class="cheatsheet-grid">
          <div>
            <strong>Charaktererstellung</strong>
            <ul>
              <li>400 Fähigkeitspunkte verteilen (Wert ≠ 0, Endwert ≤ 100).</li>
              <li>Begabung = Summe ÷ 10 (kaufmännisch ab 5 aufrunden).</li>
              <li>Geistesblitz (GBP) = Begabung ÷ 10 (kaufmännisch runden).</li>
              <li>Endwert = Punkte + Begabung (optional ohne Bonus).</li>
            </ul>
          </div>
          <div>
            <strong>Proben (W100)</strong>
            <ul>
              <li>Krit. Erfolg: erste 10% des Fähigkeitswerts (1 immer).</li>
              <li>Krit. Fehlschlag: letzte 10% der Unfähigkeit (100 immer).</li>
              <li>GBP erlaubt Nachwürfeln bei normalem Misserfolg.</li>
            </ul>
          </div>
          <div>
            <strong>Kampf & HP</strong>
            <ul>
              <li>Initiative: 1W10 + Handeln.</li>
              <li>1× pro Runde Parade (nicht bei Krit oder Schusswaffen).</li>
              <li>Krit. Treffer = doppelter Schaden (×2).</li>
              <li>&lt;10 HP bewusstlos · 0 HP tot · &gt;60 Einzelschaden bewusstlos.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
