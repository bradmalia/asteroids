import { test, expect } from '@playwright/test';

test('T5: Combat Logic', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    // Verify bullets can be fired
    await page.evaluate(() => {
        window.gameEngine.fireBullet();
    });
    
    const bulletCount = await page.evaluate(() => {
        return window.gameEngine.bullets.length;
    });
    
    expect(bulletCount).toBe(1);
});
