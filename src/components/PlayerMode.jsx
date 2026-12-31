import { useState, useRef } from 'preact/hooks';
import {
  CATEGORIES,
  CHARACTERISTICS_PRESETS,
  createEmptyCharacter,
  createHowkyExample,
  generateId,
} from '../data/rules.js';
import {
  calculateCharacterStats,
  evaluateCheck,
  evaluateDisadvantageCheck,
  getCheckThresholds,
  rollDie,
} from '../utils/calculations.js';
import {
  encodeShareUrl,
  exportCharacterAsJson,
  normalizeImportedCharacter,
  resizeImageToDataUrl,
} from '../utils/storage.js';
import { CheckThresholdHint } from './DicePanel.jsx';

export function PlayerMode({
  characters,
  activeCharacter,
  settings,
  onSelectCharacter,
  onAddCharacter,
  onUpdateCharacter,
  onDeleteCharacter,
  onLogRoll,
}) {
  const [newSkillNames, setNewSkillNames] = useState({ handeln: '', wissen: '', soziales: '' });
  const [newSkillPoints, setNewSkillPoints] = useState({ handeln: 30, wissen: 30, soziales: 30 });
  const [newDisName, setNewDisName] = useState('');
  const [newDisVal, setNewDisVal] = useState(-20);
  const [newDisBonus, setNewDisBonus] = useState(0);
  const [newDisNote, setNewDisNote] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('');
  const [customTraitName, setCustomTraitName] = useState('');
  const [customTraitDesc, setCustomTraitDesc] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [damageInput, setDamageInput] = useState('');
  const fileInputRef = useRef(null);
  const portraitInputRef = useRef(null);

  const stats = calculateCharacterStats(activeCharacter);

  function showStatus(msg) {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 4000);
  }

  function updateField(field, value) {
    onUpdateCharacter({
      ...activeCharacter,
      [field]: value,
      updatedAt: Date.now(),
    });
  }

  function addSkill(catId, nameOverride) {
    const rawName = (nameOverride !== undefined ? nameOverride : newSkillNames[catId]).trim();
    if (!rawName) return;
    const pts = Math.max(1, Math.min(100, Number(newSkillPoints[catId]) || 10));
    const current = activeCharacter.skills[catId] || [];
    updateField('skills', {
      ...activeCharacter.skills,
      [catId]: [
        ...current,
        { id: generateId(), name: rawName, points: pts, ignoreBonus: false },
      ],
    });
    if (nameOverride === undefined) {
      setNewSkillNames({ ...newSkillNames, [catId]: '' });
    }
  }

  function updateSkill(catId, skillId, patch) {
    const current = activeCharacter.skills[catId] || [];
    updateField('skills', {
      ...activeCharacter.skills,
      [catId]: current.map((s) => (s.id === skillId ? { ...s, ...patch } : s)),
    });
  }

  function removeSkill(catId, skillId) {
    const current = activeCharacter.skills[catId] || [];
    updateField('skills', {
      ...activeCharacter.skills,
      [catId]: current.filter((s) => s.id !== skillId),
    });
  }

  function adjustGbpUsed(catId, delta) {
    const max = stats.categories[catId].gbpMax;
    const current = Number(activeCharacter.gbpUsed?.[catId]) || 0;
    const next = Math.max(0, Math.min(max, current + delta));
    updateField('gbpUsed', {
      ...activeCharacter.gbpUsed,
      [catId]: next,
    });
  }

  function resetAllGbp() {
    updateField('gbpUsed', { handeln: 0, wissen: 0, soziales: 0 });
    showStatus('Alle Geistesblitzpunkte regeneriert.');
  }

  function rollSkillCheck(catId, label, targetValue, isAptitude = false) {
    const roll = rollDie(100);
    const result = evaluateCheck(roll, targetValue);
    const gbpLeft = stats.categories[catId].gbpLeft;
    onLogRoll({
      kind: 'check',
      catId,
      characterId: activeCharacter.id,
      target: targetValue,
      outcome: result.outcome,
      canUseGbp: !isAptitude ? gbpLeft > 0 : gbpLeft > 0,
      rollDisplay: `${roll}`,
      title: `${label} (${targetValue}%)`,
      subtitle: `${result.label} · K+ 1–${result.critSuccessMax}, K− ${result.critFailMin}–100`,
    });
  }

  function rollDisadvantage(dis) {
    const roll = rollDie(100);
    const result = evaluateDisadvantageCheck(roll, dis.value);
    onLogRoll({
      kind: 'disadvantage',
      outcome: result.triggered ? 'crit_fail' : 'success',
      triggered: result.triggered,
      rollDisplay: `${roll}`,
      title: `Nachteil: ${dis.name} (${dis.value})`,
      subtitle: `${result.label} (Ausgelöst bei < ${result.target})`,
    });
  }

  function addDisadvantage() {
    if (!newDisName.trim()) return;
    const val = -Math.abs(Number(newDisVal) || 20);
    const bonus = Math.max(0, Number(newDisBonus) || 0);
    updateField('disadvantages', [
      ...(activeCharacter.disadvantages || []),
      {
        id: generateId(),
        name: newDisName.trim(),
        value: val,
        compensationPoints: bonus,
        note: newDisNote.trim(),
      },
    ]);
    setNewDisName('');
    setNewDisVal(-20);
    setNewDisBonus(0);
    setNewDisNote('');
  }

  function removeDisadvantage(id) {
    updateField(
      'disadvantages',
      (activeCharacter.disadvantages || []).filter((d) => d.id !== id)
    );
  }

  function addPresetCharacteristic() {
    if (!selectedPreset) return;
    const preset = CHARACTERISTICS_PRESETS.find((c) => c.name === selectedPreset);
    if (!preset) return;
    updateField('characteristics', [
      ...(activeCharacter.characteristics || []),
      { ...preset, id: generateId() },
    ]);
    setSelectedPreset('');
  }

  function addCustomCharacteristic() {
    if (!customTraitName.trim()) return;
    updateField('characteristics', [
      ...(activeCharacter.characteristics || []),
      {
        id: generateId(),
        name: customTraitName.trim(),
        description: customTraitDesc.trim(),
      },
    ]);
    setCustomTraitName('');
    setCustomTraitDesc('');
  }

  function removeCharacteristic(id) {
    updateField(
      'characteristics',
      (activeCharacter.characteristics || []).filter((c) => c.id !== id)
    );
  }

  function applyHpChange(amount) {
    const val = Number(amount);
    if (!val) return;
    const nextHp = Math.max(0, Math.min(activeCharacter.maxHp || 100, Number(activeCharacter.hp) + val));
    updateField('hp', nextHp);
    if (val < -60) {
      showStatus('Schwer verwundet! (> 60 Schaden auf einen Schlag → Bewusstlos)');
    } else if (nextHp === 0) {
      showStatus('Charakter ist gestorben (0 HP).');
    } else if (nextHp < 10) {
      showStatus('Charakter ist bewusstlos (< 10 HP).');
    }
    setDamageInput('');
  }

  function handleImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const normalized = normalizeImportedCharacter(parsed);
        onAddCharacter(normalized);
        showStatus(`„${normalized.name || 'Charakter'}“ wurde importiert.`);
      } catch (e) {
        showStatus('Fehler beim Import: Ungültige JSON-Datei.');
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  async function handlePortraitUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 220);
      updateField('portrait', dataUrl);
      showStatus('Portrait gespeichert (verkleinert für schnelle Darstellung).');
    } catch (e) {
      showStatus('Portrait konnte nicht geladen werden.');
    }
    event.target.value = '';
  }

  function handleCopyShareLink() {
    try {
      const url = encodeShareUrl(activeCharacter);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(
          () => showStatus('Teilen-Link in die Zwischenablage kopiert!'),
          () => window.prompt('Teilen-Link kopieren:', url)
        );
      } else {
        window.prompt('Teilen-Link kopieren:', url);
      }
    } catch (e) {
      showStatus('Teilen-Link konnte nicht erzeugt werden.');
    }
  }

  function handleDeleteCurrent() {
    if (characters.length <= 1) {
      showStatus('Mindestens ein Charakter muss erhalten bleiben.');
      return;
    }
    const label = activeCharacter.name || 'diesen Charakter';
    if (window.confirm(`Möchtest du ${label} wirklich löschen?`)) {
      onDeleteCharacter(activeCharacter.id);
    }
  }

  return (
    <div class="player-mode">
      {/* Charakter-Auswahl & Aktionen */}
      <section class="toolbar card no-print">
        <div class="toolbar-row">
          <div class="char-selector">
            <label for="char-select" class="sr-only">Aktiver Charakter</label>
            <select
              id="char-select"
              value={activeCharacter.id}
              onChange={(e) => onSelectCharacter(e.currentTarget.value)}
            >
              {characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name || 'Unbenannter Held'}
                </option>
              ))}
            </select>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              onClick={() => onAddCharacter(createEmptyCharacter(settings.defaultSkillPoints))}
            >
              + Neu
            </button>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => {
                const ex = createHowkyExample();
                ex.id = generateId();
                onAddCharacter(ex);
                showStatus('Beispielcharakter „Howky“ geladen (S. 22–24).');
              }}
            >
              Beispiel: Howky
            </button>
          </div>

          <div class="toolbar-actions">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => exportCharacterAsJson(activeCharacter)}
            >
              JSON Export
            </button>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              JSON Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={handleImportFile}
            />
            <button type="button" class="btn btn-secondary btn-sm" onClick={handleCopyShareLink}>
              Link teilen
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onClick={() => window.print()}>
              Drucken / PDF
            </button>
            <button type="button" class="btn btn-danger btn-sm" onClick={handleDeleteCurrent}>
              Löschen
            </button>
          </div>
        </div>
        {statusMessage && <div class="status-toast">{statusMessage}</div>}
      </section>

      {/* Punkte-Übersicht */}
      <section class="points-summary card">
        <div class="summary-item">
          <span class="summary-label">Punkte gesamt</span>
          <strong class="summary-value">
            {stats.totalAvailablePoints}
            {stats.bonusPoints > 0 && (
              <small class="bonus-tag"> (+{stats.bonusPoints} Ausgleich)</small>
            )}
          </strong>
        </div>
        <div class="summary-item">
          <span class="summary-label">Ausgegeben</span>
          <strong class="summary-value">{stats.totalSpent}</strong>
        </div>
        <div class="summary-item">
          <span class="summary-label">Übrig</span>
          <strong
            class={`summary-value ${
              stats.remainingPoints < 0
                ? 'text-danger'
                : stats.remainingPoints === 0
                  ? 'text-ok'
                  : ''
            }`}
          >
            {stats.remainingPoints}
          </strong>
        </div>
        <div class="summary-item hp-quick">
          <span class="summary-label">Lebenspunkte ({stats.hpStatus.label})</span>
          <div class="hp-controls">
            <strong class={`summary-value status-${stats.hpStatus.severity}`}>
              {activeCharacter.hp} / {activeCharacter.maxHp || 100}
            </strong>
            <div class="hp-buttons no-print">
              <button type="button" class="btn btn-sm btn-secondary" onClick={() => applyHpChange(-10)}>-10</button>
              <button type="button" class="btn btn-sm btn-secondary" onClick={() => applyHpChange(-5)}>-5</button>
              <button type="button" class="btn btn-sm btn-secondary" onClick={() => applyHpChange(10)}>+10</button>
              <input
                type="number"
                class="hp-delta-input"
                placeholder="±"
                value={damageInput}
                onInput={(e) => setDamageInput(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applyHpChange(damageInput);
                }}
                aria-label="HP-Änderung"
              />
            </div>
          </div>
        </div>
      </section>

      {stats.warnings.length > 0 && (
        <section class="warnings-box no-print" role="alert">
          <strong>Hinweise zur Charakterprüfung:</strong>
          <ul>
            {stats.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Stammdaten + Portrait (entspricht Standardbogen S. 31) */}
      <section class="card sheet-header">
        <div class="sheet-fields">
          <div class="field field-wide">
            <label for="f-name">Name</label>
            <input
              id="f-name"
              type="text"
              placeholder="Name des Charakters"
              value={activeCharacter.name}
              onInput={(e) => updateField('name', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-gender">Geschlecht</label>
            <input
              id="f-gender"
              type="text"
              value={activeCharacter.gender}
              onInput={(e) => updateField('gender', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-age">Alter</label>
            <input
              id="f-age"
              type="text"
              value={activeCharacter.age}
              onInput={(e) => updateField('age', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-stature">Statur</label>
            <input
              id="f-stature"
              type="text"
              value={activeCharacter.stature}
              onInput={(e) => updateField('stature', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-religion">Religion</label>
            <input
              id="f-religion"
              type="text"
              value={activeCharacter.religion}
              onInput={(e) => updateField('religion', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-profession">Beruf</label>
            <input
              id="f-profession"
              type="text"
              value={activeCharacter.profession}
              onInput={(e) => updateField('profession', e.currentTarget.value)}
            />
          </div>
          <div class="field">
            <label for="f-marital">Familienstand</label>
            <input
              id="f-marital"
              type="text"
              value={activeCharacter.maritalStatus}
              onInput={(e) => updateField('maritalStatus', e.currentTarget.value)}
            />
          </div>
          <div class="field no-print">
            <label for="f-basepts">Startpunkte</label>
            <input
              id="f-basepts"
              type="number"
              min="100"
              max="2000"
              step="10"
              value={activeCharacter.baseSkillPoints}
              onInput={(e) => updateField('baseSkillPoints', Number(e.currentTarget.value) || 400)}
            />
          </div>
        </div>

        <div class="portrait-box">
          {activeCharacter.portrait ? (
            <img src={activeCharacter.portrait} alt={`Portrait von ${activeCharacter.name || 'Held'}`} />
          ) : (
            <div class="portrait-placeholder">Portrait</div>
          )}
          <div class="portrait-actions no-print">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => portraitInputRef.current?.click()}
            >
              Bild wählen
            </button>
            {activeCharacter.portrait && (
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                onClick={() => updateField('portrait', '')}
              >
                Entfernen
              </button>
            )}
            <input
              ref={portraitInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handlePortraitUpload}
            />
          </div>
        </div>
      </section>

      {/* Drei Begabungen: Handeln, Wissen, Soziales */}
      <div class="gbp-bar no-print">
        <span class="muted">
          Tipp: Klicke auf einen Begabungs- oder Fähigkeitswert, um direkt eine W100-Probe zu würfeln.
        </span>
        <button type="button" class="btn btn-secondary btn-sm" onClick={resetAllGbp}>
          Alle GBP regenerieren
        </button>
      </div>

      <section class="categories-grid">
        {CATEGORIES.map((cat) => {
          const catStats = stats.categories[cat.id];
          return (
            <div class="card category-card" key={cat.id}>
              <header class="category-header">
                <div>
                  <h2>{cat.label}</h2>
                  <p class="category-desc">{cat.description}</p>
                </div>
                <div class="aptitude-metrics">
                  <button
                    type="button"
                    class="aptitude-badge"
                    title={`Begabungsprobe auf ${cat.label} (${catStats.aptitude}%)`}
                    onClick={() => rollSkillCheck(cat.id, cat.label, catStats.aptitude, true)}
                  >
                    <span class="badge-label">Wert</span>
                    <strong>{catStats.aptitude}</strong>
                  </button>
                  <div class="gbp-badge">
                    <span class="badge-label">GBP</span>
                    <div class="gbp-counter">
                      <strong>
                        {catStats.gbpLeft}/{catStats.gbpMax}
                      </strong>
                      <div class="gbp-btns no-print">
                        <button
                          type="button"
                          title="GBP verbrauchen"
                          disabled={catStats.gbpLeft <= 0}
                          onClick={() => adjustGbpUsed(cat.id, 1)}
                        >
                          −
                        </button>
                        <button
                          type="button"
                          title="GBP zurücksetzen"
                          disabled={catStats.gbpUsed <= 0}
                          onClick={() => adjustGbpUsed(cat.id, -1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </header>

              <div class="spent-row">
                Ausgegeben: <strong>{catStats.spent}</strong> Pkt.
                <span class="muted"> → {catStats.spent} ÷ 10 ≈ {catStats.aptitude}</span>
              </div>

              <ul class="skills-list">
                {catStats.skills.length === 0 && (
                  <li class="empty-hint">Noch keine Fähigkeiten eingetragen.</li>
                )}
                {catStats.skills.map((skill) => (
                  <li
                    class={`skill-row ${skill.issues.length > 0 ? 'has-issue' : ''}`}
                    key={skill.id}
                  >
                    <input
                      type="text"
                      class="skill-name"
                      value={skill.name}
                      aria-label="Fähigkeitsname"
                      onInput={(e) =>
                        updateSkill(cat.id, skill.id, { name: e.currentTarget.value })
                      }
                    />
                    <input
                      type="number"
                      class="skill-points"
                      min="1"
                      max="100"
                      value={skill.points}
                      aria-label="Eingesetzte Punkte"
                      title="Eingesetzte Punkte"
                      onInput={(e) =>
                        updateSkill(cat.id, skill.id, {
                          points: Math.max(0, Number(e.currentTarget.value) || 0),
                        })
                      }
                    />
                    <label
                      class="bonus-toggle no-print"
                      title="Auf Begabungsbonus verzichten (Regelwerk S. 14/22)"
                    >
                      <input
                        type="checkbox"
                        checked={!skill.ignoreBonus}
                        onChange={(e) =>
                          updateSkill(cat.id, skill.id, {
                            ignoreBonus: !e.currentTarget.checked,
                          })
                        }
                      />
                      <span>+{skill.bonus}</span>
                    </label>
                    <button
                      type="button"
                      class="skill-total-btn"
                      title={`W100-Probe auf ${skill.name} (${skill.total}%)`}
                      onClick={() => rollSkillCheck(cat.id, skill.name, skill.total, false)}
                    >
                      {skill.total}
                    </button>
                    <CheckThresholdHint value={skill.total} />
                    <button
                      type="button"
                      class="btn-icon no-print"
                      aria-label={`${skill.name} entfernen`}
                      onClick={() => removeSkill(cat.id, skill.id)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>

              {/* Neue Fähigkeit hinzufügen */}
              <div class="add-skill-form no-print">
                <input
                  type="text"
                  list={`suggestions-${cat.id}`}
                  placeholder="Neue Fähigkeit…"
                  value={newSkillNames[cat.id]}
                  onInput={(e) =>
                    setNewSkillNames({ ...newSkillNames, [cat.id]: e.currentTarget.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkill(cat.id);
                    }
                  }}
                />
                <datalist id={`suggestions-${cat.id}`}>
                  {cat.suggestions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <input
                  type="number"
                  class="skill-points"
                  min="1"
                  max="100"
                  value={newSkillPoints[cat.id]}
                  aria-label="Punkte für neue Fähigkeit"
                  onInput={(e) =>
                    setNewSkillPoints({
                      ...newSkillPoints,
                      [cat.id]: Number(e.currentTarget.value) || 0,
                    })
                  }
                />
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  onClick={() => addSkill(cat.id)}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Optionales Modul: Nachteile & Charakteristika (S. 18–20) */}
      {settings.enableTraitsModule && (
        <section class="traits-grid">
          <div class="card">
            <h3>Nachteile (optional)</h3>
            <p class="category-desc">
              Mit Minuswert angegeben; kein Einfluss auf Begabungen. Probe: Ergebnis &lt; Nachteilwert → tritt ein.
            </p>
            <ul class="trait-list">
              {(activeCharacter.disadvantages || []).length === 0 && (
                <li class="empty-hint">Keine Nachteile gewählt.</li>
              )}
              {(activeCharacter.disadvantages || []).map((dis) => (
                <li class="trait-item" key={dis.id}>
                  <div class="trait-info">
                    <strong>
                      {dis.name} ({dis.value})
                    </strong>
                    {dis.compensationPoints > 0 && (
                      <span class="bonus-tag"> +{dis.compensationPoints} Pkt.</span>
                    )}
                    {dis.note && <p class="trait-desc">{dis.note}</p>}
                  </div>
                  <div class="trait-actions no-print">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      onClick={() => rollDisadvantage(dis)}
                    >
                      Prüfen
                    </button>
                    <button
                      type="button"
                      class="btn-icon"
                      aria-label="Nachteil entfernen"
                      onClick={() => removeDisadvantage(dis.id)}
                    >
                      ×
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div class="add-trait-form no-print">
              <input
                type="text"
                placeholder="z.B. Jähzornig"
                value={newDisName}
                onInput={(e) => setNewDisName(e.currentTarget.value)}
              />
              <input
                type="number"
                class="small-num"
                placeholder="-20"
                value={newDisVal}
                title="Nachteilwert (Minus)"
                onInput={(e) => setNewDisVal(e.currentTarget.value)}
              />
              <input
                type="number"
                class="small-num"
                placeholder="Ausgl."
                min="0"
                value={newDisBonus}
                title="Ausgleich in zusätzlichen Fähigkeitspunkten"
                onInput={(e) => setNewDisBonus(e.currentTarget.value)}
              />
              <button type="button" class="btn btn-primary btn-sm" onClick={addDisadvantage}>
                +
              </button>
            </div>
            <input
              type="text"
              class="trait-note-input no-print"
              placeholder="Notiz / Absprache mit Spielleiter (optional)"
              value={newDisNote}
              onInput={(e) => setNewDisNote(e.currentTarget.value)}
            />
          </div>

          <div class="card">
            <h3>Charakteristika (optional, max. 2 empfohlen)</h3>
            <p class="category-desc">
              Prägende Eigenheiten mit Vor- und Nachteilen im Rollenspiel.
            </p>
            <ul class="trait-list">
              {(activeCharacter.characteristics || []).length === 0 && (
                <li class="empty-hint">Keine Charakteristika gewählt.</li>
              )}
              {(activeCharacter.characteristics || []).map((trait) => (
                <li class="trait-item" key={trait.id}>
                  <div class="trait-info">
                    <strong>{trait.name}</strong>
                    {trait.description && <p class="trait-desc">{trait.description}</p>}
                  </div>
                  <button
                    type="button"
                    class="btn-icon no-print"
                    aria-label="Charakteristikum entfernen"
                    onClick={() => removeCharacteristic(trait.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <div class="preset-row no-print">
              <select
                value={selectedPreset}
                onChange={(e) => setSelectedPreset(e.currentTarget.value)}
              >
                <option value="">Vorlage aus Regelwerk wählen…</option>
                {CHARACTERISTICS_PRESETS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                class="btn btn-primary btn-sm"
                disabled={!selectedPreset}
                onClick={addPresetCharacteristic}
              >
                Übernehmen
              </button>
            </div>
            <div class="add-trait-form no-print">
              <input
                type="text"
                placeholder="Eigenes Charakteristikum…"
                value={customTraitName}
                onInput={(e) => setCustomTraitName(e.currentTarget.value)}
              />
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onClick={addCustomCharacteristic}
              >
                Hinzufügen
              </button>
            </div>
            {customTraitName && (
              <input
                type="text"
                class="trait-note-input no-print"
                placeholder="Kurze Beschreibung (Vorteil & Nachteil)"
                value={customTraitDesc}
                onInput={(e) => setCustomTraitDesc(e.currentTarget.value)}
              />
            )}
          </div>
        </section>
      )}

      {/* Inventar & Anmerkungen */}
      <section class="notes-grid">
        <div class="card">
          <label for="f-inventory" class="section-label">Inventar & Ausrüstung</label>
          <textarea
            id="f-inventory"
            rows="5"
            placeholder="Waffen, Werkzeuge, Geld, Gegenstände…"
            value={activeCharacter.inventory}
            onInput={(e) => updateField('inventory', e.currentTarget.value)}
          />
        </div>
        <div class="card">
          <label for="f-notes" class="section-label">Anmerkungen & Hintergrund</label>
          <textarea
            id="f-notes"
            rows="5"
            placeholder="Kurzbeschreibung, Ziele, Notizen zum Abenteuer…"
            value={activeCharacter.notes}
            onInput={(e) => updateField('notes', e.currentTarget.value)}
          />
        </div>
      </section>
    </div>
  );
}
