import { describe, expect, it } from 'vitest';
import { assertPublicEvent, assertPublicSnapshot } from './publicSnapshotContract.mjs';
import { syntheticEvent, syntheticSnapshot } from './event-fixtures';

describe('backward-compatible public snapshot event/privacy checks', () => {
  it('accepts legacy snapshots, disabled events, empty awards and the exact contract', () => {
    for (const data of [syntheticSnapshot(), syntheticSnapshot({ event: null, eventAwards: [] }), syntheticSnapshot({ event: syntheticEvent() }), syntheticSnapshot({ eventAwards: [syntheticEvent({ entries: [] })] })]) expect(() => assertPublicSnapshot(data)).not.toThrow();
  });
  it('rejects unexpected event and entry fields without leaking incoming values', () => {
    for (const field of ['enabled', 'status', 'published', 'reportLink', 'arbitrary']) {
      expect(() => assertPublicEvent({ ...syntheticEvent(), [field]: 'PRIVATE_SENTINEL' })).toThrow('Invalid event public fields.');
    }
    expect(() => assertPublicEvent({ ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], classNo: 'PRIVATE_SENTINEL' }] })).toThrow('Invalid event entry public fields.');
  });
  it.each(['userId', 'openId', 'email', 'accessToken', 'refreshToken', 'reportUrl', 'storageKey', 'rawSnapshotId', 'contentHash', 'password', 'TOKEN'])('rejects private field %s anywhere in a legacy or event snapshot', key => {
    const data = { ...syntheticSnapshot(), nested: [{ [key]: 'PRIVATE_SENTINEL' }] };
    try { assertPublicSnapshot(data); throw new Error('No validation error'); } catch (error) { expect(String(error)).toContain('Forbidden private field'); expect(String(error)).not.toContain('PRIVATE_SENTINEL'); }
  });
  it.each([{ winningPlaces: 0 }, { winningPlaces: 2.5 }, { startMs: NaN }, { updatedAt: Infinity }, { endMs: 0 }, { criteria: [] }, { criteria: ['retentionRate'] }, { criteria: ['allAttempted', 'allAttempted'] }, { entries: null }, { key: '' }])('rejects invalid event scalar/list contracts %#', extra => {
    expect(() => assertPublicEvent({ ...syntheticEvent(), ...extra })).toThrow();
  });
  it('rejects invalid entries, malformed awards arrays, duplicate publication keys and non-winner awards', () => {
    for (const extra of [{ rank: 0 }, { rank: 1.1 }, { firstAttempted: -1 }, { allAttempted: Infinity }, { class: 123 }]) expect(() => assertPublicEvent({ ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], ...extra }] })).toThrow();
    expect(() => assertPublicSnapshot({ ...syntheticSnapshot(), eventAwards: null })).toThrow('Invalid event awards.');
    const publication = syntheticEvent({ entries: [] });
    expect(() => assertPublicSnapshot(syntheticSnapshot({ eventAwards: [publication, publication] }))).toThrow('Duplicate event award keys.');
    expect(() => assertPublicSnapshot(syntheticSnapshot({ eventAwards: [syntheticEvent()] }))).toThrow('winners only');
  });
});

describe('eligible forms in legacy and future Pages snapshots', () => {
  it('accepts omitted legacy eligibility and explicit valid all-six/subset scope in enabled and published events', () => {
    for (const extra of [{}, { eligibleForms: [1, 2, 3, 4, 5, 6] }, { eligibleForms: [3, 1, 2, 5] }, { eligibleForms: [6] }]) {
      const event = syntheticEvent({ ...extra, entries: [] });
      expect(() => assertPublicSnapshot(syntheticSnapshot({ event, eventAwards: [event] }))).not.toThrow();
    }
  });
  it.each([null, [], [1, 1], [0], [7], [-1], [1.5], ['1'], [NaN], [Infinity], 'all', {}, undefined])('rejects invalid present eligibility %#, including explicit undefined rather than treating it as legacy', eligibleForms => {
    expect(() => assertPublicEvent({ ...syntheticEvent(), eligibleForms })).toThrow('Invalid event eligible forms.');
    expect(() => assertPublicSnapshot({ ...syntheticSnapshot(), eventAwards: [{ ...syntheticEvent({ entries: [] }), eligibleForms }] })).toThrow('Invalid event eligible forms.');
  });
  it('still rejects unknown keys and private fields on extended events without leaking values or incoming key names', () => {
    for (const field of ['eligibleForm', 'eligibleFormLabels', 'formScope', 'PRIVATE_FIELD_SENTINEL']) {
      try {
        assertPublicEvent({ ...syntheticEvent({ eligibleForms: [1, 3] }), [field]: 'PRIVATE_VALUE_SENTINEL' });
        throw new Error('No validation error');
      } catch (error) {
        expect(String(error)).toContain('Invalid event public fields.');
        expect(String(error)).not.toContain(field); expect(String(error)).not.toContain('PRIVATE_VALUE_SENTINEL');
      }
    }
    expect(() => assertPublicSnapshot(syntheticSnapshot({ event: { ...syntheticEvent({ eligibleForms: [1] }), token: 'PRIVATE_VALUE_SENTINEL' } as never }))).toThrow('Forbidden private field');
  });
});

