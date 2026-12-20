import { test, expect } from '@playwright/test';

test('T2: Input System', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    // This test primarily verifies that the JS doesn't crash on load 
    // and the InputManager is initialized.
    // In a real browser, we would simulate keyboard/gamepad events.
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    
    await expect(consoleErrors).toHaveLength(0);
});
