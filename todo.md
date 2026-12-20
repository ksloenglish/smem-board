## Top 20 navigation and movement caption

- [x] Shorten only the annual navigation button to “Top 20”; preserve the leaderboard heading.
- [x] Show the agreed previous-update explanation above the annual table without opening the ranking criteria.
- [x] Verify type and privacy checks, all 14 tests, production build, 390px mobile, 1366px desktop and portrait-A4 print layout before release.

## Awards period archive

- [x] Show the three most recent published competition periods first, with the latest selected by default.
- [x] Put remaining published periods in a collapsed Awards archive grouped by recorded school year; keep all existing results and print behaviour.
- [x] Validate ordering, draft exclusion, ties, short lists, year grouping, selection, desktop/mobile and portrait-A4 print output. Run the same browser verification after deployment before reporting the release.

## Awards archive placement

- [x] Keep recent periods above the results; move the school-year archive below all results, immediately before the footer.
- [x] Bring selected archived results into view and verify desktop, mobile, keyboard and portrait-A4 print behaviour.

## Compact award period buttons

- [x] Apply HKT-based abbreviated monthly and summer dates and short annual school years on recent and archived buttons only.
- [x] Verify exact labels, preserved full dates and school-year headings, desktop/mobile selections and portrait-A4 printing.

## Special events — December 2026
- [x] Show Event only when enabled, with dates, prize, criteria, inclusive winning positions and responsive top ten. Its original position before Top 20 is superseded by the menu refinement below.
- [x] Add published event awards without changing the existing Awards archive and print behaviour.
- [x] Verify with synthetic data, desktop/mobile and portrait A4; deploy and verify the enabled Christmas event.
  - [x] Complete synthetic-only desktop/mobile/portrait-A4 verification and all type/privacy/test/build checks.
  - [x] Deploy and perform live verification. The Christmas announcement, exact HKT dates, KODAK SlideTag prize, ordered criteria, inclusive top five and no premature scores pass at 1366, 390 and 320 pixels. Existing Awards retain three recent periods, a collapsed bottom school-year archive and one portrait-A4 page. Live screenshots were inspected; generated public data remains ignored and no unpublished event winners are exposed.

## Event copy refinement — 12 December 2026

- [x] Remove the requested upcoming promotional lines, duplicate hero top-five/ties text and lifetime-explanation paragraph; preserve event details, ranking rules and the remaining tie information.
- [x] Update regression coverage and verify type/privacy/test/build checks, desktop/mobile layout and portrait-A4 behaviour; deploy and confirm the requested text is absent live.
- [x] Move Event before the monthly form selectors and add a separator only when Event is enabled; update navigation regression tests and verify desktop/mobile behaviour.

Local and live verification pass: 63 tests, type/privacy/build checks, synthetic event states/ties/archive/print coverage, and the actual Christmas view at 1366, 390 and 320 pixels. Event and existing Awards still print on one portrait-A4 page. Safe desktop/mobile screenshots inspected; deployment succeeded and the requested copy is absent live. The owner's current event title and other configuration were preserved. Published Awards wording, all ranking rules, raw archives and the managed backend remain unchanged.

## Compact event details and form eligibility
- [x] Show only date-only HKT competition period, prize with winner count and eligible forms in the compact responsive Event details; make Ranking priority collapsible and remove its suffix.
- [x] Support the new eligibleForms export and legacy snapshots, verify responsive/keyboard/print states before release.

Local checks passed: 113 tests, type and privacy checks, production build, synthetic desktop/tablet/390px/320px layouts and portrait A4. The public reader accepts both the original and form-aware snapshots.

## Compact upcoming banner and standings update remark
- [x] Reduce the purple upcoming Event banner height and remove the update-schedule line in all states.
- [x] Place a small HKT last-updated remark above provisional standings; retain historical Awards timestamps and show an honest not-yet-updated state.
- [x] Verify synthetic desktop/tablet/phone/320px and portrait-A4 layouts and run checks before release.

119 tests, type/privacy checks, production build and synthetic browser verification pass. The banner is compact at all four widths; provisional timestamps are above the table and reflect the saved event update in HKT. Historical official Awards timestamps, all ranking/eligibility rules and existing portrait-A4 printing are unchanged.

