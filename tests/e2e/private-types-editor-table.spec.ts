import * as path from 'path';
import { test, expect } from './fixtures/electronApp';
import { takeScreenshot, logScreenshotSummary, cleanupScreenshots, resetSettings } from './helpers/mediaUtils';

/**
 * Private E2E Test: Types editor table
 *
 * Exercises the editable table (EditableTable) in the Types editor's right pane —
 * the parts the Tags editor doesn't use: the Type drop-down (select) column and
 * the ↑/↓ row buttons.
 *   1. A new property opens its name cell; Tab moves onto the Type drop-down,
 *      and Tab again into the description.
 *   2. Picking a type commits it at once.
 *   3. ↑ moves a row up; the first row's ↑ is disabled.
 *   4. A reserved/invalid property name is marked invalid inline.
 *   5. ✕ deletes a row; Revert (confirmed) discards everything.
 *
 * Everything happens on an unnamed, never-saved type (a type rename saves at once,
 * so the test cancels it), and ends with Revert, so config.yaml is never changed.
 *
 * See: (editable_table.md)
 */
test.describe('Private: Types editor table', () => {
  test('edit, retype, reorder and delete property rows', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);
    cleanupScreenshots(screenshotDir);
    await resetSettings(mainWindow);
    let step = 1;

    // ── Open the Types tab and add an (unnamed, unsaved) type ──────────
    await mainWindow.getByTestId('system-menu-button').click();
    await mainWindow.getByTestId('menu-types-editor').click();
    const typesView = mainWindow.getByTestId('view-types-editor');
    await expect(typesView).toHaveAttribute('data-active-view', 'true', { timeout: 5000 });
    await typesView.getByTestId('types-editor-add-type-button').click();
    const renameInput = typesView.getByTestId('types-editor-type-rename-input');
    await expect(renameInput).toBeFocused();
    await mainWindow.keyboard.press('Escape');
    const table = typesView.getByTestId('types-editor-property-table');
    await expect(table).toBeVisible();

    const addProperty = typesView.getByTestId('types-editor-add-property-button');
    const rows = table.locator('[data-testid^="types-editor-property-row-"]');
    const nameInput = table.locator('[data-testid^="types-editor-property-name-input-"]');
    const idOf = async (inputTestId: string | null) => inputTestId!.replace('types-editor-property-name-input-', '');

    // ── 1. Name → Tab → Type → Tab → Description ───────────────────────
    await addProperty.click();
    await expect(nameInput).toBeFocused();
    const alphaId = await idOf(await nameInput.getAttribute('data-testid'));
    await nameInput.fill('alpha');
    await mainWindow.keyboard.press('Tab');
    const alphaSelect = table.getByTestId(`types-editor-property-type-select-${alphaId}`);
    await expect(alphaSelect).toBeFocused();
    await mainWindow.keyboard.press('Tab');
    const alphaDescInput = table.getByTestId(`types-editor-property-description-input-${alphaId}`);
    await expect(alphaDescInput).toBeFocused();
    await alphaDescInput.fill('First property');
    await mainWindow.keyboard.press('Enter');
    await expect(table.getByTestId(`types-editor-property-name-cell-${alphaId}`)).toHaveText('alpha');
    await expect(table.getByTestId(`types-editor-property-description-cell-${alphaId}`)).toHaveText('First property');

    // ── 2. Second property; pick its type from the drop-down ──────────
    await addProperty.click();
    await expect(nameInput).toBeFocused();
    const betaId = await idOf(await nameInput.getAttribute('data-testid'));
    await nameInput.fill('beta');
    await mainWindow.keyboard.press('Enter');
    const betaSelect = table.getByTestId(`types-editor-property-type-select-${betaId}`);
    await betaSelect.selectOption('email');
    await expect(betaSelect).toHaveValue('email');
    await expect(alphaSelect).toHaveValue('text');
    await expect(typesView.getByTestId('types-editor-dirty')).toBeVisible();

    // ── 3. Move beta up above alpha ────────────────────────────────────
    await expect(rows).toHaveCount(2);
    await table.getByTestId(`types-editor-property-row-${betaId}`).hover();
    await table.getByTestId(`types-editor-property-up-button-${betaId}`).click();
    await expect(rows.nth(0)).toHaveAttribute('data-testid', `types-editor-property-row-${betaId}`);
    await expect(rows.nth(1)).toHaveAttribute('data-testid', `types-editor-property-row-${alphaId}`);
    await expect(table.getByTestId(`types-editor-property-up-button-${betaId}`)).toBeDisabled();
    await expect(table.getByTestId(`types-editor-property-down-button-${alphaId}`)).toBeDisabled();
    // The type travelled with its row.
    await expect(betaSelect).toHaveValue('email');
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'reordered');

    // ── 4. The reserved name "type" is marked invalid ──────────────────
    const alphaNameCell = table.getByTestId(`types-editor-property-name-cell-${alphaId}`);
    await alphaNameCell.click();
    await nameInput.fill('type');
    await mainWindow.keyboard.press('Enter');
    await expect(alphaNameCell).toHaveAttribute('aria-invalid', 'true');
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'invalid-name');

    // ── 5. Delete beta, then Revert ────────────────────────────────────
    await table.getByTestId(`types-editor-property-row-${betaId}`).hover();
    await table.getByTestId(`types-editor-property-delete-button-${betaId}`).click();
    await expect(rows).toHaveCount(1);
    await typesView.getByTestId('types-editor-revert-button').click();
    await mainWindow.getByTestId('confirm-dialog-confirm-button').click();
    await expect(typesView.getByTestId('types-editor-dirty')).toHaveCount(0);
    await expect(typesView.getByText('alpha')).toHaveCount(0);

    logScreenshotSummary(screenshotDir);
  });
});
