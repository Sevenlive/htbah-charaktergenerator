// Regelwerksdaten aus dem How-to-be-a-Hero-Wiki (Stand 21. Dezember 2026)
// Lizenz der Wiki-Texte: CC BY-NC-SA 4.0 (How to be a Hero e. V., https://howtobeahero.de)

export const DEFAULT_SKILL_POINTS = 400;
export const DEFAULT_HP = 100;

export const CATEGORIES = [
  {
    id: 'handeln',
    label: 'Handeln',
    short: 'HAN',
    description: 'Physische & feinmotorische Aktionen',
    suggestions: [
      'Klettern',
      'Rennen',
      'Schlagen',
      'Treten',
      'Schießen',
      'Schneidern',
      'Kochen',
      'Heben',
      'Tischlern',
      'Angeln',
      'Holzschnitzen',
      'Verstecken',
      'Ausweichen',
      'Parieren',
      'Blocken',
    ],
  },
  {
    id: 'wissen',
    label: 'Wissen',
    short: 'WIS',
    description: 'Intellektuelle & analytische Fähigkeiten',
    suggestions: [
      'Deutsch',
      'Polnisch',
      'Englisch',
      'Latein',
      'Modedesign',
      'Geographie',
      'Spuren lesen',
      'Politik',
      'Mathematik',
      'Literatur',
      'Fauna',
      'Flora',
      'Programmieren',
      'Wahrnehmung',
    ],
  },
  {
    id: 'soziales',
    label: 'Soziales',
    short: 'SOZ',
    description: 'Zwischenmenschliche Interaktion',
    suggestions: [
      'Feilschen',
      'Lügen',
      'Menschenkenntnis',
      'Manipulieren',
      'Betören',
      'Beeindrucken',
      'Unterhalten',
      'Einschüchtern',
      'Begeistern',
      'Beruhigen',
    ],
  },
];

export const CHARACTERISTICS_PRESETS = [
  {
    name: 'Furchtlos',
    description:
      'Du lässt dich nicht so leicht einschüchtern. Keine Gefahr kann dich schrecken, jedoch schlägst du auch des Öfteren eine Warnung in den Wind, bei der Vorsicht angebracht gewesen wäre.',
  },
  {
    name: 'Leichter Schlaf',
    description:
      'Du kannst nur schwer überrascht werden. Nachts schläfst du immer mit einem offenen Auge und regenerierst deshalb nur halb so viele HP in Ruhephasen.',
  },
  {
    name: 'Sturkopf',
    description:
      'Du bist schwer von deinem Weg abzubringen. Du hältst oft trotz guter Gegenargumente an deiner Idee fest und lässt dich nur schwer beeinflussen.',
  },
  {
    name: 'Bücherwurm',
    description:
      'Du verfügst über ein phänomenales Allgemeinwissen und lebst in deiner eigenen Welt. Im Kontakt mit anderen Menschen fällst du durch deine Eigenheit eventuell unangenehm auf.',
  },
  {
    name: 'Geizhals',
    description:
      'Wer den Kreuzer nicht ehrt, ist des Talers nicht wert. Du verfügst über deutlich mehr Barbestände und versuchst immer möglichst wenig Geld auszugeben, auch wenn Verhandlungspartner nicht glücklich darüber sind.',
  },
  {
    name: 'Glücklicher Tollpatsch',
    description:
      'Auch ein blindes Huhn findet mal ein Korn. Du magst dich in vielen Dingen ungeschickt anstellen, aber Fortuna ist dir gewogen, und du kannst auf Wunsch einen Wurf pro Tag erneut auswürfeln.',
  },
  {
    name: 'Asexuell/Aromantisch',
    description:
      'Für Avancen anderer Charaktere bist du unempfänglich. Du kämest auch nie auf die Idee, jemand anderen romantisch zu umgarnen.',
  },
  {
    name: 'Sensibel',
    description:
      'Alle deine Sinne sind aufs Äußerste geschärft und allzeit bereit. Allerdings reagierst du auch deutlich empfindlicher auf Reize (Geruch, Schmerzen, Geräusche, Temperatur- oder Lichtwechsel).',
  },
  {
    name: 'Lederhaut',
    description:
      'Du steckst mehr ein als andere (jeder Schaden halbiert), bist dafür aber auch deutlich schwerfälliger (Initiative-Malus).',
  },
  {
    name: 'Inselbegabung',
    description:
      'Du bist in einem Attribut außergewöhnlich bewandert, und Würfelproben darauf können nicht angepasst werden. Dafür erhältst du auf alle anderen Proben prinzipiell einen Malus von -10.',
  },
  {
    name: 'Blutrausch',
    description:
      'Im Blutrausch sind alle Proben um 20 erleichtert, aller Schaden (auch der, den du selbst erleidest) verdoppelt. Nach dem Kampf bist du stark erschöpft.',
  },
  {
    name: 'Promi',
    description:
      'Du bist bekannt wie ein bunter Hund und erhältst eine entsprechende Vorzugsbehandlung. Wenn du inkognito unterwegs sein möchtest, solltest du dir etwas einfallen lassen.',
  },
  {
    name: 'Angsthase',
    description:
      'Du hast vor so ziemlich allem Angst und blockierst dich oft selbst. Dank deiner Paranoia erkennst du Gefahren schneller als andere und kannst früher darauf reagieren.',
  },
  {
    name: 'Besserwisser',
    description:
      'Deine Fähigkeiten sind nie mehr als 50. Du bekommst einen Bonus von +1 Geistesblitzpunkt pro Begabungsgruppe.',
    ruleFlag: 'besserwisser',
  },
  {
    name: 'Alkoholiker',
    description:
      'Immer wenn es etwas zu trinken gibt, bist du dabei. Falls du längere Zeit (>3h) trocken bist, wirst du nervös und ungehalten. Deine Schmerz- bzw. Schamresistenz im betrunkenen Zustand ist beachtlich.',
  },
  {
    name: 'Spieler',
    description:
      'Aus beinahe jeder Aktivität möchtest du einen Wettbewerb machen und Geld darauf wetten. Du kennst dich gut mit Poker & Co. aus und bewahrst eine unerreichte Ruhe während des Spiels.',
  },
  {
    name: 'Pazifist',
    description:
      'Durch dein ruhiges Gemüt und deine schlichtende Art kannst du gut zwischen Parteien deeskalieren. Dir fehlt jegliche Kampferfahrung; nur zur Selbstverteidigung wendest du Gewalt an.',
  },
  {
    name: 'Chronische Dummheit',
    description:
      'Deine Wissenskategorie darf nicht mehr als 100 Punkte umfassen.',
    ruleFlag: 'chronische_dummheit',
  },
  {
    name: 'Töricht',
    description:
      'Du glaubst alles, was dir gesagt wird. Dadurch änderst du öfter deine Meinung und kannst einfacher manipuliert werden. Allerdings wirst du auch als sehr sympathisch wahrgenommen.',
  },
];