## Compact public navigation
- [x] Reduce horizontal button padding and separator spacing; make monthly S1–S6 selectors circular while retaining labels, selection and scrolling.
- [x] Place Event before Leaderboards in the Awards menu only when an event is enabled.
- [x] Verify type/privacy/tests/build, keyboard navigation, desktop/tablet/390px/320px menus and portrait-A4 printing.
- [x] Use compact HKT competition dates on Event and Awards, omitting repeated months/years where unambiguous (e.g. 18-31 Dec 2026), and retain both months when needed.
- [x] Deploy and check the live menus, compact Event/Awards dates and portrait-A4 printing.

Local verification passed: 142 tests across 11 files, type/privacy checks, production build and complete synthetic Chromium verification at 1366, 768, 390 and 320 pixels. Form controls are centred 36px circles, other controls use 10px horizontal padding, row gaps are 4px and separators retain 6px actual space on each side. Both menus are narrower; Awards fits at 320px and the levels menu remains independently scrollable. Enter/Space/Tab, focus, routing/back history, event-enabled and legacy states, HKT date boundaries and compact printed periods pass. Safe desktop/phone navigation screenshots were inspected. No backend, ranking, schedule, data or stored award-window changes.

Pages deployment succeeded. Live verification at 1366, 768, 390 and 320 pixels confirmed circular form controls, compact gaps and padding, Event → Leaderboards → Awards order, keyboard selection/routing, compact dates matching the competition metadata and no page-level overflow. Actual Event and regular Awards print compact dates on one portrait-A4 sheet with menus hidden. No browser errors; no student rows were logged or retained in screenshots.

## Event More Details button — 12 December 2026
- [x] Accept the optional safe Event details URL while retaining legacy snapshot support.
- [x] Add a compact More Details button at the bottom right of the Event competition-details box; hide it when no link is configured and in print.
- [x] Verify synthetic URL safety, desktop/tablet/phone/320px placement, keyboard/link behaviour and portrait-A4 output with all type/privacy/test/build checks.
- [x] Deploy after the configurable Admin setting is live and verify the current Christmas link on the actual student site.
- [x] Change ranking-priority items 2 and 3 to First Attempted Words and All Attempted Words without changing criterion identifiers, ranking logic or table headings.

239 tests across 12 files, type/privacy checks and production build pass in the release checkout. Synthetic Chromium verification at 1366, 768, 390 and 320 pixels confirms exact bottom-right placement, 44px touch height, safe href/new-tab/no-opener behaviour, keyboard focus/activation, absent legacy/null/unsafe links and one portrait-A4 sheet with the button hidden. The button is Event-only; historical Awards and the existing three detail lines remain unchanged. Desktop and narrow-phone synthetic cards were visually inspected.

Pages deployment 48911588583 succeeded from fcd2109 after the configured Admin/backend release. Live checks at 1366, 768, 390 and 320px confirm the exact Christmas URL, bottom-right placement below the unchanged three detail lines, 44px touch height, separate-tab/no-opener protection, visible keyboard focus/activation and revised ranking-priority captions. The external article presents an automated-browser challenge; its Christmas content was independently verified by public fetch. Event and regular Awards still fit one portrait-A4 page; the button and menus are hidden in print. Existing compact navigation, Event-first Awards ordering, compact dates and routing pass at all four widths. Safe live Event card screenshots inspected; no overflow or browser errors.

## Compact inline Event More Details — 12 December 2026
- [x] Make More Details shorter and more compact, and move it to the right alongside Eligibility instead of reserving a separate row.
- [x] Preserve clear spacing, safe wrapping, keyboard focus, link safety, hidden/missing-link behaviour and portrait-A4 printing; add/update persistent regressions.
- [x] Run type/privacy/tests/build and synthetic responsive checks; inspect desktop and narrow-phone cards.
- [x] Deploy and verify the actual live Event layout.

Local verification: 242 tests across 12 files, type/privacy checks and production build pass in the identical source-only synthetic workspace. At normal text size the button is 32px tall and shares Eligibility's row at 1366, 768, 390 and 320px, with natural wrapping at the narrowest width. The synthetic card is approximately 132px high on desktop and 182px at 320px. Thirty-eight geometry cases cover non-consecutive eligibility, long text, enlarged text and zoom-equivalent reflow without Event-card overlap, clipping or scrollbars. Keyboard/link safety, absent and unsafe links, Event-only rendering and one-page portrait-A4 hiding pass. Safe desktop/320px cards inspected. At 320px with 200% root text, an independently verified pre-existing school-name header overflow remains outside this button change; the Event card stays contained and safely wraps. Admin and the configured Christmas URL are unchanged.

