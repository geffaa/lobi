import { expect, test } from 'vitest';
import { extraRooms, likelyRange, lostDistribution, nightCost, normalQuantile } from './decision';
import cases from '../../tests/decision_cases.json';

test('matches the Python rule', () => {
  for (const c of cases) expect(extraRooms(c.mean, c.sd, c.booked, c.empty, c.walk)).toBe(c.extra);
});

test('normal quantile is accurate', () => {
  expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 5);
  expect(normalQuantile(0.01)).toBeCloseTo(-2.326348, 5);
  expect(normalQuantile(0.5)).toBeCloseTo(0, 8);
});

test('distribution sums to one', () => {
  for (const [m, s, b] of [[8, 3, 120], [0.4, 0.5, 6], [5, 9, 12]] as const)
    expect(lostDistribution(m, s, b).reduce((x, y) => x + y)).toBeCloseTo(1, 6);
});

test('an empty room and a walked guest cost what the user set', () => {
  expect(nightCost(6, 4, 100, 250)).toBe(200);
  expect(nightCost(2, 4, 100, 250)).toBe(500);
  expect(likelyRange(1, 3, 50)[0]).toBe(0);
});
