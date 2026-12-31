import test from 'node:test';
import assert from 'node:assert/strict';
import {
  roundHalfUp,
  calculateCharacterStats,
  getCheckThresholds,
  evaluateCheck,
  evaluateDisadvantageCheck,
} from '../src/utils/calculations.js';
import { createHowkyExample } from '../src/data/rules.js';

test('kaufmännisches Runden (ab 5 aufrunden)', () => {
  assert.equal(roundHalfUp(12.3), 12);
  assert.equal(roundHalfUp(12.5), 13);
  assert.equal(roundHalfUp(12.9), 13);
  assert.equal(roundHalfUp(1.3), 1);
  assert.equal(roundHalfUp(1.5), 2);
  assert.equal(roundHalfUp(1.8), 2);
});

test('Howky Beispielcharakter aus dem Regelwerk (S. 22–24)', () => {
  const howky = createHowkyExample();
  const stats = calculateCharacterStats(howky);

  assert.equal(stats.totalSpent, 400);
  assert.equal(stats.remainingPoints, 0);

  assert.equal(stats.categories.handeln.spent, 70);
  assert.equal(stats.categories.handeln.aptitude, 7);
  assert.equal(stats.categories.handeln.gbpMax, 1);
  assert.equal(stats.categories.handeln.skills[0].total, 47); // Fußball spielen
  assert.equal(stats.categories.handeln.skills[1].total, 37); // Beweglichkeit

  assert.equal(stats.categories.wissen.spent, 170);
  assert.equal(stats.categories.wissen.aptitude, 17);
  assert.equal(stats.categories.wissen.gbpMax, 2);
  assert.equal(stats.categories.wissen.skills[0].total, 92); // Pen-and-Paper-Konzeption
  assert.equal(stats.categories.wissen.skills[1].total, 57); // Verrückte Hintergrundgeschichten
  assert.equal(stats.categories.wissen.skills[2].total, 72); // Medienmarketing

  assert.equal(stats.categories.soziales.spent, 160);
  assert.equal(stats.categories.soziales.aptitude, 16);
  assert.equal(stats.categories.soziales.gbpMax, 2);
  assert.equal(stats.categories.soziales.skills[0].total, 84); // Schauspielern
  assert.equal(stats.categories.soziales.skills[1].total, 56); // Wikis illustrieren
  assert.equal(stats.categories.soziales.skills[2].total, 68); // Interaktion mit Bohnen
});

test('Besserwisser Charakteristikum (+1 GBP, max 50)', () => {
  const char = createHowkyExample();
  char.characteristics = [{ name: 'Besserwisser', ruleFlag: 'besserwisser' }];
  const stats = calculateCharacterStats(char);
  assert.equal(stats.categories.handeln.gbpMax, 2); // 1 + 1
  assert.equal(stats.categories.wissen.gbpMax, 3); // 2 + 1
  assert.ok(stats.warnings.some((w) => w.includes('Besserwisser')));
});

test('W100 Krit-Grenzen (Beispiel 70 aus S. 25)', () => {
  const t = getCheckThresholds(70);
  assert.equal(t.critSuccessMax, 7);
  assert.equal(t.critFailMin, 97);

  assert.equal(evaluateCheck(1, 70).outcome, 'crit_success');
  assert.equal(evaluateCheck(7, 70).outcome, 'crit_success');
  assert.equal(evaluateCheck(8, 70).outcome, 'success');
  assert.equal(evaluateCheck(70, 70).outcome, 'success');
  assert.equal(evaluateCheck(71, 70).outcome, 'fail');
  assert.equal(evaluateCheck(96, 70).outcome, 'fail');
  assert.equal(evaluateCheck(97, 70).outcome, 'crit_fail');
  assert.equal(evaluateCheck(100, 70).outcome, 'crit_fail');
  assert.equal(evaluateCheck(100, 100).outcome, 'crit_fail');
  assert.equal(evaluateCheck(1, 0).outcome, 'crit_success');
});

test('Nachteil-Probe (Beispiel jähzornig -20 aus S. 18)', () => {
  assert.equal(evaluateDisadvantageCheck(19, -20).triggered, true);
  assert.equal(evaluateDisadvantageCheck(20, -20).triggered, false);
  assert.equal(evaluateDisadvantageCheck(55, 20).triggered, false);
});
