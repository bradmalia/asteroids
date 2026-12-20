import { test, expect } from '@playwright/test';

test('T6: UI & HUD', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    const overlay = await page.locator('#overlay');
    await expect(overlay).toBeVisible();
    
    await page.click('#start-btn');
    
    const hud = await page.locator('#hud');
    await expect(hud).toBeVisible();
});
