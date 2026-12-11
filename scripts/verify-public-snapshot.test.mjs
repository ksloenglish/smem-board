import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const event = extra => ({
  key: 'synthetic-verifier-event', title: 'Synthetic verifier event',
  startMs: 1, endMs: 2, prize: 'Synthetic prize', winningPlaces: 5,
  criteria: ['daysWithExerciseDone', 'firstAttempted', 'allAttempted'],
  updatedAt: null, entries: [], schoolYear: '2026-27', ...extra,
});
const snapshot = extra => ({
  version: 1, generatedAt: 3,
  leaderboard: { meta: { availableBoards: [], s6Visible: false, lastUpdated: null }, boards: [] },
  awards: { periods: [], winnersByPeriod: {} }, ...extra,
});

async function verifySynthetic(data) {
  // The real ignored snapshot is never opened or overwritten.
  const root = await mkdtemp(join(tmpdir(), 'smem-pages-verifier-'));
  try {
    await Promise.all(['scripts', 'src/lib', 'src/generated'].map(path => mkdir(join(root, path), { recursive: true })));
    await copyFile(new URL('./verify-public-snapshot.mjs', import.meta.url), join(root, 'scripts/verify-public-snapshot.mjs'));
    await copyFile(new URL('../src/lib/publicSnapshotContract.mjs', import.meta.url), join(root, 'src/lib/publicSnapshotContract.mjs'));
    await writeFile(join(root, 'src/generated/public-data.json'), JSON.stringify(data));
    return spawnSync(process.execPath, [join(root, 'scripts/verify-public-snapshot.mjs')], { encoding: 'utf8' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe('Pages build snapshot verifier compatibility', () => {
  it('runs unchanged for legacy no-event and legacy omitted-eligibility event snapshots', async () => {
    for (const data of [snapshot(), snapshot({ event: event(), eventAwards: [event()] })]) {
      const result = await verifySynthetic(data);
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe('Public snapshot privacy contract passed.');
    }
  });
  it('runs for future all-six and historical subset event snapshots', async () => {
    const result = await verifySynthetic(snapshot({ event: event({ eligibleForms: [1, 2, 3, 4, 5, 6] }), eventAwards: [event({ eligibleForms: [1, 2, 3, 5] })] }));
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe('Public snapshot privacy contract passed.');
  });
  it.each([null, [], [1, 1], [7], ['PRIVATE_VALUE_SENTINEL']])('fails closed for invalid future eligibility %# without logging its values', async eligibleForms => {
    const result = await verifySynthetic(snapshot({ event: event({ eligibleForms }) }));
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Invalid event eligible forms.');
    expect(result.stderr).not.toContain('PRIVATE_VALUE_SENTINEL');
  });
  it('continues to reject unknown event keys and private fields on future snapshots', async () => {
    for (const [extra, message] of [[{ UNKNOWN_FIELD_SENTINEL: 'PRIVATE_VALUE_SENTINEL' }, 'Invalid event public fields.'], [{ token: 'PRIVATE_VALUE_SENTINEL' }, 'Forbidden private field in public snapshot.']]) {
      const result = await verifySynthetic(snapshot({ event: event({ eligibleForms: [1, 3], ...extra }) }));
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain(message);
      expect(result.stderr).not.toContain('PRIVATE_VALUE_SENTINEL');
      expect(result.stderr).not.toContain('UNKNOWN_FIELD_SENTINEL');
    }
  });
});

describe('Pages verifier rejects excluded event entries', () => {
  const entry = className => ({ rank: 1, class: className, eName: 'PRIVATE_VALUE_SENTINEL', cName: '', daysWithExerciseDone: 1, firstAttempted: 1, allAttempted: 1 });
  it.each(['2A', '4D', '6B', '7A', '10A', '12A'])('fails the build for excluded/invalid class prefix %# in enabled and published events', async className => {
    const scoped = event({ eligibleForms: [1, 3, 5], entries: [entry(className)] });
    for (const data of [snapshot({ event: scoped }), snapshot({ eventAwards: [scoped] })]) {
      const result = await verifySynthetic(data);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Invalid event entry eligibility.');
      expect(result.stderr).not.toContain('PRIVATE_VALUE_SENTINEL');
    }
  });
  it('accepts a subset with eligible entries and retains legacy class compatibility', async () => {
    for (const scoped of [event({ eligibleForms: [1, 3, 5], entries: [entry('1A'), entry('3B'), entry('5D')] }), event({ entries: [entry('S1A')] })]) {
      const result = await verifySynthetic(snapshot({ event: scoped, eventAwards: [scoped] }));
      expect(result.status).toBe(0);
    }
  });
});
