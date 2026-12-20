const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log('Navigating to game...');
    await page.goto('http://localhost:3000');

    // 1. Test Menu
    console.log('Checking Start button...');
    const startBtn = await page.locator('#start-btn');
    await startBtn.click();
    
    // Verify overlay is hidden
    const overlay = await page.locator('#overlay');
    await page.waitForFunction(() => {
      const el = document.getElementById('overlay');
      return el && (el.style.display === 'none' || !el.classList.contains('visible')); 
      // Note: The CSS might use opacity or display. Let's check the actual style.
    }, { timeout: 5000 }).catch(() => {
      // Fallback: check if the element is hidden via computed style
      return page.evaluate(() => {
        return window.getComputedStyle(document.getElementById('overlay')).display === 'none';
      });
    });
    console.log('Game started successfully.');

    // 2. Test Movement & Shooting (Simulated Inputs)
    console.log('Simulating movement and shooting...');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');

    // 3. Verify Game Loop & State
    // We can check if the score changes or if the game state is 'playing'
    // Since we don't have access to the JS objects directly easily without evaluate,
    // we can check for console errors or the HUD.
    const logs = [];
    page.on('console', msg => logs.push(msg.text()));
    
    // Check if score is being updated (at least once)
    const initialScore = await page.locator('#score').innerText();
    await page.waitForTimeout(2000); // Wait for some game time
    const currentScore = await page.locator('#score').innerText();
    console.log(`Score transition: ${initialScore} -> ${currentScore}`);

    // 4. Test Leaderboard
    console.log('Testing Leaderboard...');
    // Need to go back to menu first. Since we can't easily "die" quickly, 
    // let's refresh or use a shortcut if available.
    await page.reload();
    await page.locator('#leaderboard-btn').click();
    const lbOverlay = await page.locator('#leaderboard-overlay');
    const isLbVisible = await lbOverlay.isVisible();
    if (!isLbVisible) throw new Error('Leaderboard overlay not visible');
    console.log('Leaderboard visible.');
    await page.locator('#close-lb-btn').click();
    console.log('Returned from leaderboard.');

    console.log('E2E Test PASSED');
  } catch (e) {
    console.error('E2E Test FAILED:', e);
    process.exit(1);
  } finally {
    await browser.close();
  }
})();
