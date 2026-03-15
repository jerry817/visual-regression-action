import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export interface CompareResult {
  diffCount: number;
  diffImageBuffer: Buffer;
}

export async function compareImages(imgA: Buffer, imgB: Buffer): Promise<CompareResult> {
  const pngA = PNG.sync.read(imgA);
  const pngB = PNG.sync.read(imgB);
  const { width, height } = pngA;
  if (pngB.width !== width || pngB.height !== height) {
    throw new Error('Image dimensions must match');
  }
  const diff = new PNG({ width, height });
  const diffCount = pixelmatch(
    pngA.data,
    pngB.data,
    diff.data,
    width,
    height,
    { threshold: 0.1 }
  );
  const diffImageBuffer = PNG.sync.write(diff);
  return { diffCount, diffImageBuffer };
}