describe('explicit event eligibility defence in depth', () => {
  it('accepts eligible one-digit class prefixes and never derives eligibility from present entries', () => {
    const entries = ['1A', '3D', '5B'].map((className, index) => ({ ...syntheticEvent().entries[0], rank: index + 1, class: className }));
    const event = syntheticEvent({ eligibleForms: [1, 3, 5], entries });
    expect(() => assertPublicEvent(event)).not.toThrow();
    expect(() => assertPublicSnapshot(syntheticSnapshot({ event, eventAwards: [event] }))).not.toThrow();
  });
  it.each(['2A', '4B', '6D', '7A', '10A', '12D', 'S1A', '', '01A'])('rejects excluded/invalid explicit class prefix %# in live and published events without leaking its value', className => {
    const event = syntheticEvent({ eligibleForms: [1, 3, 5], entries: [{ ...syntheticEvent().entries[0], class: className, eName: 'PRIVATE_VALUE_SENTINEL' }] });
    for (const data of [syntheticSnapshot({ event }), syntheticSnapshot({ eventAwards: [event] })]) {
      try { assertPublicSnapshot(data); throw new Error('No validation error'); } catch (error) {
        expect(String(error)).toContain('Invalid event entry eligibility.');
        expect(String(error)).not.toContain('PRIVATE_VALUE_SENTINEL');
      }
    }
  });
  it('does not add a class-prefix restriction to legacy omitted-eligibility snapshots', () => {
    const event = syntheticEvent({ entries: [{ ...syntheticEvent().entries[0], class: 'S1A' }] });
    expect(() => assertPublicSnapshot(syntheticSnapshot({ event, eventAwards: [event] }))).not.toThrow();
  });
});

describe('optional recorded Event groups', () => {
  it.each([{}, { group: '2A-G1' }, { group: '' }, { group: '  2A-G1  ' }])('accepts current and legacy groups without mutating active/published records %#', extra => {
    const event = syntheticEvent({ entries: [{ ...syntheticEvent().entries[0], ...extra }] });
    const data = syntheticSnapshot({ event, eventAwards: [event] });
    const before = JSON.stringify(data);
    expect(() => assertPublicSnapshot(data)).not.toThrow();
    expect(JSON.stringify(data)).toBe(before);
  });
  it.each([null, undefined, 42, {}, [], true])('rejects malformed present groups in active/published entries %# without leaking values', group => {
    const event = { ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], group, eName: 'PRIVATE_SENTINEL' }] };
    for (const data of [{ ...syntheticSnapshot(), event }, { ...syntheticSnapshot(), eventAwards: [event] }]) {
      try { assertPublicSnapshot(data); throw new Error('Expected rejection'); }
      catch (error) { expect(String(error)).toContain('Invalid event entry group.'); expect(String(error)).not.toContain('PRIVATE_SENTINEL'); }
    }
  });
  it('still rejects unrelated/private fields even when a valid group is present', () => {
    for (const extra of [{ classNo: 'PRIVATE_SENTINEL' }, { unexpected: 'PRIVATE_SENTINEL' }]) {
      const event = { ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], group: '2A-G1', ...extra }] };
      expect(() => assertPublicEvent(event)).toThrow('Invalid event entry public fields.');
    }
    const event = { ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], group: '2A-G1', userId: 'PRIVATE_SENTINEL' }] };
    expect(() => assertPublicSnapshot({ ...syntheticSnapshot(), event })).toThrow('Forbidden private field');
  });
});

describe('optional formWordAverages contract', () => {
  const valid = [
    { form: '1' as const, averageWords: 862, changePercent: 0.2 },
    { form: '2' as const, averageWords: 1284, changePercent: 0 },
    { form: '3' as const, averageWords: 1640, changePercent: -0.3 },
    { form: '6' as const, averageWords: 0, changePercent: null },
  ];
  it('accepts omitted legacy snapshots and valid allow-listed formWordAverages', () => {
    expect(() => assertPublicSnapshot(syntheticSnapshot())).not.toThrow();
    const data = syntheticSnapshot();
    expect(() => assertPublicSnapshot({ ...data, leaderboard: { ...data.leaderboard, formWordAverages: [] } })).not.toThrow();
    expect(() => assertPublicSnapshot({ ...data, leaderboard: { ...data.leaderboard, formWordAverages: valid } })).not.toThrow();
  });
  it('rejects extra/private fields, invalid forms, duplicates and malformed metrics without leaking values', () => {
    const base = syntheticSnapshot();
    const wrap = (formWordAverages: unknown) => ({ ...base, leaderboard: { ...base.leaderboard, formWordAverages } });
    for (const invalid of [
      null,
      'bad',
      [{ form: '1', averageWords: 100, changePercent: 0.1, studentCount: 120 }],
      [{ form: '7', averageWords: 100, changePercent: 0.1 }],
      [{ form: 1, averageWords: 100, changePercent: 0.1 }],
      [{ form: '1', averageWords: 100, changePercent: 0.1 }, { form: '1', averageWords: 120, changePercent: 0.2 }],
      [{ form: '1', averageWords: -1, changePercent: 0.1 }],
      [{ form: '1', averageWords: 10.5, changePercent: 0.1 }],
      [{ form: '1', averageWords: 100, changePercent: NaN }],
      [{ form: '1', averageWords: 100, changePercent: Infinity }],
      [{ form: '1', averageWords: 100, changePercent: '0.2' }],
    ]) {
      expect(() => assertPublicSnapshot(wrap(invalid))).toThrow();
    }
    try {
      assertPublicSnapshot(wrap([{ form: '1', averageWords: 100, changePercent: 0.1, userId: 'PRIVATE_SENTINEL' }]));
      throw new Error('Expected rejection');
    } catch (error) {
      expect(String(error)).toContain('Forbidden private field');
      expect(String(error)).not.toContain('PRIVATE_SENTINEL');
    }
  });
});
