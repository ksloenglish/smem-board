# K S Lo English SolidMemory Board

This repository publishes the **student-facing static** SolidMemory Leaderboards and published Awards site at:

<https://ksloenglish.github.io/smem-board/>

The published Awards page can be opened and shared directly at <https://ksloenglish.github.io/smem-board/awards/>. Both URLs load the same verified public snapshot; the Awards route never exposes drafts.

The GitHub Pages deployment rebuilds shortly after the existing 08:00 and 20:00 HKT data refreshes, and can also be started manually from the repository’s **Actions** tab.

## Privacy boundary

The repository never contains a live leaderboard snapshot. During deployment, the workflow obtains the current allow-listed display data and validates that it contains no student user identifiers, report URLs, credentials, raw-archive metadata or unpublished award results. The generated snapshot is used only in the Pages deployment artefact; it is not committed to Git history.

The owner-only Administration area, data-source configuration, SolidMemory token connection, raw-data archives, schedules, award drafting and publication remain in the private production system.

## Local development

```bash
pnpm install
pnpm dev
```

Without a generated deployment snapshot, the site displays its empty public-state interface. Do not add real leaderboard records to this repository for local testing.

## Events

The conditional Event link opens `/smem-board/event/`. The optional snapshot fields are `event: PublicEvent | null` and `eventAwards: PublicEvent[]`; absent fields remain compatible with older exports. Event and entry fields are strictly allow-listed by the shared runtime/build validator. Only explicitly published winner lists belong in `eventAwards`.

Event rankings remain provisional, including after the period closes. A closed enabled event with a matching published key opens its official Awards results instead. Event awards join the existing latest-three and recorded-school-year archive with UI-only `event:<key>` selection IDs; the public event objects are not modified. Regular Awards tables, labels and print styles remain unchanged.

Run `pnpm run check`, `pnpm run test`, `pnpm run build` and `git diff --check`. The repeatable `python3 scripts/check-event-browser.py` command uses Chromium and Playwright, substitutes a synthetic JSON module at the network boundary, never reads or changes the ignored public snapshot, and writes screenshots and portrait-A4 checks to ignored `.event-verification/`. It checks US-timezone HKT formatting, upcoming/live/closed/disabled states, inclusive ties, navigation, archive keyboard selection, and event/regular Awards printing. These are local synthetic checks, not deployment or live verification.
