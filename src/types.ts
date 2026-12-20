export type LeaderboardEntryDTO = {
  rank: number;
  class: string;
  group: string;
  eName: string;
  cName: string;
  classNo: string;
  exerciseDone: number;
  daysWithExerciseDone: number;
  firstAttempted: number;
  allAttempted: number;
  retentionRate: string;
  rankChange: number | null;
};

export type BoardKind = "monthly" | "annual" | "wordsmith";

export type LeaderboardDTO = {
  boardKey: string;
  kind: BoardKind;
  form: string | null;
  title: string;
  period: string | null;
  reportTime: string | null;
  fetchedAt: number | null;
  entries: LeaderboardEntryDTO[];
};

export type LeaderboardMeta = {
  availableBoards: string[];
  s6Visible: boolean;
  lastUpdated: number | null;
};

export type FormWordAverageDTO = {
  form: "1" | "2" | "3" | "4" | "5" | "6";
  averageWords: number;
  changePercent: number | null;
};

export type AwardType = "monthly" | "annual" | "s6final";

export type EventCriterion = "daysWithExerciseDone" | "firstAttempted" | "allAttempted";
export type EventEntry = {
  rank: number;
  class: string;
  /** Absent in older saved Event generations. */
  group?: string;
  eName: string;
  cName: string;
  daysWithExerciseDone: number;
  firstAttempted: number;
  allAttempted: number;
};
export type PublicEvent = {
  key: string;
  title: string;
  startMs: number;
  endMs: number;
  prize: string;
  winningPlaces: number;
  criteria: EventCriterion[];
  /** Legacy omission means all six forms; present values are validated, never inferred from winners. */
  eligibleForms?: number[];
  /** Optional public HTTP(S) link; legacy omission/null renders no details button. */
  detailsUrl?: string | null;
  updatedAt: number | null;
  entries: EventEntry[];
  schoolYear: string;
};

export type AwardWinnerDTO = {
  rank: number;
  form: string;
  class: string;
  group: string;
  eName: string;
  cName: string;
  classNo: string;
  exerciseDone: number;
  daysWithExerciseDone: number;
  firstAttempted: number;
  allAttempted: number;
  prize: string;
};

export type AwardListDTO = {
  awardType: "vocab" | "annual" | "wordsmith";
  formScope: string;
  winners: AwardWinnerDTO[];
  status: "success" | "error";
  message: string | null;
  generatedAt: number | null;
};

export type AwardPeriodDTO = {
  periodKey: string;
  type: AwardType;
  label: string;
  schoolYear: string;
  startMs: number;
  endMs: number;
  annualStartMs: number | null;
  minDays: number;
  minFirstAttempted: number;
  prizeText: string | null;
  published: boolean;
  showS6: boolean;
  hasGeneratedResults: boolean;
  latestGeneratedAt: number | null;
};

/** UI-only wrapper; the exported PublicEvent has no additional fields. */
export type EventAwardPeriod = {
  periodKey: string;
  type: "event";
  label: string;
  schoolYear: string;
  startMs: number;
  endMs: number;
  published: true;
  event: PublicEvent;
};
export type SelectableAwardPeriod = AwardPeriodDTO | EventAwardPeriod;

export type PublicSiteSnapshot = {
  version: 1;
  generatedAt: number;
  leaderboard: {
    meta: LeaderboardMeta;
    boards: LeaderboardDTO[];
    /** Absent in older snapshots; S1–S6 averages of all attempted words. */
    formWordAverages?: FormWordAverageDTO[];
  };
  awards: {
    periods: AwardPeriodDTO[];
    winnersByPeriod: Record<string, AwardListDTO[]>;
  };
  /** Absent in legacy snapshots; null means no event is enabled. */
  event?: PublicEvent | null;
  /** Only explicitly published results/winners, never drafts. */
  eventAwards?: PublicEvent[];
};
