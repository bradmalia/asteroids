import { test, expect } from '@playwright/test';

test('T8: Polish', async ({ page }) => {
    await page.goto('file:///home/brad/astroids/index.html');
    
    const engine = await page.evaluate(() => window.gameEngine);
    expect(engine).toBeDefined();
    expect(engine.screenShake).toBe(0);
});
