import { captureScreenshot } from './screenshot.js';
import { compareImages } from './diff.js';
import { writeFileSync } from 'fs';
import { join } from 'path';

async function main(): Promise<void> {
  const stagingUrl = process.env.STAGING_URL ?? process.argv[2];
  const productionUrl = process.env.PRODUCTION_URL ?? process.argv[3];
  const outputDir = process.env.OUTPUT_DIR ?? process.env.GITHUB_WORKSPACE ?? process.cwd();

  if (!stagingUrl || !productionUrl) {
    console.error('Usage: STAGING_URL and PRODUCTION_URL env vars, or pass two URLs as args');
    process.exit(1);
  }

  const width = parseInt(process.env.VIEWPORT_WIDTH ?? '1280', 10);
  const height = parseInt(process.env.VIEWPORT_HEIGHT ?? '720', 10);
  const threshold = parseInt(process.env.DIFF_THRESHOLD ?? '0', 10);

  console.log('Capturing staging...', stagingUrl);
  const stagingBuffer = await captureScreenshot(stagingUrl, { width, height });
  console.log('Capturing production...', productionUrl);
  const productionBuffer = await captureScreenshot(productionUrl, { width, height });

  const { diffCount, diffImageBuffer } = await compareImages(stagingBuffer, productionBuffer);

  const stagingPath = join(outputDir, 'staging.png');
  const productionPath = join(outputDir, 'production.png');
  const diffPath = join(outputDir, 'diff.png');
  writeFileSync(stagingPath, stagingBuffer);
  writeFileSync(productionPath, productionBuffer);
  writeFileSync(diffPath, diffImageBuffer);
  writeFileSync(join(outputDir, 'diff_count.txt'), String(diffCount));

  console.log(`Diff pixels: ${diffCount}`);
  if (diffCount > threshold) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
