import { expect, test } from 'vitest';
import { releases } from '../src/changelog.ts';

test('every version follows from the one before it', () => {
  const oldestFirst = releases.toReversed();
  expect(oldestFirst[0]?.version).toBe('1.0.0');
  for (const [index, { version }] of oldestFirst.entries()) {
    const next = oldestFirst[index + 1];
    if (!next) break;
    const [major = 0, feature = 0, fix = 0] = version.split('.').map(Number);
    expect([
      `${major + 1}.0.0`,
      `${major}.${feature + 1}.0`,
      `${major}.${feature}.${fix + 1}`,
    ]).toContain(next.version);
  }
});

test('every release has a real date, in order, and says what changed', () => {
  const dates = releases.map(({ date }) => date);
  expect(dates).toEqual(dates.toSorted().toReversed());
  for (const { date, title, changes } of releases) {
    expect(new Date(date).toISOString().slice(0, 10)).toBe(date);
    expect(title).not.toBe('');
    expect(changes.length).toBeGreaterThan(0);
    for (const { items } of changes) expect(items.length).toBeGreaterThan(0);
  }
});
