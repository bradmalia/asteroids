import { test, expect } from '@playwright/test';

test('T1: Project Setup & Boilerplate', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    // Verify title
    await expect(page).toHaveTitle('Modern Asteroids 3D');
    
    // Verify canvas existence
    const canvas = await page.locator('#game-canvas');
    await expect(canvas).toBeVisible();
    
    // Verify HUD elements are present (even if hidden)
    await expect(page.locator('#score')).toBeAttached();
    await expect(page.locator('#lives')).toBeAttached();
    
    // Verify the overlay is visible at start
    await expect(page.locator('#overlay')).toBeVisible();
});
