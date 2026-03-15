import { captureScreenshot } from '../src/screenshot.js';

describe('captureScreenshot', () => {
  it('returns a Buffer of PNG bytes for a given URL', async () => {
    const buffer = await captureScreenshot('https://example.com', { width: 1280, height: 720 });
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 8).toString('latin1')).toBe('\x89PNG\r\n\x1a\n');
  });
});
