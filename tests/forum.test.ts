import { describe, expect, it } from 'vitest';
import { validate } from '../src/forum/store';
import { safeRef } from '../src/forum/text';

describe('forum input rules', () => {
  const ok = { title: 'A good title', body: 'Long enough body text', author: 'Ada' };

  it('accepts a well-formed post and rejects short or malformed fields', () => {
    expect(validate(ok, true)).toBeNull();
    expect(validate({ ...ok, title: 'short' }, true)).toBe('title');
    expect(validate({ ...ok, body: 'tiny' }, true)).toBe('body');
    expect(validate({ ...ok, author: ' ' }, true)).toBe('author');
    expect(validate({ ...ok, orcid: '1234' }, true)).toBe('orcid');
    expect(validate({ ...ok, orcid: '0000-0002-1825-009X' }, true)).toBeNull();
    expect(validate({ ...ok, title: undefined }, false)).toBeNull(); // replies have no title
  });

  it('only allows "about" links that point inside the site', () => {
    expect(safeRef('experiments.html#bb84')).toBe('experiments.html#bb84');
    expect(safeRef('paper.html?fig=4#n=3&c=H.0.0')).toBe('paper.html?fig=4#n=3&c=H.0.0');
    expect(safeRef('javascript:alert(1)')).toBeNull();
    expect(safeRef('https://evil.example')).toBeNull();
    expect(safeRef('//evil.example')).toBeNull();
    expect(safeRef(undefined)).toBeNull();
  });
});
