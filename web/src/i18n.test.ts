import { expect, test } from 'vitest';
import index from '../public/data/nights.json';
import reviews from '../public/data/reviews.json';
import { pickLang, TEXT } from './i18n';

test('Indonesian is the default, a saved choice wins over it, and a link wins over both', () => {
  expect(pickLang('', null)).toBe('id');
  expect(pickLang('', 'en')).toBe('en');
  expect(pickLang('?lang=id', 'en')).toBe('id');
  expect(pickLang('?lang=fr', 'xx')).toBe('id');
});

test('every topic and booking channel in the data has an Indonesian name', () => {
  for (const topic of reviews.aspects) expect(TEXT.id.topics[topic], topic).toBeTruthy();
  for (const s of index.segments) for (const lang of ['id', 'en'] as const) expect(TEXT[lang].segments[s], s).toBeTruthy();
});