The actual release checkout also passed pnpm check/test/build (242 tests), privacy checks and git diff --check. Pages run 48914232786 deployed 947f278 successfully. Live checks at 1366, 768, 390 and 320px confirm a 32px button alongside Eligibility, with card heights 131.8, 131.8, 123.8 and 181.8px respectively; no overlaps or normal-size page overflow. Exact Christmas href, separate tab/no opener, keyboard focus/activation, revised priorities and one-page portrait-A4 hiding pass. Existing menus, routing, compact dates and regular Awards printing also pass at all four widths. Safe live cards inspected; no browser errors. No Admin, data, ranking or schedule changes.

## Equal Event detail spacing — 12 December 2026
- [x] Correct the measured extra text gap above Eligibility caused by vertical centring next to the 32px More Details button; keep the compact inline layout.
- [x] Add persistent equal-text-gap and top-alignment regressions, verify responsive/keyboard/portrait-A4 states and run type/privacy/tests/build.
- [x] Deploy and measure both actual live text gaps before finalising release records.

Diagnosis: the declared flex row gap was equal, but align-items:center moved the 22.5px Eligibility text down within the 32px button row. Live text gaps measured 10.39/15.14px on desktop and 8.80/13.55px at 390px. Top alignment removes that extra visual spacing while preserving the compact button and safe wrapping. All 243 tests, type/privacy checks and production build pass; permanent browser regressions now measure both rendered text gaps in all 38 geometry cases, plus missing-link states. Desktop/phone, keyboard, link safety and one-page portrait-A4 hiding pass; safe cards inspected. The previously documented extreme-text header limitation is unchanged.

Pages run 48915113656 deployed f33c141 successfully. Live text gaps are now 10.39/10.39px at 1366 and 768px, and 8.80/8.80px at 390 and 320px. The 32px More Details button remains safely alongside Eligibility; its exact Christmas href, keyboard focus/activation, new-tab/no-opener protection and print hiding pass. Safe live desktop/320px cards inspected. Existing compact menus, dates, routing and Event/regular Awards one-page portrait-A4 printing pass at all four widths with no browser errors. No backend, saved configuration, ranking, data or schedule changes.

## Event standings presentation — 19 December 2026
- [x] Fix the desktop header's left colour seam without changing ranking or winning-position logic.
- [x] Show the existing student group alongside class in provisional Event standings and published Event results; handle missing/long group values gracefully.
- [x] Align mobile metric labels and values using consistent readable label space, retaining the full metric names and responsive cards.
- [x] Add synthetic Vitest and browser regressions; run type/privacy/test/build checks and verify desktop/tablet/390px/320px, existing Event details/navigation and portrait-A4 printing.
- [x] Read the complete tracker, publish through the existing Pages workflow, and verify the actual live desktop/mobile Event presentation and preserved print behaviour.

Local checks pass: 264 public tests, type/privacy checks, production build and diff checks. The focused synthetic browser mode reproduces the old collapsed-border header seam and verifies the corrected orange pixels at the left edge. Desktop/tablet/390px/320px checks cover class/group display, absent/blank/long groups, preserved rankings/tie highlights, equal-height centred full-label areas and aligned values at normal and 150% root text. Existing detail gaps and compact navigation pass; published Event awards retain one portrait-A4 page with the group, while the ten-row provisional print remains complete. Synthetic desktop, phone and published-print images inspected. No student snapshot is committed.

Live verification on 19 December 2026 (HKT): Pages run 50420242680 successfully deployed 49709ac after the additive managed export was ready. The actual Event at 1366, 768, 390 and 320px shows all ten recorded groups and five provisional winning positions, with no page overflow. Header-only pixel checks confirm continuous orange fill; mobile card heights, label heights and value tops have zero alignment difference. Existing detail text gaps, More Details and the current Event menu state pass. The provisional print contains all ten student rows and groups on two portrait-A4 pages, matching the pre-change presentation on the same in-memory rows; existing regular Awards retain one portrait-A4 page. Navigation and More Details are hidden in print. Live PDFs were kept only in memory; no student rows, screenshots or generated snapshots were saved or committed. Ranking rules and owner settings are unchanged.

