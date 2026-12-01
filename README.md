# Kalooki Score Tracker

A browser-based score and wallet tracker for family Kalooki tournaments.

## Features

- Create and manage player profiles and tournaments.
- Record games across seven rounds and calculate the winner automatically.
- Track round payments, pot contributions, payouts and player balances.
- Review game history, statistics and financial transactions.
- Export and restore application data using JSON backups.

## Run locally

The app uses JavaScript modules and IndexedDB, so run it from a local web server rather than opening `index.html` directly.

From the project folder, run:

```bash
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Data storage and backups

Player, tournament, game and transaction data is stored in the browser's IndexedDB database. It is local to that browser and website origin; it is not automatically shared between devices or browsers.

Use **Data & Backup** in the app to export a JSON backup regularly. When moving to another device or website address, export the backup from the old location and restore it from the new one.

## Game rules

- Each game has seven rounds.
- Each player contributes 50p to the pot at the start of a game.
- Each round has one winner who scores zero; other players score between 2 and 200.
- Non-winners pay the round winner 50p, or £1 for an all-down.
- In rounds 1–6, non-winners also contribute to the pot according to their score.
- Round 7 has no additional pot contributions.
- The player or players with the lowest cumulative score win the game and share the pot.
