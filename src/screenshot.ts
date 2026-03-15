import puppeteer from 'puppeteer';

export interface ScreenshotOptions {
  width?: number;
  height?: number;
  hideSelectors?: string[];
}

export async function captureScreenshot(
  url: string,
  options: ScreenshotOptions = {}
): Promise<Buffer> {
  const { width = 1280, height = 720, hideSelectors = [] } = options;
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height });
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });
    
    if (hideSelectors.length > 0) {
      await page.addStyleTag({
        content: `${hideSelectors.join(', ')} { visibility: hidden !important; }`
      });
      // wait a brief moment for styles to apply
      await new Promise(r => setTimeout(r, 100));
    }
    
    const buffer = await page.screenshot({ type: 'png', fullPage: false });
    return Buffer.from(buffer as Uint8Array);
  } finally {
    await browser.close();
  }
}
