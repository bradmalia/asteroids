const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();

  try {
    console.log('Navigating to game...');
    await page.goto('http://localhost:3000');

    // Capture console logs and errors
    const logs = [];
    page.on('console', msg => {
      console.log(`BROWSER CONSOLE [${msg.type()}]: ${msg.text()}`);
      logs.push(msg.text());
    });
    page.on('pageerror', err => {
      console.error(`BROWSER ERROR: ${err.message}`);
    });

    // Try to click start
    console.log('Attempting to click Start button...');
    await page.locator('#start-btn').click();
    
    // Check if overlay is still there
    const isOverlayVisible = await page.locator('#overlay').isVisible();
    console.log(`Is overlay still visible? ${isOverlayVisible}`);

    // Try to click leaderboard
    console.log('Attempting to click Leaderboard button...');
    await page.locator('#leaderboard-btn').click();
    const isLbVisible = await page.locator('#leaderboard-overlay').isVisible();
    console.log(`Is leaderboard visible? ${isLbVisible}`);

  } catch (e) {
    console.error('Test Error:', e);
  } finally {
    await browser.close();
  }
})();
