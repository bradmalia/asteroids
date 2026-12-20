import { test, expect } from '@playwright/test';

test('T3: Ship Implementation', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    // Verify ship is initialized in the scene
    const shipExists = await page.evaluate(() => {
        return window.gameEngine && window.gameEngine.ship !== null;
    });
    
    expect(shipExists).toBe(true);
    
    // Verify physics constants are set
    const physicsConfig = await page.evaluate(() => {
        return window.gameEngine.ship.physics;
    });
    
    expect(physicsConfig.acceleration).toBeGreaterThan(0);
    expect(physicsConfig.friction).toBeLessThan(1);
});
