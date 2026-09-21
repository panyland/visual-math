import { describe, expect, it } from 'vitest';
import { diverging, divergingRgb, palette } from './color';

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

describe('divergingRgb', () => {
  it('is the neutral grid colour at zero', () => {
    expect(divergingRgb(0.5)).toEqual(hex(palette.grid));
  });

  it('reaches the palette blue and orange at the ends', () => {
    expect(divergingRgb(0)).toEqual(hex(palette.data));
    expect(divergingRgb(1)).toEqual(hex(palette.fit));
  });

  it('clamps outside [0, 1]', () => {
    expect(divergingRgb(-3)).toEqual(divergingRgb(0));
    expect(divergingRgb(7)).toEqual(divergingRgb(1));
  });

  it('gets steadily brighter away from zero on both sides', () => {
    const brightness = (t: number) => divergingRgb(t).reduce((s, c) => s + c, 0);
    for (let k = 0; k < 10; k++) {
      expect(brightness(0.5 + (k + 1) * 0.05)).toBeGreaterThan(brightness(0.5 + k * 0.05));
      expect(brightness(0.5 - (k + 1) * 0.05)).toBeGreaterThan(brightness(0.5 - k * 0.05));
    }
  });

  it('has a CSS form for canvas fills', () => {
    expect(diverging(0.5)).toBe(`rgb(${hex(palette.grid).join(',')})`);
  });
});
