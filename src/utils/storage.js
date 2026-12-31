import { createEmptyCharacter, DEFAULT_SKILL_POINTS, generateId } from '../data/rules.js';

const STORAGE_KEY = 'htbah_app_state_v1';

export function loadAppState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    return {
      mode: parsed.mode === 'gm' ? 'gm' : 'player',
      activeCharacterId: parsed.activeCharacterId || null,
      characters: Array.isArray(parsed.characters) ? parsed.characters : [],
      settings: {
        defaultSkillPoints: Number(parsed.settings?.defaultSkillPoints) || DEFAULT_SKILL_POINTS,
        enableTraitsModule: parsed.settings?.enableTraitsModule !== false,
      },
      combat: {
        round: Number(parsed.combat?.round) || 1,
        activeIndex: Number(parsed.combat?.activeIndex) || 0,
        participants: Array.isArray(parsed.combat?.participants) ? parsed.combat.participants : [],
      },
      rollLog: Array.isArray(parsed.rollLog) ? parsed.rollLog.slice(0, 30) : [],
    };
  } catch (e) {
    return getDefaultState();
  }
}

export function saveAppState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // localStorage ggf. voll oder deaktiviert (z.B. privater Modus)
  }
}

export function getDefaultState() {
  const first = createEmptyCharacter(DEFAULT_SKILL_POINTS);
  return {
    mode: 'player',
    activeCharacterId: first.id,
    characters: [first],
    settings: {
      defaultSkillPoints: DEFAULT_SKILL_POINTS,
      enableTraitsModule: true,
    },
    combat: {
      round: 1,
      activeIndex: 0,
      participants: [],
    },
    rollLog: [],
  };
}

export function exportCharacterAsJson(character) {
  const blob = new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = (character.name || 'charakter').toLowerCase().replace(/[^a-z0-9äöüß_-]+/g, '-');
  const a = document.createElement('a');
  a.href = url;
  a.download = `htbah-${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function normalizeImportedCharacter(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Ungültige JSON-Datei.');
  }
  const base = createEmptyCharacter(Number(data.baseSkillPoints) || DEFAULT_SKILL_POINTS);
  return {
    ...base,
    ...data,
    id: generateId(),
    hp: Number.isFinite(Number(data.hp)) ? Number(data.hp) : 100,
    maxHp: Number.isFinite(Number(data.maxHp)) ? Number(data.maxHp) : 100,
    skills: {
      handeln: Array.isArray(data.skills?.handeln) ? data.skills.handeln : [],
      wissen: Array.isArray(data.skills?.wissen) ? data.skills.wissen : [],
      soziales: Array.isArray(data.skills?.soziales) ? data.skills.soziales : [],
    },
    gbpUsed: {
      handeln: Number(data.gbpUsed?.handeln) || 0,
      wissen: Number(data.gbpUsed?.wissen) || 0,
      soziales: Number(data.gbpUsed?.soziales) || 0,
    },
    disadvantages: Array.isArray(data.disadvantages) ? data.disadvantages : [],
    characteristics: Array.isArray(data.characteristics) ? data.characteristics : [],
    updatedAt: Date.now(),
  };
}

/**
 * Kodiert einen Charakter als kompakten URL-Hash für einfaches Teilen (ohne Server).
 */
export function encodeShareUrl(character) {
  const payload = { ...character, portrait: '' }; // Portrait aus URL heraushalten
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const base = window.location.href.split('#')[0];
  return `${base}#char=${b64}`;
}

export function decodeCharacterFromHash() {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/#char=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return normalizeImportedCharacter(JSON.parse(json));
  } catch (e) {
    return null;
  }
}

/**
 * Verkleinert ein hochgeladenes Portrait für localStorage und alte Geräte.
 */
export function resizeImageToDataUrl(file, maxSize = 240) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });
}