export const WEAPON_TABLE = [
  { name: 'Improvisierte Waffen / waffenloser Kampf', diceCount: 1, bonus: 0, note: 'Werkzeuge, Bretter, Fäuste' },
  { name: 'Stock', diceCount: 1, bonus: 5, note: '1W10 + 5' },
  { name: 'Messer / Dolch', diceCount: 2, bonus: 0, note: '' },
  { name: 'Steinschleuder / Wurfwaffen', diceCount: 3, bonus: 0, note: '' },
  { name: 'Axt / Streitkolben / Kriegshammer / Baseballschläger', diceCount: 4, bonus: 0, note: '' },
  { name: 'Schwert / Machete', diceCount: 5, bonus: 0, note: '' },
  { name: 'Bogen / Armbrust', diceCount: 6, bonus: 0, note: '' },
  { name: 'Pistolen', diceCount: 7, bonus: 0, note: 'Nicht parierbar' },
  { name: 'Gewehre', diceCount: 8, bonus: 0, note: 'Nicht parierbar' },
  { name: 'Schrotflinte', diceCount: 9, bonus: 0, note: 'Schaden nimmt mit Entfernung ab; nicht parierbar' },
  { name: 'Bombe / Granate / Mine / Raketenwerfer', diceCount: 10, bonus: 0, note: 'Flächenschaden; nicht parierbar' },
];

export const DICE_TYPES = [6, 10, 20, 100];

export function createEmptyCharacter(basePoints = DEFAULT_SKILL_POINTS) {
  return {
    id: generateId(),
    name: '',
    gender: '',
    age: '',
    stature: '',
    religion: '',
    profession: '',
    maritalStatus: '',
    portrait: '',
    hp: DEFAULT_HP,
    maxHp: DEFAULT_HP,
    baseSkillPoints: basePoints,
    skills: {
      handeln: [],
      wissen: [],
      soziales: [],
    },
    gbpUsed: {
      handeln: 0,
      wissen: 0,
      soziales: 0,
    },
    disadvantages: [],
    characteristics: [],
    inventory: '',
    notes: '',
    updatedAt: Date.now(),
  };
}

export function createHowkyExample() {
  return {
    id: 'example-howky',
    name: 'Howky',
    gender: 'männlich',
    age: '28',
    stature: 'pixelig-schlank',
    religion: 'Pen & Paper',
    profession: 'Wiki-Maskottchen',
    maritalStatus: 'ledig',
    portrait: '',
    hp: 100,
    maxHp: 100,
    baseSkillPoints: 400,
    skills: {
      handeln: [
        { id: 'h1', name: 'Fußball spielen', points: 40, ignoreBonus: false },
        { id: 'h2', name: 'Beweglichkeit', points: 30, ignoreBonus: false },
      ],
      wissen: [
        { id: 'w1', name: 'Pen-and-Paper-Konzeption', points: 75, ignoreBonus: false },
        { id: 'w2', name: 'Verrückte Hintergrundgeschichten', points: 40, ignoreBonus: false },
        { id: 'w3', name: 'Medienmarketing', points: 55, ignoreBonus: false },
      ],
      soziales: [
        { id: 's1', name: 'Schauspielern', points: 68, ignoreBonus: false },
        { id: 's2', name: 'Wikis illustrieren', points: 40, ignoreBonus: false },
        { id: 's3', name: 'Interaktion mit Bohnen', points: 52, ignoreBonus: false },
      ],
    },
    gbpUsed: { handeln: 0, wissen: 0, soziales: 0 },
    disadvantages: [],
    characteristics: [],
    inventory: 'Bleistift, 2× W10 (Prozentwürfel), Charakterbogen',
    notes: 'Beispielcharakter aus dem How-to-be-a-Hero-Regelwerk (S. 22–24).',
    updatedAt: Date.now(),
  };
}

export function generateId() {
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}
