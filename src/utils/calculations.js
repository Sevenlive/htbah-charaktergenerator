import { DEFAULT_SKILL_POINTS } from '../data/rules.js';

/**
 * Kaufmännisches Runden für positive Zahlen (ab .5 wird aufgerundet).
 */
export function roundHalfUp(value) {
  return Math.floor(value + 0.5);
}

/**
 * Prüft ob ein bestimmtes Regel-Charakteristikum aktiv ist.
 */
export function hasCharacteristicFlag(character, flag) {
  const list = character.characteristics || [];
  return list.some((c) => {
    if (c.ruleFlag === flag) return true;
    const n = (c.name || '').toLowerCase().trim();
    if (flag === 'besserwisser' && n === 'besserwisser') return true;
    if (flag === 'chronische_dummheit' && n === 'chronische dummheit') return true;
    return false;
  });
}

/**
 * Berechnet sämtliche abgeleiteten Werte eines Charakters gemäß HTBAH-Regelwerk.
 */
export function calculateCharacterStats(character) {
  const basePoints = Number(character.baseSkillPoints) || DEFAULT_SKILL_POINTS;
  const disadvantages = character.disadvantages || [];
  const bonusPoints = disadvantages.reduce(
    (sum, d) => sum + (Number(d.compensationPoints) || 0),
    0
  );
  const totalAvailablePoints = basePoints + bonusPoints;

  const isBesserwisser = hasCharacteristicFlag(character, 'besserwisser');
  const isChronischeDummheit = hasCharacteristicFlag(character, 'chronische_dummheit');

  const categories = {
    handeln: { spent: 0, aptitude: 0, gbpMax: 0, gbpUsed: 0, gbpLeft: 0, skills: [] },
    wissen: { spent: 0, aptitude: 0, gbpMax: 0, gbpUsed: 0, gbpLeft: 0, skills: [] },
    soziales: { spent: 0, aptitude: 0, gbpMax: 0, gbpUsed: 0, gbpLeft: 0, skills: [] },
  };

  let totalSpent = 0;
  const warnings = [];

  for (const key of ['handeln', 'wissen', 'soziales']) {
    const rawSkills = (character.skills && character.skills[key]) || [];
    const spent = rawSkills.reduce((sum, s) => sum + (Number(s.points) || 0), 0);
    const aptitude = roundHalfUp(spent / 10);
    const gbpBase = roundHalfUp(aptitude / 10);
    const gbpMax = gbpBase + (isBesserwisser ? 1 : 0);
    const gbpUsed = Math.max(0, Math.min(gbpMax, Number(character.gbpUsed?.[key]) || 0));

    totalSpent += spent;

    const computedSkills = rawSkills.map((s) => {
      const pts = Number(s.points) || 0;
      const bonus = s.ignoreBonus ? 0 : aptitude;
      const total = pts + bonus;
      const issues = [];
      if (pts <= 0) {
        issues.push('Fähigkeit darf nicht 0 sein.');
      }
      if (total > 100) {
        issues.push('Wert über 100 (überzählige Punkte umverteilen).');
      }
      if (isBesserwisser && total > 50) {
        issues.push('Besserwisser: Fähigkeit darf maximal 50 sein.');
      }
      return {
        ...s,
        points: pts,
        bonus,
        total,
        issues,
      };
    });

    if (key === 'wissen' && isChronischeDummheit && spent > 100) {
      warnings.push('Chronische Dummheit: Kategorie Wissen darf maximal 100 Punkte umfassen.');
    }

    computedSkills.forEach((sk) => {
      sk.issues.forEach((msg) => warnings.push(`${sk.name || 'Unbenannt'}: ${msg}`));
    });

    categories[key] = {
      spent,
      aptitude,
      gbpMax,
      gbpUsed,
      gbpLeft: gbpMax - gbpUsed,
      skills: computedSkills,
    };
  }

  const remainingPoints = totalAvailablePoints - totalSpent;
  if (remainingPoints < 0) {
    warnings.push(`${Math.abs(remainingPoints)} Punkte über dem Budget ausgegeben.`);
  }

  if ((character.characteristics || []).length > 2) {
    warnings.push('Regelwerk-Empfehlung: Maximal 2 Charakteristika wählen.');
  }

  return {
    basePoints,
    bonusPoints,
    totalAvailablePoints,
    totalSpent,
    remainingPoints,
    categories,
    warnings,
    hpStatus: getHpStatus(character.hp, character.maxHp),
  };
}

