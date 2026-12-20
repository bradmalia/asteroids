import { test, expect } from '@playwright/test';

test('T7: Persistence', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    await page.click('#leaderboard-btn');
    const lbOverlay = page.locator('#leaderboard-overlay');
    await expect(lbOverlay).toBeVisible();
    
    await page.click('#close-lb-btn');
    await expect(lbOverlay).not.toBeVisible();
});
