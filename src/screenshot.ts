import puppeteer from 'puppeteer';

export interface ScreenshotOptions {
  width?: number;
  height?: number;
}

export async function captureScreenshot(
  url: string,
  options: ScreenshotOptions = {}
): Promise<Buffer> {
  const { width = 1280, height = 720 } = options;
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    const buffer = await page.screenshot({ type: 'png', fullPage: false });
    return Buffer.from(buffer as Uint8Array);
  } finally {
    await browser.close();
  }
}
