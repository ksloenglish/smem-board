export type WordAverageDelta = {
  direction: "up" | "down" | "flat" | "none";
  text: string;
  ariaText: string;
};

/**
 * Format rounded integer average word count with thousands commas (en-GB).
 */
export function formatAverageWordCount(averageWords: number): { value: string; unit: string } {
  const safe = Number.isFinite(averageWords) ? Math.max(0, Math.round(averageWords)) : 0;
  return {
    value: safe.toLocaleString("en-GB"),
    unit: safe === 1 ? "Word" : "Words",
  };
}

/**
 * Format 1-decimal-place percentage change vs the previous refresh.
 * - Positive (>= +0.05%): "▲ 0.2%"
 * - Flat / zero-rounded: "— 0.0%"
 * - Negative (<= -0.05%): "▼ 0.2%"
 * - Missing baseline (null): "—"
 */
export function formatWordAverageDelta(changePercent: number | null): WordAverageDelta {
  if (changePercent === null || !Number.isFinite(changePercent)) {
    return { direction: "none", text: "—", ariaText: "no previous update for comparison" };
  }
  const rounded = Math.round(changePercent * 10) / 10;
  const clean = rounded === 0 ? 0 : rounded;
  if (clean > 0) {
    const mag = clean.toFixed(1);
    return { direction: "up", text: `▲ ${mag}%`, ariaText: `up ${mag} percent from previous update` };
  }
  if (clean < 0) {
    const mag = Math.abs(clean).toFixed(1);
    return { direction: "down", text: `▼ ${mag}%`, ariaText: `down ${mag} percent from previous update` };
  }
  return { direction: "flat", text: "— 0.0%", ariaText: "unchanged at 0.0 percent from previous update" };
}
