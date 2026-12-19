import { describe, expect, it } from 'vitest';
import { allocateEventTableColumns, type EventTableColumns } from './eventTableLayout';

const values = (columns: EventTableColumns) => [columns.rank, columns.student, ...columns.metrics];
function expectBudget(columns: EventTableColumns, width: number) {
  for (const value of values(columns)) {
    expect(Number.isFinite(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }
  expect(values(columns).reduce((sum, value) => sum + value, 0)).toBeCloseTo(width, 8);
  expect(columns.student).toBeLessThanOrEqual(width * .5);
}

describe('balanced Event desktop column allocation', () => {
  it('fits Student to its measured identity instead of assigning it spare table width', () => {
    const columns = allocateEventTableColumns(1000, 50, 300, [180, 120, 110]);
    expect(columns.rank).toBe(50);
    expect(columns.student).toBe(300);
    for (const metric of columns.metrics) expect(metric).toBeCloseTo(650 / 3, 8);
    expectBudget(columns, 1000);
  });
  it('gives short identities exactly their wanted width and all stats equal width when minima allow', () => {
    const columns = allocateEventTableColumns(1200, 60, 180, [200, 120, 110]);
    expect(columns).toEqual({ rank: 60, student: 180, metrics: [320, 320, 320] });
    expectBudget(columns, 1200);
  });
  it.each([
    [[260, 110, 100], [260, 170, 170]],
    [[110, 260, 100], [170, 260, 170]],
    [[110, 100, 260], [170, 170, 260]],
    [[300, 210, 50], [300, 210, 90]],
  ] as const)('holds longer intrinsic minima while equalising the other stats (%j)', (minima, expected) => {
    const columns = allocateEventTableColumns(1000, 50, 350, minima);
    expect(columns.student).toBe(350);
    expect(columns.metrics).toEqual(expected);
    expectBudget(columns, 1000);
  });
  it.each([501, 1e9, Number.MAX_VALUE])('caps extreme Student demand at 50%% without wasting remaining stats space (%s)', wanted => {
    const columns = allocateEventTableColumns(1000, 50, wanted, [100, 100, 100]);
    expect(columns).toEqual({ rank: 50, student: 500, metrics: [150, 150, 150] });
    expectBudget(columns, 1000);
  });
  it('reduces Student before sacrificing full metric minimums when space is constrained', () => {
    const columns = allocateEventTableColumns(700, 50, 350, [250, 120, 110]);
    expect(columns).toEqual({ rank: 50, student: 170, metrics: [250, 120, 110] });
    expectBudget(columns, 700);
  });
  it('preserves all minima exactly when they exhaust the rank-adjusted budget', () => {
    const columns = allocateEventTableColumns(530, 50, 300, [250, 120, 110]);
    expect(columns).toEqual({ rank: 50, student: 0, metrics: [250, 120, 110] });
    expectBudget(columns, 530);
  });
  it('only proportionally scales metric minima after Student reaches zero and fitting is impossible', () => {
    const columns = allocateEventTableColumns(300, 60, 100, [200, 100, 100]);
    expect(columns).toEqual({ rank: 60, student: 0, metrics: [120, 60, 60] });
    expectBudget(columns, 300);
  });
  it('responds to resizing and changed measurements without retaining an earlier allocation', () => {
    const minima = [200, 120, 100] as const;
    const wide = allocateEventTableColumns(1200, 50, 300, minima);
    const narrow = allocateEventTableColumns(700, 50, 300, minima);
    expect(wide.student).toBe(300); expect(narrow.student).toBe(230);
    expect(narrow.metrics).toEqual(minima);
    expect(allocateEventTableColumns(1200, 50, 300, minima)).toEqual(wide);
    const newIdentity = allocateEventTableColumns(1200, 50, 220, minima);
    expect(newIdentity.student).toBe(220);
    expect(newIdentity.metrics[0]).toBeGreaterThan(wide.metrics[0]);
    const newHeader = allocateEventTableColumns(1200, 50, 300, [450, 120, 100]);
    expect(newHeader.metrics).toEqual([450, 200, 200]);
    expect(minima).toEqual([200, 120, 100]);
    for (const [columns, width] of [[wide, 1200], [narrow, 700], [newIdentity, 1200], [newHeader, 1200]] as const) expectBudget(columns, width);
  });
  it.each([0, -1, NaN, Infinity, -Infinity])('sanitises invalid/non-positive widths without NaN or negative columns (%s)', width => {
    expect(allocateEventTableColumns(width, 50, 300, [200, 120, 110])).toEqual({ rank: 0, student: 0, metrics: [0, 0, 0] });
  });
  it.each([NaN, Infinity, -Infinity, -10])('sanitises each invalid measurement independently (%s)', invalid => {
    const columns = allocateEventTableColumns(600, invalid, invalid, [invalid, 100, invalid]);
    expect(columns).toEqual({ rank: 0, student: 0, metrics: [200, 200, 200] });
    expectBudget(columns, 600);
  });
  it.each([0, .001, 1, 49])('keeps zero/tiny budgets finite and reserves only available rank width (%s)', width => {
    const columns = allocateEventTableColumns(width, 50, 300, [200, 120, 110]);
    expect(columns).toEqual({ rank: width, student: 0, metrics: [0, 0, 0] });
    expectBudget(columns, width);
  });
  it('water-fills zero minima and tiny positive budgets rather than dividing by zero', () => {
    const columns = allocateEventTableColumns(.001, 0, 0, [0, 0, 0]);
    expect(columns.student).toBe(0);
    for (const metric of columns.metrics) expect(metric / .001).toBeCloseTo(1 / 3, 8);
    expectBudget(columns, .001);
    const constrained = allocateEventTableColumns(.001, 0, 100, [200, 100, 100]);
    expect(constrained.student).toBe(0);
    expect(constrained.metrics).toEqual([.0005, .00025, .00025]);
    expectBudget(constrained, .001);
  });
  it('honours the total width budget and every minimum over varied feasible inputs', () => {
    for (const width of [500, 768, 1024, 1280, 1366, 2000]) {
      for (const wanted of [0, 100, 300, 1e6]) {
        for (const minima of [[80, 80, 80], [250, 120, 110], [50, 300, 130]] as const) {
          const columns = allocateEventTableColumns(width, 50, wanted, minima);
          expectBudget(columns, width);
          expect(columns.rank).toBe(50);
          expect(columns.student).toBeLessThanOrEqual(wanted);
          const total = minima.reduce<number>((sum, minimum) => sum + minimum, 0);
          if (width - 50 >= total) {
            minima.forEach((minimum, index) => expect(columns.metrics[index]).toBeGreaterThanOrEqual(minimum));
            const expanded = columns.metrics.filter((value, index) => value > minima[index] + 1e-8);
            if (expanded.length) for (const value of expanded) expect(value).toBeCloseTo(expanded[0], 8);
          } else {
            expect(columns.student).toBe(0);
            minima.forEach((minimum, index) => expect(columns.metrics[index]).toBeCloseTo(minimum * (width - 50) / total, 8));
          }
        }
      }
    }
  });
});
