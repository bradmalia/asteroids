import { test, expect } from '@playwright/test';

test('T4: Asteroid Generation', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    const asteroidCount = await page.evaluate(() => {
        return window.gameEngine && window.gameEngine.asteroids ? window.gameEngine.asteroids.length : 0;
    });
    
    expect(asteroidCount).toBeGreaterThan(0);
    
    const firstAsteroidPos = await page.evaluate(() => {
        return window.gameEngine.asteroids[0].mesh.position;
    });
    
    expect(firstAsteroidPos).toBeDefined();
});
