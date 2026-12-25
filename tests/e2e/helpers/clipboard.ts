import type { Page } from '@playwright/test';

/**
 * Makes the app's next clipboard reads return `data`, without touching the OS clipboard.
 *
 * The OS clipboard is shared with every other program: a clipboard manager, or a virtual
 * machine that shares it, can put older content back right after a test writes to it, and the
 * app then pastes that instead. So the page's `navigator.clipboard.read()` is replaced, and
 * everything the app does after that call runs for real. Lasts until the page reloads.
 */
export async function setPageClipboard(page: Page, mimeType: 'text/plain' | 'image/png', data: Buffer): Promise<void> {
  await page.evaluate(
    ({ mimeType, base64 }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: mimeType });
      navigator.clipboard.read = () => Promise.resolve([new ClipboardItem({ [mimeType]: blob })]);
    },
    { mimeType, base64: data.toString('base64') }
  );
}
