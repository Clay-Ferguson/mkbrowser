import * as path from 'path';
import { test, expect } from './fixtures/electronApp';
import { takeScreenshot, logScreenshotSummary, cleanupScreenshots, resetSettings } from './helpers/mediaUtils';

/**
 * Private E2E Test: Tags editor table
 *
 * Exercises the editable table (EditableTable) in the Tags editor's right pane:
 *   1. Adding a tag opens its name cell for editing.
 *   2. Tab commits the name and moves to the description; Enter commits that
 *      and returns focus to the cell; the footer shows "Unsaved changes".
 *   3. Escape cancels an edit, leaving the value unchanged.
 *   4. A long value is never truncated: its column (and the input, while
 *      editing) widens to fit it, and the pane scrolls sideways.
 *   5. Two tags with the same name are both marked invalid inline.
 *   6. The ✕ button deletes a row.
 *   7. Revert (confirmed) discards everything, so the tags file is never changed.
 *
 * See: (editable_table.md)
 */
test.describe('Private: Tags editor table', () => {
  test('add, edit, validate and delete tag rows', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);
    cleanupScreenshots(screenshotDir);
    await resetSettings(mainWindow, { aiEnabled: true });
    let step = 1;

    // ── Open the Tags tab ──────────────────────────────────────────────
    await mainWindow.getByTestId('system-menu-button').click();
    await mainWindow.getByTestId('menu-edit-hashtags').click();
    const tagsView = mainWindow.getByTestId('view-tags-editor');
    await expect(tagsView).toHaveAttribute('data-active-view', 'true', { timeout: 5000 });

    // Select the first category (whatever the test data defines).
    const firstCategory = tagsView.locator('[data-testid^="tags-editor-category-select-button-"]').first();
    await expect(firstCategory).toBeVisible({ timeout: 5000 });
    await firstCategory.click();
    const table = tagsView.getByTestId('tags-editor-tag-table');
    await expect(table).toBeVisible();
    const rowsBefore = await table.locator('[data-testid^="tags-editor-tag-row-"]').count();

    // ── 1. Add a tag: its name cell opens for editing ──────────────────
    await tagsView.getByTestId('tags-editor-add-tag-button').click();
    const nameInput = table.locator('[data-testid^="tags-editor-tag-name-input-"]');
    await expect(nameInput).toBeFocused();
    const testId = await nameInput.getAttribute('data-testid');
    const tagId = testId!.replace('tags-editor-tag-name-input-', '');

    // ── 2. Tab to the description, Enter to commit ─────────────────────
    await nameInput.fill('zz-e2e-tag');
    await mainWindow.keyboard.press('Tab');
    const descInput = table.getByTestId(`tags-editor-tag-description-input-${tagId}`);
    await expect(descInput).toBeFocused();
    await descInput.fill('Added by the e2e test');
    await mainWindow.keyboard.press('Enter');

    const nameCell = table.getByTestId(`tags-editor-tag-name-cell-${tagId}`);
    const descCell = table.getByTestId(`tags-editor-tag-description-cell-${tagId}`);
    await expect(nameCell).toHaveText('zz-e2e-tag');
    await expect(descCell).toHaveText('Added by the e2e test');
    await expect(descCell).toBeFocused();
    await expect(tagsView.getByTestId('tags-editor-dirty')).toBeVisible();
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'tag-added');

    // ── 3. Escape cancels an edit ──────────────────────────────────────
    await descCell.click();
    await descInput.fill('this should be discarded');
    await mainWindow.keyboard.press('Escape');
    await expect(descCell).toHaveText('Added by the e2e test');

    // ── 4. A long value widens its column; the pane scrolls sideways ───
    // See: (editable_table.md#column-widths)
    const longText = 'A very long description that must never be truncated. '.repeat(8).trim();
    await descCell.click();
    await descInput.fill(longText);
    // The input grows with its text, so none of it is scrolled out of view inside the input.
    expect(await descInput.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await mainWindow.keyboard.press('Enter');
    await expect(descCell).toHaveText(longText);
    expect(await descCell.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // The table is now wider than its scrolling pane.
    expect(await table.evaluate((el) => el.parentElement!.scrollWidth > el.parentElement!.clientWidth)).toBe(true);
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'long-description');

    // ── 5. Duplicate names are marked invalid on both rows ─────────────
    await tagsView.getByTestId('tags-editor-add-tag-button').click();
    const secondInput = table.locator('[data-testid^="tags-editor-tag-name-input-"]');
    await expect(secondInput).toBeFocused();
    const secondId = (await secondInput.getAttribute('data-testid'))!.replace('tags-editor-tag-name-input-', '');
    await secondInput.fill('zz-e2e-tag');
    await mainWindow.keyboard.press('Enter');
    const secondCell = table.getByTestId(`tags-editor-tag-name-cell-${secondId}`);
    await expect(secondCell).toHaveAttribute('aria-invalid', 'true');
    await expect(nameCell).toHaveAttribute('aria-invalid', 'true');
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'duplicate-invalid');

    // ── 6. Delete the duplicate: the other row becomes valid again ─────
    await table.getByTestId(`tags-editor-tag-row-${secondId}`).hover();
    await table.getByTestId(`tags-editor-tag-delete-button-${secondId}`).click();
    await expect(table.getByTestId(`tags-editor-tag-row-${secondId}`)).toHaveCount(0);
    await expect(nameCell).not.toHaveAttribute('aria-invalid', 'true');
    await expect(table.locator('[data-testid^="tags-editor-tag-row-"]')).toHaveCount(rowsBefore + 1);

    // ── 7. Revert discards the changes ─────────────────────────────────
    await tagsView.getByTestId('tags-editor-revert-button').click();
    await mainWindow.getByTestId('confirm-dialog-confirm-button').click();
    await expect(tagsView.getByTestId('tags-editor-dirty')).toHaveCount(0);
    await expect(tagsView.getByTestId('tags-editor-tag-table').locator('[data-testid^="tags-editor-tag-row-"]')).toHaveCount(rowsBefore);
    await expect(tagsView.getByText('zz-e2e-tag')).toHaveCount(0);

    logScreenshotSummary(screenshotDir);
  });
});