/**
 * Gibt den Lebenspunkte-Status laut Regelwerk S. 15 zurück.
 */
export function getHpStatus(hp, maxHp = 100) {
  const value = Number(hp);
  if (isNaN(value) || value <= 0) {
    return { code: 'dead', label: 'Tot', severity: 'danger' };
  }
  if (value < 10) {
    return { code: 'unconscious', label: 'Bewusstlos (< 10 HP)', severity: 'warn' };
  }
  if (value < maxHp * 0.4) {
    return { code: 'critical', label: 'Schwer verwundet', severity: 'warn' };
  }
  return { code: 'ok', label: 'Handlungsfähig', severity: 'ok' };
}

/**
 * Berechnet Kritische-Erfolgs- und Fehlschlag-Grenzen für eine W100-Probe (S. 25).
 * Beispiel: Wert 70 -> Krit. Erfolg 1..7, Krit. Fehlschlag 97..100.
 * 1 ist immer kritischer Erfolg, 100 ist immer kritischer Fehlschlag.
 */
export function getCheckThresholds(skillValue) {
  const value = Math.max(0, Math.min(100, Math.round(Number(skillValue) || 0)));
  const critSuccessMax = value <= 0 ? 1 : Math.max(1, Math.round(value * 0.1));
  const failChance = 100 - value;
  const critFailSpan = Math.round(failChance * 0.1);
  const critFailMin =
    failChance <= 0 ? 100 : Math.min(100, Math.max(value + 1, 100 - critFailSpan));

  return {
    target: value,
    critSuccessMax,
    critFailMin,
  };
}

/**
 * Bewertet ein W100-Wurfergebnis gegen einen Zielwert.
 */
export function evaluateCheck(roll, skillValue) {
  const { target, critSuccessMax, critFailMin } = getCheckThresholds(skillValue);

  if (roll === 1) {
    return {
      roll,
      target,
      outcome: 'crit_success',
      label: 'Kritischer Erfolg!',
      critSuccessMax,
      critFailMin,
    };
  }
  if (roll === 100) {
    return {
      roll,
      target,
      outcome: 'crit_fail',
      label: 'Kritischer Fehlschlag!',
      critSuccessMax,
      critFailMin,
    };
  }
  if (roll <= critSuccessMax) {
    return {
      roll,
      target,
      outcome: 'crit_success',
      label: 'Kritischer Erfolg!',
      critSuccessMax,
      critFailMin,
    };
  }
  if (roll >= critFailMin && roll > target) {
    return {
      roll,
      target,
      outcome: 'crit_fail',
      label: 'Kritischer Fehlschlag!',
      critSuccessMax,
      critFailMin,
    };
  }
  if (roll <= target) {
    return {
      roll,
      target,
      outcome: 'success',
      label: 'Erfolg',
      critSuccessMax,
      critFailMin,
    };
  }
  return {
    roll,
    target,
    outcome: 'fail',
    label: 'Misserfolg',
    critSuccessMax,
    critFailMin,
  };
}

/**
 * Würfelt einen einzelnen Würfel mit `sides` Seiten (1..sides).
 */
export function rollDie(sides = 100) {
  return Math.floor(Math.random() * sides) + 1;
}

/**
 * Würfelt Schaden (xW10 + bonus), optional kritisch (Ergebnis × 2, S. 28).
 */
export function rollDamage(diceCount = 1, bonus = 0, isCrit = false) {
  const count = Math.max(1, Math.min(20, Number(diceCount) || 1));
  const rolls = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = rollDie(10);
    rolls.push(r);
    sum += r;
  }
  const baseTotal = sum + (Number(bonus) || 0);
  const total = isCrit ? baseTotal * 2 : baseTotal;
  return {
    rolls,
    bonus: Number(bonus) || 0,
    baseTotal,
    isCrit,
    total,
  };
}

/**
 * Bewertet eine Nachteil-Probe (S. 18): Würfelaugen < Nachteilwert => Nachteil tritt ein.
 */
export function evaluateDisadvantageCheck(roll, penaltyValue) {
  const absVal = Math.abs(Number(penaltyValue) || 0);
  const triggered = roll < absVal;
  return {
    roll,
    target: absVal,
    triggered,
    label: triggered ? 'Nachteil tritt ein!' : 'Nachteil vermieden',
  };
}
