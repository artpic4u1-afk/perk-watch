# PerkWatch

**PerkWatch** is a free-perk expiry tracker. Add the free trials, cloud credits,
and promo offers you have claimed, and PerkWatch counts down the days left so
nothing expires unnoticed.

Built for **MLH Global Hack Week: Open Source Week**.

## How to run

No build step, no dependencies, no server needed. Just open `index.html` in a
browser, or serve the folder from any static host (for example
`python3 -m http.server` and visit `http://localhost:8000`).

## Features

- **Add a perk** — name, provider, expiry date, optional notes, and an optional credit amount with currency (USD, CNY, EUR, GBP, JPY, HKD, or a custom three-letter code).
- **Edit a perk** — update every field in place while preserving its ID and creation timestamp; cancel returns to the empty add form.
- **Duplicate a perk** — make an independent copy with “(copy)” added to its name and a new ID and creation timestamp.
- **Days-left countdown** — every perk shows a badge with how many days are left.
- **Expiring-soon highlight** — perks expiring within 7 days are highlighted in amber.
- **Expired highlight** — expired perks are highlighted in red.
- **Delete** — remove a perk you no longer track.
- **Filters** — All / Expiring soon / Expired.
- **Search** — filter by perk name, provider, or notes; search combines with the selected filter.
- **Sorting** — sort by soonest expiry (default), latest expiry, name A–Z, or recently added. The selected sort is saved in `localStorage`.
- **Summary** — see total, expiring-within-7-days, and expired counts above the list; counts and currency-grouped value totals are independent of search and filters. Expired perks are excluded from value totals.
- **Empty state** — a helpful message appears when no perks match the current search and filter.
- **Persistence** — perks are saved in `localStorage`, so they survive reloads.
- **JSON backup** — export all perks, including amounts, currencies, and creation timestamps, to a JSON file, or import a JSON file to replace the current list. Invalid entries are skipped; older files without amount fields or timestamps remain supported.
- **Calendar reminders** — export upcoming perks as an iCalendar (`.ics`) file with an all-day expiry event and reminders at the start of the local calendar day 7 days and 1 day before expiry. Whole-day relative triggers avoid embedding a timezone or shifting by an elapsed-hour offset across daylight-saving changes; calendar clients interpret the all-day date locally.
- **Sample data** — three realistic sample perks are seeded on first run.
- **Weekly digest** — `scripts/weekly-digest.js` reads `perks.json` and writes a
  Markdown digest (`digest.md`) of what expires in the next 7 days and what
  already expired. A GitHub Actions workflow
  (`.github/workflows/weekly-digest.yml`) runs it every Monday and commits the
  updated digest back to the repo.

## Built with Cursor & Grok Bot

- **Cursor** was the AI pair-programming assistant used to build this app:
  the HTML, CSS, and JavaScript for the tracker, plus the digest script, were
  written with Cursor's AI-assisted editing.
- **Grok Bot** is the automation piece: the scheduled weekly-digest workflow
  drafts the weekly expiry digest, ready to be posted via Grok Bot so the
  community gets a regular reminder of which perks are about to expire.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The app page |
| `styles.css` | App styling |
| `app.js` | Tracker logic (add / edit / duplicate / list / search / sort / filter / delete / import / JSON and calendar export / localStorage) |
| `perks.json` | Sample perks as data |
| `scripts/weekly-digest.js` | Dependency-free Node script that generates `digest.md` |
| `.github/workflows/weekly-digest.yml` | Weekly scheduled digest workflow |
| `digest.md` | Generated weekly digest (created by running the script) |
| `LICENSE` | MIT License |

## License

MIT — see `LICENSE`.
