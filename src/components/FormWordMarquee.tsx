import type { CSSProperties } from "react";
import { TrendingUp } from "lucide-react";
import type { FormWordAverageDTO } from "../types";
import { cn } from "../lib/utils";
import { formatAverageWordCount, formatWordAverageDelta } from "../lib/formWordAverages";

export function FormWordMarquee({
  averages,
  availableBoards,
  onSelectForm,
}: {
  averages?: FormWordAverageDTO[];
  availableBoards: string[];
  onSelectForm?: (form: string) => void;
}) {
  if (!averages || averages.length === 0) return null;

  const available = new Set(availableBoards);
  // Two repeats per half-track guarantee seamless coverage even on ultra-wide monitors.
  const durationSeconds = Math.max(24, averages.length * 8);

  const renderPass = (isPrimary: boolean, passKey: string) => (
    <div key={passKey} className="flex shrink-0 items-center" aria-hidden={isPrimary ? undefined : true}>
      {averages.map(item => {
        const words = formatAverageWordCount(item.averageWords);
        const delta = formatWordAverageDelta(item.changePercent);
        const boardKey = `monthly-${item.form}`;
        const canSelect = Boolean(onSelectForm && available.has(boardKey));
        const ariaLabel = `Form S${item.form}: average ${words.value} ${words.unit.toLowerCase()}, ${delta.ariaText}${canSelect ? ". Open S" + item.form + " monthly leaderboard" : ""}`;

        const content = (
          <>
            <span className="inline-flex h-5 min-w-[1.65rem] items-center justify-center rounded bg-brand-strong px-1.5 text-[11px] font-extrabold leading-none tracking-wide text-white shadow-xs">
              S{item.form}
            </span>
            <span className="inline-flex items-baseline gap-1 text-[13px] leading-none">
              <span className="font-bold tabular-nums text-white">{words.value}</span>
              <span className="text-[11.5px] font-medium text-amber-100/75">{words.unit}</span>
            </span>
            <span
              className={cn(
                "inline-flex items-center rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold leading-none tabular-nums",
                delta.direction === "up" && "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25",
                delta.direction === "down" && "bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/25",
                (delta.direction === "flat" || delta.direction === "none") && "bg-white/8 text-amber-100/70 ring-1 ring-white/10"
              )}
            >
              {delta.text}
            </span>
          </>
        );

        return (
          <div key={`${passKey}-${item.form}`} className="flex shrink-0 items-center">
            {canSelect ? (
              <button
                type="button"
                onClick={() => onSelectForm?.(item.form)}
                tabIndex={isPrimary ? 0 : -1}
                aria-label={isPrimary ? ariaLabel : undefined}
                className="word-ticker-item inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1 text-left transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400"
              >
                {content}
              </button>
            ) : (
              <span
                aria-label={isPrimary ? ariaLabel : undefined}
                className="word-ticker-item inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1"
              >
                {content}
              </span>
            )}
            <span aria-hidden="true" className="mx-1.5 select-none text-[10px] text-amber-300/35 sm:mx-2">
              •
            </span>
          </div>
        );
      })}
    </div>
  );

  return (
    <section
      aria-label="Average attempted words by form"
      className="no-print word-ticker border-t border-white/10 border-b border-amber-500/30 text-white"
    >
      <div className="container mx-auto flex h-10 max-w-6xl items-center px-4">
        <div
          className="word-ticker-label flex shrink-0 items-center gap-1.5 border-r border-amber-200/15 pr-2.5 sm:pr-3.5"
          title="Average all attempted words per student across each form, compared with the previous leaderboard update"
        >
          <TrendingUp aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="text-[11px] font-bold uppercase tracking-[0.13em] text-amber-200/95 sm:hidden">AVG</span>
          <span className="hidden text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200/95 sm:inline">AVG WORDS</span>
        </div>

        <div className="word-ticker-viewport relative flex-1 overflow-hidden">
          <div
            className="word-ticker-track flex w-max items-center"
            style={{ "--ticker-duration": `${durationSeconds}s` } as CSSProperties}
          >
            <div className="flex shrink-0 items-center">
              {renderPass(true, "h0-r0")}
              {renderPass(false, "h0-r1")}
            </div>
            <div className="flex shrink-0 items-center" aria-hidden="true">
              {renderPass(false, "h1-r0")}
              {renderPass(false, "h1-r1")}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
