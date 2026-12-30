import { describe, expect, it } from 'vitest';
import { pageNumbers } from '../src/components/ui/Kit';

const line = (at: number, pages: number) => pageNumbers(at, pages).map((n) => n ?? '…').join(' ');
describe('page numbers', () => {
  it('shows every page while they fit', () => {
    expect(line(1, 1)).toBe('1');
    expect(line(1, 2)).toBe('1 2');
    expect(line(3, 6)).toBe('1 2 3 4 5 6');
  });
  it('keeps the first, the last and the pages around this one', () => {
    expect(line(1, 12)).toBe('1 2 3 4 5 … 12');
    expect(line(6, 12)).toBe('1 … 5 6 7 … 12');
    expect(line(12, 12)).toBe('1 … 8 9 10 11 12');
  });
  it('never repeats or skips a page without a gap', () => {
    for (let pages = 1; pages < 15; pages++)
      for (let at = 1; at <= pages; at++) {
        const l = pageNumbers(at, pages);
        expect(l).toContain(at);
        l.forEach((n, i) => {
          const before = l[i - 1];
          if (n === null) expect((l[i + 1] as number) - (before as number)).toBeGreaterThan(2);
          else if (i && before !== null) expect(n).toBe(before + 1);
        });
      }
  });
});
