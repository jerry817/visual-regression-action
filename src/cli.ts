import { captureScreenshot } from './screenshot.js';
import { compareImages } from './diff.js';
import { writeFileSync } from 'fs';
import { join } from 'path';

async function main(): Promise<void> {
  const outputDir = process.env.OUTPUT_DIR ?? process.env.GITHUB_WORKSPACE ?? process.cwd();

  if (!process.env.STAGING_URL || !process.env.PRODUCTION_URL) {
    console.error('Usage: STAGING_URL and PRODUCTION_URL env vars must be set');
    process.exit(1);
  }

  const threshold = parseInt(process.env.DIFF_THRESHOLD ?? '0', 10);
  const paths = (process.env.PATHS || '/').split(',').map(p => p.trim());
  const viewports = (process.env.VIEWPORTS || '1280x720').split(',').map(v => {
    const [w, h] = v.split('x');
    return { width: parseInt(w, 10), height: parseInt(h, 10) };
  });
  const hideSelectors = (process.env.HIDE_SELECTORS || '').split(',').map(s => s.trim()).filter(Boolean);

  let totalDiffs = 0;
  let hasFailure = false;

  for (const path of paths) {
    for (const vp of viewports) {
      // Ensure path starts with / if we are appending to a domain, 
      // but let's just do simple concat assuming standard formats for now.
      const stagingUrl = `${process.env.STAGING_URL}${path}`;
      const productionUrl = `${process.env.PRODUCTION_URL}${path}`;
      const prefix = `${path.replace(/[^a-z0-9]/gi, '_')}-${vp.width}x${vp.height}`;
      
      console.log(`Capturing staging... ${stagingUrl} (${vp.width}x${vp.height})`);
      const stagingBuffer = await captureScreenshot(stagingUrl, { ...vp, hideSelectors });
      
      console.log(`Capturing production... ${productionUrl} (${vp.width}x${vp.height})`);
      const productionBuffer = await captureScreenshot(productionUrl, { ...vp, hideSelectors });
      
      const { diffCount, diffImageBuffer } = await compareImages(stagingBuffer, productionBuffer);
      totalDiffs += diffCount;
      
      writeFileSync(join(outputDir, `${prefix}-staging.png`), stagingBuffer);
      writeFileSync(join(outputDir, `${prefix}-production.png`), productionBuffer);
      writeFileSync(join(outputDir, `${prefix}-diff.png`), diffImageBuffer);
      
      if (diffCount > threshold) hasFailure = true;
    }
  }
  
  writeFileSync(join(outputDir, 'diff_count.txt'), String(totalDiffs));
  console.log(`Total diff pixels: ${totalDiffs}`);
  
  if (hasFailure) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
