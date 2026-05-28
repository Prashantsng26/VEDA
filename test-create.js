const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  console.log('Navigating to http://localhost:3000/create...');
  try {
    await page.goto('http://localhost:3000/create', { waitUntil: 'networkidle0', timeout: 30000 });
    console.log('Page loaded.');
    await page.screenshot({ path: 'screenshot_create.png', fullPage: true });
    console.log('Screenshot saved as screenshot_create.png');

    // Also go to Step 2 (Question Types)
    // Click the "Next" button
    await page.evaluate(() => {
      // Fill minimum required fields first
      const inputs = document.querySelectorAll('input');
      inputs.forEach(input => {
        if (input.id === 'subject') { input.value = 'Science'; input.dispatchEvent(new Event('input', {bubbles:true})); }
        if (input.id === 'topic') { input.value = 'Electricity'; input.dispatchEvent(new Event('input', {bubbles:true})); }
      });
    });
    // trigger react changes
    await page.type('#subject', '');
    await page.type('#topic', '');
    await page.screenshot({ path: 'screenshot_create_step1.png', fullPage: true });
    console.log('Step 1 screenshot saved.');
  } catch (err) {
    console.error('Failed:', err);
  } finally {
    await browser.close();
  }
})();
