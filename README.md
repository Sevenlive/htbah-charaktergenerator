# How to be a Hero — Charaktergenerator (Spieler & Spielleiter)

Ein leichtgewichtiger, offline-fähiger Charaktergenerator und Tisch-Assistent für das Pen-&-Paper-Regelwerk **How to be a Hero** (Stand: 21. Dezember 2026) mit **Multi-Modus für Spieler und Spielleiter**.

## Warum dieses Frontend?

- **Preact (~3 kB gzipped) + Vite (`target: es2015`)** — extrem kleines Bundle, minimaler Speicherverbrauch und flüssig auch auf älteren Smartphones, Tablets oder Laptops am Spieltisch.
- **Keine schweren UI-Bibliotheken, keine externen Webfonts, kein Tracking** — reines CSS mit Systemschriften.
- **Offline-fähig** — alle Charaktere, Kampagnen-Einstellungen und der Kampf-Status werden lokal im `localStorage` gespeichert.

## Funktionen

### Spieler-Modus
- **Regelgetreue Berechnung** (inkl. kaufmännischem Runden ab `.5`):
  - 400 Fähigkeitspunkte (anpassbar durch Spielleiter oder Nachteils-Ausgleich)
  - Automatische Berechnung der **Begabungen** (`Handeln`, `Wissen`, `Soziales`) = `Summe ÷ 10`
  - Automatische Berechnung der **Geistesblitzpunkte (GBP)** = `Begabung ÷ 10`, direkt abhakbar & regenerierbar
  - Endgültiger Fähigkeitswert = `Punkte + Begabung` (optional pro Fähigkeit verzichtbar)
  - Live-Validierung (`Wert ≠ 0`, `≤ 100`, Sonderregeln für *Besserwisser* & *Chronische Dummheit*)
- **Vorschläge aus dem Regelwerk** (alle typischen Fähigkeiten für Handeln, Wissen und Soziales) + freie Eingabe
- **Optionales Modul: Nachteile & Charakteristika** inkl. aller 19 Regelwerk-Vorlagen und Nachteil-Proben (`Ergebnis < Nachteilwert`)
- **Integrierter W100-Proben-Würfler** mit exakter Krit-Berechnung (erste 10% = krit. Erfolg, letzte 10% der Unfähigkeit = krit. Fehlschlag, `1` immer krit. Erfolg, `100` immer krit. Fehlschlag) und **GBP-Nachwürfeln**
- **Portrait-Upload** (automatisch verkleinert), **Inventar & Anmerkungen**
- **JSON Export/Import**, **Teilen-Link** (komprimiert im URL-Hash, ohne Server) und **Druckansicht / PDF** (`@media print`)
- **Beispielcharakter „Howky“** (S. 22–24) mit einem Klick ladbar

### Spielleiter-Modus
- **Gruppen-Dashboard**: Alle Spielercharaktere nebeneinander vergleichen, importieren, HP direkt ändern, Begabungen/GBP und Nachteile/Charakteristika einsehen
- **Kampf- & Initiative-Tracker**:
  - Heldengruppe mit 1 Klick übernehmen
  - NSCs einzeln oder als Gruppe hinzufügen (mit optionaler Gruppen-Initiative)
  - Automatischer Initiative-Wurf (`1W10 + Handeln`), Zug- & Rundenzähler, *Überrascht*-Markierung
  - Direkte Schadens-/Heilungs-Erfassung inkl. Regelhinweisen (`< 10 HP` bewusstlos, `> 60` Einzelschaden bewusstlos, `0 HP` tot)
- **Waffen- & Schadens-Tabelle** (Richtwerte S. 28–29) mit Direkt-Würfler (Normal & Krit `×2`)
- **Freier Würfler** (`1W6`, `1W10`, `1W20`, `1W100`, `xW10 + y`)
- **Kampagnen-Einstellungen** (Startpunkte, Vor-/Nachteile-Modul) und **Regel-Kurzreferenz**

## Entwicklung & Build

Die App besitzt eine **Client-Server-Architektur mit SQLite-Datenbank** (`node:sqlite` + `node:http`, ohne zusätzliche Backend-Dependencies) und **Echtzeit-Synchronisation** (Server-Sent Events mit automatischem Polling-Fallback für sehr alte Browser).

### Session- & Einladungs-Flow
1. Der Spielleiter klickt auf **„Session erstellen (Spielleiter)“** → die Runde wird in `data/htbah.db` angelegt.
2. Der Spielleiter kopiert den **Spieler-Einladungslink** (`/?session=CODE`) und schickt ihn an seine Gruppe.
3. Den **GM-Link** (`/?session=CODE&gm=TOKEN`) behält der Spielleiter für sich, um Einstellungen, Kampf-Tracker und verdeckte Würfe zu steuern.
4. Alle Änderungen an Charakteren, HP, GBP, Initiative und Würfen werden live synchronisiert und in SQLite gespeichert.

### Befehle

```bash
npm install
npm test         # Unit-Tests (Regelwerk-Logik & SQLite-Datenbank)
npm run build    # Produktions-Build (Target: ES2015) nach dist/
npm start        # Startet Backend-API + gebaute App auf http://localhost:3001
```

Für parallele Frontend-Entwicklung:
```bash
npm run server   # Terminal 1: API & SQLite auf :3001
npm run dev      # Terminal 2: Vite Dev-Server auf :5173 (mit /api Proxy)
```

## Lizenz & Quellen

- Die **Regeltexte, Tabellen und Beispielwerte** stammen aus dem [How-to-be-a-Hero-Wiki](https://howtobeahero.de) (Stand 21. Dezember 2026) und stehen unter der Lizenz **Creative Commons Namensnennung – Nicht-kommerziell – Weitergabe unter gleichen Bedingungen 4.0 (CC BY-NC-SA 4.0)** — How to be a Hero e. V.
- Der **Quellcode** dieser Anwendung wird ebenfalls unter **CC BY-NC-SA 4.0** bereitgestellt.
