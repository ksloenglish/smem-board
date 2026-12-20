import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AwardsPage } from "../AwardsPage";
import { LeaderboardPage } from "../LeaderboardPage";
import { FormWordMarquee } from "../components/FormWordMarquee";
import type { FormWordAverageDTO, PublicSiteSnapshot } from "../types";
import { syntheticEvent, syntheticSnapshot } from "./event-fixtures";
import { formatAverageWordCount, formatWordAverageDelta } from "./formWordAverages";

const sampleAverages: FormWordAverageDTO[] = [
  { form: "1", averageWords: 862, changePercent: 0.2 },
  { form: "2", averageWords: 1284, changePercent: 0 },
  { form: "3", averageWords: 1640, changePercent: -0.3 },
  { form: "4", averageWords: 2015, changePercent: null },
  { form: "5", averageWords: 2490, changePercent: 1.5 },
  { form: "6", averageWords: 3120, changePercent: 0.4 },
];

function snapshotWithAverages(averages?: FormWordAverageDTO[], includeS6Board = false): PublicSiteSnapshot {
  const base = syntheticSnapshot({ event: syntheticEvent() });
  const availableBoards = [
    "monthly-1", "monthly-2", "monthly-3", "monthly-4", "monthly-5",
    ...(includeS6Board ? ["monthly-6"] : []),
    "annual", "wordsmith",
  ];
  return {
    ...base,
    leaderboard: {
      ...base.leaderboard,
      meta: { availableBoards, s6Visible: includeS6Board, lastUpdated: null },
      ...(averages !== undefined ? { formWordAverages: averages } : {}),
    },
  };
}

describe("form word average formatting", () => {
  it("formats word counts with en-GB thousands commas and singular/plural unit", () => {
    expect(formatAverageWordCount(0)).toEqual({ value: "0", unit: "Words" });
    expect(formatAverageWordCount(1)).toEqual({ value: "1", unit: "Word" });
    expect(formatAverageWordCount(862)).toEqual({ value: "862", unit: "Words" });
    expect(formatAverageWordCount(1284)).toEqual({ value: "1,284", unit: "Words" });
  });

  it("formats positive, flat, negative and missing deltas to one decimal place", () => {
    expect(formatWordAverageDelta(0.2)).toMatchObject({ direction: "up", text: "▲ 0.2%" });
    expect(formatWordAverageDelta(0)).toMatchObject({ direction: "flat", text: "— 0.0%" });
    expect(formatWordAverageDelta(0.04)).toMatchObject({ direction: "flat", text: "— 0.0%" });
    expect(formatWordAverageDelta(-0.04)).toMatchObject({ direction: "flat", text: "— 0.0%" });
    expect(formatWordAverageDelta(-0.24)).toMatchObject({ direction: "down", text: "▼ 0.2%" });
    expect(formatWordAverageDelta(null)).toMatchObject({ direction: "none", text: "—" });
  });
});

describe("FormWordMarquee placement, visibility and accessibility", () => {
  it.each([
    ["Leaderboards", (s: PublicSiteSnapshot) => renderToStaticMarkup(<LeaderboardPage snapshot={s} onAwards={() => {}} />)],
    ["Event", (s: PublicSiteSnapshot) => renderToStaticMarkup(<LeaderboardPage snapshot={s} onAwards={() => {}} eventActive nowMs={syntheticEvent().startMs} />)],
    ["Awards", (s: PublicSiteSnapshot) => renderToStaticMarkup(<AwardsPage snapshot={s} onHome={() => {}} onSelectForm={() => {}} />)],
  ])("places the non-printable marquee directly between header and nav on %s", (_name, render) => {
    const html = render(snapshotWithAverages(sampleAverages, false));
    const headerEnd = html.indexOf("</header>");
    const tickerStart = html.indexOf('aria-label="Average attempted words by form"');
    const navStart = html.indexOf("<nav");
    expect(headerEnd).toBeGreaterThan(-1);
    expect(tickerStart).toBeGreaterThan(headerEnd);
    expect(navStart).toBeGreaterThan(tickerStart);
    expect(html).toContain('class="no-print word-ticker');
    expect(html).toContain(">AVG</span>");
    expect(html).toContain(">AVG WORDS</span>");
    expect(html).toContain("862");
    expect(html).toContain("1,284");
    expect(html).toContain("▲ 0.2%");
    expect(html).toContain("— 0.0%");
    expect(html).toContain("▼ 0.3%");
  });

  it("omits the marquee cleanly on legacy snapshots or empty average lists", () => {
    for (const averages of [undefined, [] as FormWordAverageDTO[]]) {
      const html = renderToStaticMarkup(<LeaderboardPage snapshot={snapshotWithAverages(averages)} onAwards={() => {}} />);
      expect(html).not.toContain("word-ticker");
    }
  });

  it("shows S6 even when S6 monthly board is hidden, keeping only available forms clickable and avoiding duplicate tab stops", () => {
    const html = renderToStaticMarkup(
      <FormWordMarquee
        averages={sampleAverages}
        availableBoards={["monthly-1", "monthly-2", "monthly-3", "monthly-4", "monthly-5", "annual", "wordsmith"]}
        onSelectForm={() => {}}
      />
    );
    // All six forms appear, including S6.
    for (const label of ["S1", "S2", "S3", "S4", "S5", "S6"]) {
      expect(html).toContain(`>${label}</span>`);
    }
    // Exactly 5 primary focusable buttons (S1-S5) have tabindex="0"; S6 is a span, not a button.
    const primaryButtons = html.match(/<button\b[^>]*tabindex="0"[^>]*>/g) ?? [];
    expect(primaryButtons).toHaveLength(5);
    expect(html).not.toContain("Open S6 monthly leaderboard");
    expect(html).toContain('aria-label="Form S6: average 3,120 words, up 0.4 percent from previous update"');
    // Duplicate passes keep tabindex="-1" so keyboard Tab does not repeat items.
    const duplicateButtons = html.match(/<button\b[^>]*tabindex="-1"[^>]*>/g) ?? [];
    expect(duplicateButtons).toHaveLength(15);
  });
});
