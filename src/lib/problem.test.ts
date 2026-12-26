import { expect, it } from 'vitest';
import { problemText } from './problem';

const other = 'Try again in a minute.';

it('shows messages written for people', () => {
  expect(problemText(new Error('That email and password don’t match an account.'), other)).toBe('That email and password don’t match an account.');
  expect(problemText(new Error('There is no page at that address. Check it and try again.'), other)).toMatch(/^There is no page/);
});

it('never shows technical text', () => {
  let slip: unknown;
  try {
    (null as unknown as string).match(/x/);
  } catch (e) {
    slip = e;
  }
  const faults = [
    slip,
    new TypeError('Failed to fetch'),
    new Error('TypeError: Failed to fetch'),
    new Error('Request failed (502)'),
    new Error('Could not find the function public.saas_gl_publish(p_slug) in the schema cache'),
    new Error('duplicate key value violates unique constraint "gl_surveys_pkey"'),
    new Error('JWT expired'),
    new Error('forbidden'),
    new Error('Unexpected token < in JSON at position 0'),
    new Error(''),
    'text',
    undefined,
  ];
  for (const f of faults) expect(problemText(f, other)).toBe(other);
});
