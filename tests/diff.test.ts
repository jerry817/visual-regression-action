import { compareImages } from '../src/diff.js';
import { PNG } from 'pngjs';

function createSolidPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < width * height * 4; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

describe('compareImages', () => {
  it('returns zero pixel diff for identical images', async () => {
    const img = createSolidPng(10, 10, 100, 150, 200);
    const { diffCount, diffImageBuffer } = await compareImages(img, img);
    expect(diffCount).toBe(0);
    expect(Buffer.isBuffer(diffImageBuffer)).toBe(true);
  });

  it('returns positive pixel diff for different images', async () => {
    const a = createSolidPng(10, 10, 0, 0, 0);
    const b = createSolidPng(10, 10, 255, 255, 255);
    const { diffCount } = await compareImages(a, b);
    expect(diffCount).toBeGreaterThan(0);
  });
});
