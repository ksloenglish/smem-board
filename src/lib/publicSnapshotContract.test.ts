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
    expect(() => assertPublicEvent({ ...syntheticEvent(), entries: [{ ...syntheticEvent().entries[0], group: 'PRIVATE_SENTINEL' }] })).toThrow('Invalid event entry public fields.');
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