## Event desktop identity space — 19 December 2026
- [x] Remove the requested leading-ten/provisional remark while preserving the HKT update, published caption and extra-winning-ties notice with valid accessible descriptions.
- [x] Make the three desktop metric columns content-sized, giving the student identity flexible remaining space and keeping the provisional winner badge on the same flex line without clipping; preserve tablet/mobile and print rules.
- [x] Update synthetic Vitest/browser regressions; run type/privacy/tests/build checks and verify desktop, tablet, mobile and portrait-A4 states.
- [x] Read the full tracker, deploy through the existing Pages workflow and verify the actual live remark removal and inline desktop winner badges.

Local verification passes: 273 tests across 13 files, type/privacy checks, production build and diff checks. Synthetic Chromium checks at 1366, 1280 and 1024px confirm content-sized metric/rank columns and an expanded Student column (59.70%, 59.70% and 54.49% respectively versus the former 39%). Full metric headers and numbers remain unclipped; the longer-name English/Chinese/class/group fixture keeps its non-shrinking winner badge on the same flex line. Long/unbroken names/groups remain contained. The 768px fixed layout and 390/320px cards, including 150% mobile text, are preserved. The normal remark/caption is absent for empty, short and ten-entry lists; HKT/null/boundary updates, extra-winning-ties and published captions retain valid ARIA references. Header pixels, details/navigation and portrait-A4 prints pass: four published rows fit one page and all ten provisional rows remain complete on two pages. Synthetic desktop screenshots inspected; no backend or provider-data changes.

Live release verified on 19 December 2026 (HKT): Pages run 50422906712 deployed cd47ba2 successfully. The requested remark and its absent caption reference are removed. All five current provisional winner badges overlap the first identity line at 1366, 1280 and 1024px, with the Student column occupying 59.70%, 59.70% and 54.49% respectively. Metrics and student content are contained without page overflow. All ten class/group badges, header paint, detail spacing, More Details and current navigation remain intact; 768/390/320px layouts pass with zero mobile metric alignment differences. The complete ten-row provisional print remains two portrait-A4 pages and regular Awards remain one page, with navigation/link hidden. Managed health and anonymous Event management protection pass. No real student screenshots or PDFs were saved; no provider refresh, backend code, ranking, owner settings, schedules or historical results changed.

## Balanced Event desktop columns and banner — 19 December 2026
- [x] Fit Student to the measured identity/badge content instead of assigning all spare width; share remaining desktop space evenly between stats where possible, respecting full header/value minimum widths and bounded long text.
- [x] Keep Provisional winner on the same flex line; preserve tablet/mobile, header fill, accessibility, details and portrait-A4 rules.
- [x] Remove the two requested live-banner promotional lines without changing the event title, status or other states.
- [x] Add unit and synthetic browser regressions; run type/privacy/tests/build and check desktop resizing, mobile and published/provisional print.
- [x] Read the full tracker, deploy and verify the actual live balanced columns, inline badges and absent banner lines.

Local verification: 302 tests across 14 files, type/privacy checks, production build and diff checks pass. The allocator fits intrinsic identities, caps exceptional demand at 50% and shares remaining stats space equally above full header/value minima. The initial same-page resize regression exposed stale pixel widths; measuring the containing frame instead of the fixed table corrects it. Synthetic short and regular-long fixtures resize the same mounted table through 1366/1280/1024 → 768/390/320 → desktop, with variable cleanup/reapplication, genuine local-font loading and stable measured geometry. Full headers/numbers, inline badges, long/unbroken identities, recorded/legacy groups and zero overflow pass. The two live promotional lines and their nodes are absent, while title/status/kicker and upcoming/closed copy remain. Header paint, details/menu, mobile 150% alignment, conditional captions/ARIA and complete provisional/published portrait-A4 output pass; published four-row results remain one page. Synthetic desktop images inspected and temporary servers/workspaces removed. No backend or provider-data change; deployment remains pending.

Live balanced-column release: Pages run 50425540204 deployed 95e7942 successfully. Actual 1366/1280px Student width is 40.34% with no spare identity width and three equal 204px stats columns; at 1024px Student is 45.56% and stats are 170/157/157px, reserving the longer header minimum. All five current badges remain on the first identity line and all ten groups/full headers/numbers are contained. Both requested live-banner lines are absent. Header paint, captions/ARIA, details/menu, 768/390/320px and zero mobile metric alignment differences pass. Complete provisional print remains two portrait-A4 pages and regular Awards remain one; managed health and anonymous owner protection pass. No provider refresh, records or historical results changed.

## Compact Event banner trophy alignment — 19 December 2026
- [x] Centre the live banner trophy vertically after the promotional-copy removal, without increasing banner height or restoring removed text.
- [x] Check upcoming banners at desktop/tablet/mobile sizes and with wrapped titles; preserve their compact copy and existing responsive styling.
- [x] Add synthetic banner-position regressions; run type/privacy/tests/build, retain balanced standings and portrait-A4 behaviour, deploy and verify the actual live and clock-simulated upcoming banners.

Local trophy verification: 307 tests, type/privacy/build and diff checks pass. Forty-four synthetic banner cases cover short/wrapped titles, same-node desktop/tablet/mobile resizing and selected 150% mobile text. Live/upcoming orbit and trophy centres stay within 0.008px of their banner centre, with no vertical trophy clipping or overflow; temporary legacy offsets change banner height by 0px. Upcoming already uses the correct centring treatment, so its design is unchanged. Original closed offsets, decorative ARIA, live kicker, removed promotional nodes, upcoming no-standings behaviour and print hiding pass. The complete standings suite still passes balanced allocation, inline badges, resize/font handling, groups/header/ARIA/details and complete portrait-A4 outputs (published one page; provisional two). Synthetic banners inspected and temporary workspaces/server removed. The trophy deployment remains pending.

Live trophy release verified: Pages run 50427088434 deployed a8fd694 successfully. Actual live and clock-simulated upcoming banners at 1366/1280/1024/768/390/320px keep their trophies vertically centred within 0.008px and fully contained vertically; all twelve banner heights are exactly unchanged from the prior deployment. Upcoming already had correct centring and remains unchanged, including no premature standings. Safe banner-only images inspected; no student rows captured. Both promotional lines remain absent, and the live title/status/kicker remain. Balanced table geometry is unchanged (204/204/204px stats on larger desktops; 170/157/157px at 1024px), all five badges stay inline and all groups/full headers/values are contained. Mobile metric alignment, details/menu/header, complete two-page provisional and one-page regular Awards prints and managed health/anonymous owner protection pass. Records, rankings, settings, tokens, schedules and historical awards are unchanged.

## S1–S6 average attempted words marquee — 20 December 2026
- [x] Extend `PublicSiteSnapshot` types and strict `publicSnapshotContract.mjs` validation to accept optional allow-listed `leaderboard.formWordAverages` while remaining backward-compatible with legacy snapshots.
- [x] Build the responsive dark warm-espresso stock-ticker infinite marquee (`FormWordMarquee`) directly above the sticky button row on Leaderboards, Event, and Awards (scrolls with header, hidden in print).
- [x] Show pinned left label (`AVG WORDS` on sm+, icon + `AVG` on narrow phones), KSLO-orange form pill, comma-formatted integer word count, and coloured 1-dp delta (`▲ 0.2%`, `— 0.0%`, `▼ 0.2%`, or `—` when no baseline); pause on hover/focus; jump to the form’s Monthly Leaderboard when clicked and available, while keeping S6 visible even when its monthly tab is hidden.
- [x] Add Vitest and synthetic Chromium verification across desktop (1366px), tablet (768px), mobile (390px/320px), and portrait-A4 print; run `pnpm run check`, `pnpm run test`, `pnpm run build`, and `git diff --check`.
- [x] Deploy backward-compatible Pages reader, trigger final Pages build after backend emits live averages, and verify the live site at desktop/mobile widths and portrait-A4 print.

Release verified on 20 December 2026 (HKT): GitHub Pages deployment `50587095087` succeeded after the live `kslosmem.manus.space` export began serving real S1–S6 averages (`S1: 520`, `S2: 1,912`, `S3: 3,196`, `S4: 3,410`, `S5: 2,834`, `S6: 2,845`, baseline `—`). Live Chromium checks across `/`, `/event/`, and `/awards/` at 1366px, 768px, 390px, and 320px confirm exact header-to-nav placement, zero horizontal overflow, responsive `AVG WORDS`/`AVG` badge, continuous scroll, hover-pause, click-to-jump from Awards and Event to the clicked form’s Monthly Leaderboard, and one-page portrait-A4 Awards printing with the marquee hidden. Safe marquee-only screenshots inspected; zero browser errors.
